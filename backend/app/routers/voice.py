import asyncio

from fastapi import APIRouter, HTTPException, UploadFile, File, Depends
from typing import Optional, List

from ..models.schemas import (
    VoiceTranscribeResponse,
    VoiceExtractResponse,
    VoiceProcessResponse,
)
from ..services.groq_stt import get_groq_service
from ..services.gemini_extract import get_gemini_service
from ..services.convex_client import convex
from ..services.context_cache import context_cache
from ..deps import get_current_membership, get_current_user, require_role

router = APIRouter(prefix="/api/voice", tags=["voice"])


def infer_location_type(name: str) -> str:
    """Leitet den Standort-Typ aus dem Namen ab."""
    name_lower = name.lower()

    # Gebäude-Indikatoren
    building_keywords = ["gebäude", "haus", "halle", "werkstatt", "garage", "schuppen", "scheune", "bürogebäude", "lager", "lagerhalle"]
    if any(kw in name_lower for kw in building_keywords):
        return "building"

    # Etagen-Indikatoren
    floor_keywords = ["etage", "stockwerk", "og", "eg", "ug", "erdgeschoss", "obergeschoss", "untergeschoss", "dachgeschoss", "keller", "1. stock", "2. stock", "3. stock"]
    if any(kw in name_lower for kw in floor_keywords):
        return "floor"

    # Raum-Indikatoren
    room_keywords = ["zimmer", "raum", "küche", "bad", "wohnzimmer", "schlafzimmer", "büro", "konferenzraum", "lagerraum", "abstellraum", "flur", "diele"]
    if any(kw in name_lower for kw in room_keywords):
        return "room"

    # Bereich-Indikatoren
    area_keywords = ["bereich", "ecke", "seite", "wand", "nische", "arbeitsplatz", "station"]
    if any(kw in name_lower for kw in area_keywords):
        return "area"

    # Lagerort-Indikatoren (am spezifischsten)
    storage_keywords = ["regal", "schrank", "schublade", "box", "kiste", "fach", "ablage", "truhe", "koffer", "tasche", "container"]
    if any(kw in name_lower for kw in storage_keywords):
        return "storage"

    # Standard: Raum (mittlere Ebene)
    return "room"


def transform_location(loc: dict) -> Optional[dict]:
    """Transformiert Convex Location zu API-Format."""
    if not loc:
        return None
    return {
        "_id": loc.get("_id"),
        "name": loc.get("name"),
        "description": loc.get("description"),
        "parent_id": loc.get("parentId"),
        "type": loc.get("type"),
        "created_at": loc.get("createdAt"),
    }


def transform_item(item: dict) -> Optional[dict]:
    """Transformiert Convex Item zu API-Format."""
    if not item:
        return None
    return {
        "_id": item.get("_id"),
        "name": item.get("name"),
        "description": item.get("description"),
        "location_id": item.get("locationId"),
        "barcode": item.get("barcode"),
        "qr_code": item.get("qrCode"),
        "nfc_tag_id": item.get("nfcTagId"),
        "images": item.get("images", []),
        "usage_count": item.get("usageCount", 0),
        "last_used_at": item.get("lastUsedAt"),
        "created_at": item.get("createdAt"),
        "updated_at": item.get("updatedAt"),
    }


async def fetch_all_locations(household_id: str) -> List[dict]:
    """Holt alle Standorte aus der Datenbank."""
    locations = await convex.query("locations:list", {"householdId": household_id})
    return locations or []


async def fetch_all_items(household_id: str) -> List[dict]:
    """Holt alle Artikel aus der Datenbank."""
    items = await convex.query("items:list", {"householdId": household_id})
    return items or []

async def execute_voice_action(extraction: dict, household_id: str, user_id: str) -> dict:
    """
    Führt die extrahierte Aktion aus.

    Gemini hat bereits die IDs gematchter Einträge geliefert,
    daher nutzen wir diese direkt.
    """
    action = extraction.get("action")
    item_id = extraction.get("item_id")
    item_name = extraction.get("item_name")
    description = extraction.get("description")
    location_id = extraction.get("location_id")
    location_name = extraction.get("location_name")
    borrower_name = extraction.get("borrower_name")
    # Felder für Standort-Erstellung
    new_location_name = extraction.get("new_location_name")
    new_location_type = extraction.get("new_location_type")
    new_location_description = extraction.get("new_location_description")
    parent_location_id = extraction.get("parent_location_id")
    parent_location_name = extraction.get("parent_location_name")

    result = {
        "action_executed": None,
        "action_result": None,
        "message": None,
        "item": None,
        "location": None,
        "similar_items": [],
        "similar_locations": [],
    }

    # Standort verarbeiten - erstellen falls nötig
    if location_name and not location_id:
        # Neuen Standort erstellen
        if action in ("create", "move"):
            try:
                # Typ aus dem Namen ableiten
                location_type = infer_location_type(location_name)
                new_location_id = await convex.mutation("locations:create", {
                    "name": location_name,
                    "type": location_type,
                    "householdId": household_id,
                })
                if new_location_id:
                    location_id = new_location_id
                    new_location = await convex.query(
                        "locations:get",
                        {"id": new_location_id, "householdId": household_id},
                    )
                    result["location"] = transform_location(new_location)
                    print(f"Neuer Standort erstellt: {location_name} ({location_type}) -> {new_location_id}")
            except Exception as e:
                print(f"Fehler beim Erstellen des Standorts: {e}")
    elif location_id:
        # Existierenden Standort laden
        try:
            loc = await convex.query(
                "locations:get",
                {"id": location_id, "householdId": household_id},
            )
            if loc:
                result["location"] = transform_location(loc)
        except Exception as e:
            print(f"Fehler beim Laden des Standorts {location_id}: {e}")

    # Aktion ausführen
    if action == "create" and item_name:
        if item_id:
            # Artikel existiert bereits
            try:
                existing_item = await convex.query(
                    "items:get",
                    {"id": item_id, "householdId": household_id},
                )
                result["action_executed"] = "found_existing"
                result["item"] = transform_item(existing_item)
                result["message"] = f"Artikel '{existing_item.get('name')}' existiert bereits"
            except Exception as e:
                print(f"Fehler beim Laden des Artikels: {e}")
                result["action_executed"] = "error"
                result["message"] = f"Fehler: {e}"
        else:
            # Neuen Artikel erstellen
            try:
                create_args = {
                    "name": item_name,
                    "householdId": household_id,
                    "ownerUserId": user_id,
                }
                if description:
                    create_args["description"] = description
                if location_id:
                    create_args["locationId"] = location_id

                created = await convex.mutation("items:create", create_args)
                if created:
                    new_item = await convex.query(
                        "items:get",
                        {"id": created.get("id"), "householdId": household_id},
                    )
                    result["action_executed"] = "created"
                    result["item"] = transform_item(new_item)
                    result["action_result"] = created
                    location_msg = f" am Standort '{result['location']['name']}'" if result.get("location") else ""
                    result["message"] = f"Artikel '{item_name}' wurde erstellt{location_msg}"
            except Exception as e:
                print(f"Fehler beim Erstellen des Artikels: {e}")
                result["action_executed"] = "error"
                result["message"] = f"Fehler beim Erstellen: {e}"

    elif action == "find":
        if item_id:
            # Artikel gefunden
            try:
                item = await convex.query(
                    "items:get",
                    {"id": item_id, "householdId": household_id},
                )
                result["action_executed"] = "found"
                result["item"] = transform_item(item)

                # Standort-Info hinzufügen
                if item and item.get("locationId"):
                    loc = await convex.query(
                        "locations:get",
                        {"id": item.get("locationId"), "householdId": household_id},
                    )
                    if loc:
                        result["location"] = transform_location(loc)
                        result["message"] = f"Artikel '{item.get('name')}' gefunden bei '{loc.get('name')}'"
                    else:
                        result["message"] = f"Artikel '{item.get('name')}' gefunden"
                else:
                    result["message"] = f"Artikel '{item.get('name') if item else item_name}' gefunden (kein Standort)"
            except Exception as e:
                print(f"Fehler beim Laden des Artikels: {e}")
                result["action_executed"] = "error"
                result["message"] = f"Fehler: {e}"
        else:
            # Artikel nicht gefunden
            result["action_executed"] = "not_found"
            result["message"] = f"Artikel '{item_name}' nicht in der Datenbank gefunden"

    elif action == "move" and item_id and location_id:
        try:
            await convex.mutation("items:update", {
                "id": item_id,
                "locationId": location_id,
                "householdId": household_id,
            })
            updated_item = await convex.query(
                "items:get",
                {"id": item_id, "householdId": household_id},
            )
            result["action_executed"] = "moved"
            result["item"] = transform_item(updated_item)
            location_display = result.get("location", {}).get("name", location_name)
            result["message"] = f"Artikel '{updated_item.get('name')}' wurde nach '{location_display}' verschoben"
        except Exception as e:
            print(f"Fehler beim Verschieben: {e}")
            result["action_executed"] = "move_failed"
            result["message"] = f"Fehler beim Verschieben: {e}"

    elif action == "move" and not item_id:
        result["action_executed"] = "move_failed"
        result["message"] = f"Artikel '{item_name}' nicht gefunden - kann nicht verschoben werden"

    elif action == "move" and not location_id:
        result["action_executed"] = "move_failed"
        result["message"] = f"Standort '{location_name}' konnte nicht erstellt/gefunden werden"

    elif action == "loan" and item_id and borrower_name:
        try:
            loan_id = await convex.mutation("loans:create", {
                "itemId": item_id,
                "householdId": household_id,
                "createdBy": user_id,
                "borrowerName": borrower_name,
            })
            item = await convex.query(
                "items:get",
                {"id": item_id, "householdId": household_id},
            )
            result["action_executed"] = "loaned"
            result["item"] = transform_item(item)
            result["action_result"] = {"loan_id": loan_id}
            result["message"] = f"Artikel '{item.get('name')}' an {borrower_name} verliehen"
            owner_id = item.get("ownerUserId") if item else None
            if owner_id and owner_id != user_id:
                await convex.mutation(
                    "notifications:create",
                    {
                        "householdId": household_id,
                        "userId": owner_id,
                        "type": "loan",
                        "title": "Dein Artikel wurde verliehen",
                        "message": f"{item.get('name', 'Ein Artikel')} wurde verliehen.",
                        "entityType": "loan",
                        "entityId": loan_id,
                    },
                )
        except Exception as e:
            print(f"Fehler beim Verleihen: {e}")
            result["action_executed"] = "loan_failed"
            result["message"] = f"Fehler beim Verleihen: {e}"

    elif action == "loan" and not item_id:
        result["action_executed"] = "loan_failed"
        result["message"] = f"Artikel '{item_name}' nicht gefunden"

    elif action == "return" and item_id:
        try:
            active_loan = await convex.query(
                "loans:getActiveForItem",
                {"itemId": item_id, "householdId": household_id},
            )
            if active_loan:
                await convex.mutation(
                    "loans:markReturned",
                    {"id": active_loan.get("_id"), "householdId": household_id},
                )
                item = await convex.query(
                    "items:get",
                    {"id": item_id, "householdId": household_id},
                )
                result["action_executed"] = "returned"
                result["item"] = transform_item(item)
                result["message"] = f"Artikel '{item.get('name')}' wurde zurückgegeben"
            else:
                item = await convex.query(
                    "items:get",
                    {"id": item_id, "householdId": household_id},
                )
                result["action_executed"] = "return_failed"
                result["message"] = f"Keine aktive Ausleihe für '{item.get('name')}' gefunden"
        except Exception as e:
            print(f"Fehler bei Rückgabe: {e}")
            result["action_executed"] = "return_failed"
            result["message"] = f"Fehler bei Rückgabe: {e}"

    elif action == "return" and not item_id:
        result["action_executed"] = "return_failed"
        result["message"] = f"Artikel '{item_name}' nicht gefunden"

    elif action == "check_out" and item_id:
        try:
            await convex.mutation(
                "checkInOut:checkOut",
                {"itemId": item_id, "householdId": household_id},
            )
            item = await convex.query(
                "items:get",
                {"id": item_id, "householdId": household_id},
            )
            result["action_executed"] = "checked_out"
            result["item"] = transform_item(item)
            result["message"] = f"Artikel '{item.get('name')}' ausgecheckt"
        except Exception as e:
            print(f"Fehler beim Auschecken: {e}")
            result["action_executed"] = "checkout_failed"
            result["message"] = f"Fehler beim Auschecken: {e}"

    elif action == "check_out" and not item_id:
        result["action_executed"] = "checkout_failed"
        result["message"] = f"Artikel '{item_name}' nicht gefunden"

    elif action == "check_in" and item_id:
        try:
            await convex.mutation(
                "checkInOut:checkIn",
                {"itemId": item_id, "householdId": household_id},
            )
            item = await convex.query(
                "items:get",
                {"id": item_id, "householdId": household_id},
            )
            result["action_executed"] = "checked_in"
            result["item"] = transform_item(item)
            result["message"] = f"Artikel '{item.get('name')}' eingecheckt"
        except Exception as e:
            print(f"Fehler beim Einchecken: {e}")
            result["action_executed"] = "checkin_failed"
            result["message"] = f"Fehler beim Einchecken: {e}"

    elif action == "check_in" and not item_id:
        result["action_executed"] = "checkin_failed"
        result["message"] = f"Artikel '{item_name}' nicht gefunden"

    elif action == "create_location" and new_location_name:
        try:
            # Typ aus Extraktion oder aus dem Namen ableiten
            location_type = new_location_type or infer_location_type(new_location_name)

            # Parent-ID validieren falls vorhanden
            actual_parent_id = None
            if parent_location_id:
                try:
                    parent_loc = await convex.query(
                        "locations:get",
                        {"id": parent_location_id, "householdId": household_id},
                    )
                    if parent_loc:
                        actual_parent_id = parent_location_id
                except Exception as e:
                    print(f"Parent-Standort {parent_location_id} nicht gefunden: {e}")

            # Standort erstellen
            create_args = {
                "name": new_location_name,
                "type": location_type,
                "householdId": household_id,
            }
            if new_location_description:
                create_args["description"] = new_location_description
            if actual_parent_id:
                create_args["parentId"] = actual_parent_id

            new_loc_id = await convex.mutation("locations:create", create_args)
            if new_loc_id:
                new_location = await convex.query(
                    "locations:get",
                    {"id": new_loc_id, "householdId": household_id},
                )
                result["action_executed"] = "location_created"
                result["location"] = transform_location(new_location)
                result["action_result"] = {"location_id": new_loc_id}

                parent_msg = ""
                if actual_parent_id and result.get("location"):
                    parent_msg = f" unter '{parent_location_name or 'übergeordneter Standort'}'"
                elif parent_location_name and not actual_parent_id:
                    parent_msg = f" (Warnung: '{parent_location_name}' nicht gefunden, auf Root-Ebene erstellt)"

                type_labels = {
                    "building": "Gebäude",
                    "floor": "Etage",
                    "room": "Raum",
                    "area": "Bereich",
                    "storage": "Lagerort",
                }
                type_label = type_labels.get(location_type, location_type)
                result["message"] = f"{type_label} '{new_location_name}' wurde erstellt{parent_msg}"
            else:
                result["action_executed"] = "location_create_failed"
                result["message"] = "Standort konnte nicht erstellt werden"
        except Exception as e:
            print(f"Fehler beim Erstellen des Standorts: {e}")
            result["action_executed"] = "location_create_failed"
            result["message"] = f"Fehler beim Erstellen des Standorts: {e}"

    elif action == "create_location" and not new_location_name:
        result["action_executed"] = "location_create_failed"
        result["message"] = "Kein Standortname angegeben"

    else:
        result["action_executed"] = "none"
        result["message"] = "Keine ausführbare Aktion erkannt"

    return result


@router.post("/execute")
async def execute_action(
    extraction: VoiceExtractResponse,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
    user: dict = Depends(get_current_user),
):
    """
    Führt eine Aktion basierend auf den extrahierten Daten aus.

    Wird vom Frontend aufgerufen, nachdem der Benutzer die Daten bestätigt hat.
    """
    try:
        result = await execute_voice_action(
            extraction.model_dump(),
            membership.get("householdId"),
            user.get("_id"),
        )
        context_cache.invalidate(membership.get("householdId"))
        return result
    except Exception as e:
        print(f"Fehler bei Aktionsausführung: {e}")
        return {
            "action_executed": "error",
            "message": f"Fehler bei der Ausführung: {str(e)}",
        }


@router.post("/transcribe", response_model=VoiceTranscribeResponse)
async def transcribe_audio(
    file: UploadFile = File(...),
    language: str = "de",
    membership: dict = Depends(get_current_membership),
):
    try:
        groq = get_groq_service()
        audio_data = await file.read()
        result = await groq.transcribe(
            audio_data,
            filename=file.filename or "audio.webm",
            language=language,
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Transcription failed: {str(e)}")


@router.post("/extract", response_model=VoiceExtractResponse)
async def extract_info(
    text: str,
    membership: dict = Depends(get_current_membership),
):
    try:
        gemini = get_gemini_service()

        # Alle existierenden Daten laden für besseres Matching
        locations, items = await context_cache.get_context(
            membership.get("householdId"),
            lambda: fetch_all_locations(membership.get("householdId")),
            lambda: fetch_all_items(membership.get("householdId")),
        )

        result = await gemini.extract_item_info(
            text,
            existing_locations=locations,
            existing_items=items,
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Extraction failed: {str(e)}")


@router.post("/process")
async def process_voice(
    file: UploadFile = File(...),
    language: str = "de",
    auto_execute: bool = True,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
    user: dict = Depends(get_current_user),
):
    """
    Verarbeitet Spracheingabe und führt optional die erkannte Aktion aus.

    - Transkribiert Audio mit Groq Whisper
    - Lädt alle existierenden Standorte und Artikel
    - Extrahiert strukturierte Daten mit Gemini (inkl. Matching)
    - Führt Aktion aus (erstellen, suchen, verschieben, etc.)
    """
    # 1. Transkription
    try:
        groq = get_groq_service()
        audio_data = await file.read()
        transcription = await groq.transcribe(
            audio_data,
            filename=file.filename or "audio.webm",
            language=language,
        )
        print(f"Transkription: {transcription['text']}")
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Transcription failed: {str(e)}"
        )

    # 2. Alle existierenden Daten laden
    try:
        locations, items = await context_cache.get_context(
            membership.get("householdId"),
            lambda: fetch_all_locations(membership.get("householdId")),
            lambda: fetch_all_items(membership.get("householdId")),
        )
        print(f"Geladene Daten: {len(locations)} Standorte, {len(items)} Artikel")
    except Exception as e:
        print(f"Fehler beim Laden der Daten: {e}")
        locations = []
        items = []

    # 3. Extraktion mit Gemini (mit Kontext der existierenden Daten)
    try:
        gemini = get_gemini_service()
        extraction = await gemini.extract_item_info(
            transcription["text"],
            existing_locations=locations,
            existing_items=items,
        )
        print(f"Extraktion: {extraction}")
    except Exception as e:
        print(f"Gemini Extraktion fehlgeschlagen: {e}")
        extraction = {
            "item_id": None,
            "item_name": None,
            "description": None,
            "location_id": None,
            "location_name": None,
            "action": None,
            "borrower_name": None,
            "new_location_name": None,
            "new_location_type": None,
            "new_location_description": None,
            "parent_location_id": None,
            "parent_location_name": None,
            "raw_text": transcription["text"],
        }

    # 4. Aktion ausführen
    action_result = None
    if auto_execute:
        try:
            action_result = await execute_voice_action(
                extraction,
                membership.get("householdId"),
                user.get("_id"),
            )
            print(f"Aktion Ergebnis: {action_result}")
            context_cache.invalidate(membership.get("householdId"))
        except Exception as e:
            print(f"Fehler bei Aktionsausführung: {e}")
            action_result = {
                "action_executed": "error",
                "message": f"Fehler bei der Ausführung: {str(e)}",
            }

    # Für Frontend-Kompatibilität: location auf location_name mappen
    if "location" not in extraction and extraction.get("location_name"):
        extraction["location"] = extraction["location_name"]

    return {
        "transcription": transcription,
        "extraction": extraction,
        "action_result": action_result,
    }
