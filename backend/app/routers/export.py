from fastapi import APIRouter, HTTPException, UploadFile, File, Depends
from fastapi.responses import StreamingResponse
from typing import Optional, List
from pydantic import BaseModel
import csv
import io
import json
from datetime import datetime

from ..services.convex_client import convex
from ..deps import get_current_membership, get_current_user, require_role

router = APIRouter(prefix="/api/export", tags=["export"])


class ImportResult(BaseModel):
    success: bool
    imported_count: int
    skipped_count: int
    errors: List[str]


def transform_item(item: dict) -> dict:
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
        "tags": item.get("tags", []),
        "price": item.get("price"),
        "purchase_date": item.get("purchaseDate"),
        "is_consumable": item.get("isConsumable"),
        "quantity": item.get("quantity"),
        "unit": item.get("unit"),
        "min_quantity": item.get("minQuantity"),
        "usage_count": item.get("usageCount", 0),
        "last_used_at": item.get("lastUsedAt"),
        "created_at": item.get("createdAt"),
        "updated_at": item.get("updatedAt"),
    }


def transform_location(loc: dict) -> dict:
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


def export_location_json(loc: dict) -> dict:
    return {
        "id": loc.get("_id"),
        "name": loc.get("name"),
        "description": loc.get("description"),
        "parent_id": loc.get("parentId"),
        "type": loc.get("type"),
        "created_at": loc.get("createdAt"),
    }


def export_item_json(item: dict) -> dict:
    return {
        "id": item.get("_id"),
        "name": item.get("name"),
        "description": item.get("description"),
        "location_id": item.get("locationId"),
        "owner_user_id": item.get("ownerUserId"),
        "barcode": item.get("barcode"),
        "qr_code": item.get("qrCode"),
        "nfc_tag_id": item.get("nfcTagId"),
        "tags": item.get("tags", []),
        "price": item.get("price"),
        "purchase_date": item.get("purchaseDate"),
        "is_consumable": item.get("isConsumable"),
        "quantity": item.get("quantity"),
        "unit": item.get("unit"),
        "min_quantity": item.get("minQuantity"),
        "maintenance_interval_days": item.get("maintenanceIntervalDays"),
        "last_maintenance_at": item.get("lastMaintenanceAt"),
        "next_maintenance_at": item.get("nextMaintenanceAt"),
        "maintenance_notes": item.get("maintenanceNotes"),
        "warranty_end_date": item.get("warrantyEndDate"),
        "expected_lifetime_years": item.get("expectedLifetimeYears"),
        "depreciation_method": item.get("depreciationMethod"),
        "related_item_ids": item.get("relatedItemIds", []),
        "usage_count": item.get("usageCount", 0),
        "last_used_at": item.get("lastUsedAt"),
        "created_at": item.get("createdAt"),
        "updated_at": item.get("updatedAt"),
    }


def export_loan_json(loan: dict) -> dict:
    return {
        "id": loan.get("_id"),
        "item_id": loan.get("itemId"),
        "borrower_name": loan.get("borrowerName"),
        "borrower_contact": loan.get("borrowerContact"),
        "loaned_at": loan.get("loanedAt"),
        "expected_return_at": loan.get("expectedReturnAt"),
        "returned_at": loan.get("returnedAt"),
        "notes": loan.get("notes"),
    }


def export_checkinout_json(record: dict) -> dict:
    return {
        "id": record.get("_id"),
        "item_id": record.get("itemId"),
        "action": record.get("action"),
        "timestamp": record.get("timestamp"),
        "note": record.get("note"),
    }


def export_inventory_json(session: dict) -> dict:
    return {
        "id": session.get("_id"),
        "location_id": session.get("locationId"),
        "started_at": session.get("startedAt"),
        "completed_at": session.get("completedAt"),
        "status": session.get("status"),
        "scanned_item_ids": session.get("scannedItemIds", []),
        "missing_item_ids": session.get("missingItemIds", []),
        "notes": session.get("notes"),
    }


async def read_json_file(file: UploadFile) -> dict:
    content = await file.read()
    try:
        return json.loads(content.decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=400, detail="Ungültige JSON-Datei")


@router.get("/items/csv")
async def export_items_csv(
    location_id: Optional[str] = None,
    membership: dict = Depends(get_current_membership),
):
    """Exportiert alle Artikel als CSV-Datei."""
    args = {}
    if location_id:
        args["locationId"] = location_id
    args["householdId"] = membership.get("householdId")

    items = await convex.query("items:list", args)
    if items is None:
        items = []

    locations = await convex.query("locations:list", {"householdId": membership.get("householdId")})
    location_map = {loc.get("_id"): loc.get("name") for loc in (locations or [])}

    output = io.StringIO()
    writer = csv.writer(output, delimiter=";", quoting=csv.QUOTE_ALL)

    # Header
    writer.writerow([
        "ID",
        "Name",
        "Beschreibung",
        "Standort",
        "Barcode",
        "QR-Code",
        "NFC-Tag",
        "Tags",
        "Preis",
        "Kaufdatum",
        "Verbrauchsartikel",
        "Menge",
        "Einheit",
        "Mindestmenge",
        "Nutzungen",
        "Erstellt am",
    ])

    for item in items:
        transformed = transform_item(item)
        location_name = location_map.get(transformed.get("location_id"), "")
        created_at = ""
        if transformed.get("created_at"):
            created_at = datetime.fromtimestamp(transformed["created_at"] / 1000).strftime("%d.%m.%Y %H:%M")
        purchase_date = ""
        if transformed.get("purchase_date"):
            purchase_date = datetime.fromtimestamp(transformed["purchase_date"] / 1000).strftime("%d.%m.%Y")
        price = transformed.get("price")
        price_str = f"{price:.2f}" if price is not None else ""

        writer.writerow([
            transformed.get("_id", ""),
            transformed.get("name", ""),
            transformed.get("description", ""),
            location_name,
            transformed.get("barcode", ""),
            transformed.get("qr_code", ""),
            transformed.get("nfc_tag_id", ""),
            ", ".join(transformed.get("tags") or []),
            price_str,
            purchase_date,
            "Ja" if transformed.get("is_consumable") else "Nein",
            transformed.get("quantity", ""),
            transformed.get("unit", ""),
            transformed.get("min_quantity", ""),
            transformed.get("usage_count", 0),
            created_at,
        ])

    output.seek(0)

    filename = f"inventar_artikel_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"

    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Content-Type": "text/csv; charset=utf-8",
        },
    )


@router.get("/locations/csv")
async def export_locations_csv(
    membership: dict = Depends(get_current_membership),
):
    """Exportiert alle Standorte als CSV-Datei."""
    locations = await convex.query("locations:list", {"householdId": membership.get("householdId")})
    if locations is None:
        locations = []

    location_map = {loc.get("_id"): loc.get("name") for loc in locations}

    output = io.StringIO()
    writer = csv.writer(output, delimiter=";", quoting=csv.QUOTE_ALL)

    # Header
    writer.writerow([
        "ID",
        "Name",
        "Beschreibung",
        "Typ",
        "Übergeordneter Standort",
        "Erstellt am",
    ])

    type_labels = {
        "building": "Gebäude",
        "floor": "Etage",
        "room": "Raum",
        "area": "Bereich",
        "storage": "Lagerort",
    }

    for loc in locations:
        transformed = transform_location(loc)
        parent_name = location_map.get(transformed.get("parent_id"), "")
        created_at = ""
        if transformed.get("created_at"):
            created_at = datetime.fromtimestamp(transformed["created_at"] / 1000).strftime("%d.%m.%Y %H:%M")

        writer.writerow([
            transformed.get("_id", ""),
            transformed.get("name", ""),
            transformed.get("description", ""),
            type_labels.get(transformed.get("type"), transformed.get("type", "")),
            parent_name,
            created_at,
        ])

    output.seek(0)

    filename = f"inventar_standorte_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"

    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Content-Type": "text/csv; charset=utf-8",
        },
    )


@router.get("/loans/csv")
async def export_loans_csv(
    active_only: bool = False,
    membership: dict = Depends(get_current_membership),
):
    """Exportiert alle Leihgaben als CSV-Datei."""
    args = {}
    if active_only:
        args["activeOnly"] = True
    args["householdId"] = membership.get("householdId")

    loans = await convex.query("loans:list", args)
    if loans is None:
        loans = []

    items = await convex.query("items:list", {"householdId": membership.get("householdId")})
    item_map = {item.get("_id"): item.get("name") for item in (items or [])}

    output = io.StringIO()
    writer = csv.writer(output, delimiter=";", quoting=csv.QUOTE_ALL)

    # Header
    writer.writerow([
        "ID",
        "Artikel",
        "Entleiher",
        "Kontakt",
        "Ausgeliehen am",
        "Fällig am",
        "Zurückgegeben am",
        "Notizen",
        "Status",
    ])

    for loan in loans:
        item_name = item_map.get(loan.get("itemId"), "")
        loaned_at = ""
        if loan.get("loanedAt"):
            loaned_at = datetime.fromtimestamp(loan["loanedAt"] / 1000).strftime("%d.%m.%Y %H:%M")
        expected_return = ""
        if loan.get("expectedReturnAt"):
            expected_return = datetime.fromtimestamp(loan["expectedReturnAt"] / 1000).strftime("%d.%m.%Y")
        returned_at = ""
        if loan.get("returnedAt"):
            returned_at = datetime.fromtimestamp(loan["returnedAt"] / 1000).strftime("%d.%m.%Y %H:%M")

        status = "Aktiv"
        if loan.get("returnedAt"):
            status = "Zurückgegeben"
        elif loan.get("expectedReturnAt") and loan["expectedReturnAt"] < datetime.now().timestamp() * 1000:
            status = "Überfällig"

        writer.writerow([
            loan.get("_id", ""),
            item_name,
            loan.get("borrowerName", ""),
            loan.get("borrowerContact", ""),
            loaned_at,
            expected_return,
            returned_at,
            loan.get("notes", ""),
            status,
        ])

    output.seek(0)

    suffix = "_aktiv" if active_only else ""
    filename = f"inventar_leihgaben{suffix}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"

    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Content-Type": "text/csv; charset=utf-8",
        },
    )


@router.get("/full/csv")
async def export_full_csv(
    membership: dict = Depends(get_current_membership),
):
    """Exportiert das komplette Inventar als ZIP mit mehreren CSV-Dateien."""
    import zipfile

    items = await convex.query("items:list", {"householdId": membership.get("householdId")})
    locations = await convex.query("locations:list", {"householdId": membership.get("householdId")})
    loans = await convex.query("loans:list", {"householdId": membership.get("householdId")})

    if items is None:
        items = []
    if locations is None:
        locations = []
    if loans is None:
        loans = []

    location_map = {loc.get("_id"): loc.get("name") for loc in locations}
    item_map = {item.get("_id"): item.get("name") for item in items}

    # Create ZIP in memory
    zip_buffer = io.BytesIO()

    with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zip_file:
        # Items CSV
        items_csv = io.StringIO()
        writer = csv.writer(items_csv, delimiter=";", quoting=csv.QUOTE_ALL)
        writer.writerow(["ID", "Name", "Beschreibung", "Standort", "Barcode", "QR-Code", "NFC-Tag", "Tags", "Preis", "Kaufdatum", "Verbrauchsartikel", "Menge", "Einheit", "Mindestmenge", "Nutzungen", "Erstellt am"])
        for item in items:
            transformed = transform_item(item)
            location_name = location_map.get(transformed.get("location_id"), "")
            created_at = datetime.fromtimestamp(transformed["created_at"] / 1000).strftime("%d.%m.%Y %H:%M") if transformed.get("created_at") else ""
            purchase_date = datetime.fromtimestamp(transformed["purchase_date"] / 1000).strftime("%d.%m.%Y") if transformed.get("purchase_date") else ""
            price = transformed.get("price")
            price_str = f"{price:.2f}" if price is not None else ""
            writer.writerow([
                transformed.get("_id", ""), transformed.get("name", ""), transformed.get("description", ""),
                location_name, transformed.get("barcode", ""), transformed.get("qr_code", ""),
                transformed.get("nfc_tag_id", ""), ", ".join(transformed.get("tags") or []),
                price_str, purchase_date,
                "Ja" if transformed.get("is_consumable") else "Nein", transformed.get("quantity", ""),
                transformed.get("unit", ""), transformed.get("min_quantity", ""),
                transformed.get("usage_count", 0), created_at,
            ])
        zip_file.writestr("artikel.csv", items_csv.getvalue())

        # Locations CSV
        locations_csv = io.StringIO()
        writer = csv.writer(locations_csv, delimiter=";", quoting=csv.QUOTE_ALL)
        writer.writerow(["ID", "Name", "Beschreibung", "Typ", "Übergeordneter Standort", "Erstellt am"])
        type_labels = {"building": "Gebäude", "floor": "Etage", "room": "Raum", "area": "Bereich", "storage": "Lagerort"}
        for loc in locations:
            transformed = transform_location(loc)
            parent_name = location_map.get(transformed.get("parent_id"), "")
            created_at = datetime.fromtimestamp(transformed["created_at"] / 1000).strftime("%d.%m.%Y %H:%M") if transformed.get("created_at") else ""
            writer.writerow([
                transformed.get("_id", ""), transformed.get("name", ""), transformed.get("description", ""),
                type_labels.get(transformed.get("type"), transformed.get("type", "")), parent_name, created_at,
            ])
        zip_file.writestr("standorte.csv", locations_csv.getvalue())

        # Loans CSV
        loans_csv = io.StringIO()
        writer = csv.writer(loans_csv, delimiter=";", quoting=csv.QUOTE_ALL)
        writer.writerow(["ID", "Artikel", "Entleiher", "Kontakt", "Ausgeliehen am", "Fällig am", "Zurückgegeben am", "Notizen", "Status"])
        for loan in loans:
            item_name = item_map.get(loan.get("itemId"), "")
            loaned_at = datetime.fromtimestamp(loan["loanedAt"] / 1000).strftime("%d.%m.%Y %H:%M") if loan.get("loanedAt") else ""
            expected_return = datetime.fromtimestamp(loan["expectedReturnAt"] / 1000).strftime("%d.%m.%Y") if loan.get("expectedReturnAt") else ""
            returned_at = datetime.fromtimestamp(loan["returnedAt"] / 1000).strftime("%d.%m.%Y %H:%M") if loan.get("returnedAt") else ""
            status = "Zurückgegeben" if loan.get("returnedAt") else ("Überfällig" if loan.get("expectedReturnAt") and loan["expectedReturnAt"] < datetime.now().timestamp() * 1000 else "Aktiv")
            writer.writerow([
                loan.get("_id", ""), item_name, loan.get("borrowerName", ""), loan.get("borrowerContact", ""),
                loaned_at, expected_return, returned_at, loan.get("notes", ""), status,
            ])
        zip_file.writestr("leihgaben.csv", loans_csv.getvalue())

    zip_buffer.seek(0)

    filename = f"inventar_komplett_{datetime.now().strftime('%Y%m%d_%H%M%S')}.zip"

    return StreamingResponse(
        iter([zip_buffer.getvalue()]),
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
        },
    )


def _json_download(payload: dict, filename: str) -> StreamingResponse:
    content = json.dumps(payload, ensure_ascii=False, indent=2)
    return StreamingResponse(
        iter([content]),
        media_type="application/json; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Content-Type": "application/json; charset=utf-8",
        },
    )


@router.get("/full/json")
async def export_full_json(
    membership: dict = Depends(get_current_membership),
):
    household_id = membership.get("householdId")
    items = await convex.query("items:list", {"householdId": household_id}) or []
    locations = await convex.query("locations:list", {"householdId": household_id}) or []
    loans = await convex.query("loans:list", {"householdId": household_id}) or []
    check_in_out = await convex.query("checkInOut:list", {"householdId": household_id}) or []
    inventory_sessions = await convex.query(
        "inventorySessions:listByHousehold", {"householdId": household_id}
    ) or []
    household = await convex.query("households:get", {"id": household_id})

    payload = {
        "version": 1,
        "exported_at": int(datetime.now().timestamp() * 1000),
        "household": {
            "name": household.get("name") if household else None,
        },
        "data": {
            "locations": [export_location_json(loc) for loc in locations],
            "items": [export_item_json(item) for item in items],
            "loans": [export_loan_json(loan) for loan in loans],
            "check_in_out": [export_checkinout_json(r) for r in check_in_out],
            "inventory_sessions": [export_inventory_json(s) for s in inventory_sessions],
        },
    }

    filename = f"inventar_backup_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json"
    return _json_download(payload, filename)


@router.get("/locations/structure")
async def export_location_structure(
    membership: dict = Depends(get_current_membership),
):
    household_id = membership.get("householdId")
    locations = await convex.query("locations:list", {"householdId": household_id}) or []

    payload = {
        "version": 1,
        "exported_at": int(datetime.now().timestamp() * 1000),
        "locations": [export_location_json(loc) for loc in locations],
    }

    filename = f"standorte_struktur_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json"
    return _json_download(payload, filename)


@router.post("/full/json", response_model=ImportResult)
async def import_full_json(
    file: UploadFile = File(...),
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
    user: dict = Depends(get_current_user),
):
    payload = await read_json_file(file)
    data = payload.get("data", payload)

    locations = data.get("locations", [])
    items = data.get("items", [])
    loans = data.get("loans", [])
    check_in_out = data.get("check_in_out", data.get("checkInOut", []))
    inventory_sessions = data.get("inventory_sessions", data.get("inventorySessions", []))

    imported_count = 0
    skipped_count = 0
    errors: list[str] = []

    household_id = membership.get("householdId")
    user_id = user.get("_id")

    location_map: dict[str, str] = {}
    remaining_locations = list(locations)
    safety = 0
    while remaining_locations and safety < 10000:
        safety += 1
        progress = False
        for loc in list(remaining_locations):
            loc_id = loc.get("id")
            name = (loc.get("name") or "").strip()
            if not loc_id or not name:
                skipped_count += 1
                errors.append("Standort mit fehlender ID oder Name übersprungen")
                remaining_locations.remove(loc)
                continue

            parent_old = loc.get("parent_id")
            if parent_old and parent_old not in location_map:
                continue

            parent_new = location_map.get(parent_old)
            loc_type = loc.get("type") or "room"
            if loc_type not in ["building", "floor", "room", "area", "storage"]:
                loc_type = "room"

            new_id = await convex.mutation(
                "admin:importLocation",
                {
                    "householdId": household_id,
                    "name": name,
                    "description": loc.get("description"),
                    "parentId": parent_new,
                    "type": loc_type,
                    "createdAt": loc.get("created_at"),
                },
            )
            location_map[loc_id] = new_id
            imported_count += 1
            remaining_locations.remove(loc)
            progress = True

        if not progress:
            for loc in list(remaining_locations):
                loc_id = loc.get("id")
                name = (loc.get("name") or "").strip()
                if not loc_id or not name:
                    skipped_count += 1
                    errors.append("Standort mit fehlender ID oder Name übersprungen")
                    remaining_locations.remove(loc)
                    continue
                loc_type = loc.get("type") or "room"
                if loc_type not in ["building", "floor", "room", "area", "storage"]:
                    loc_type = "room"
                new_id = await convex.mutation(
                    "admin:importLocation",
                    {
                        "householdId": household_id,
                        "name": name,
                        "description": loc.get("description"),
                        "parentId": None,
                        "type": loc_type,
                        "createdAt": loc.get("created_at"),
                    },
                )
                location_map[loc_id] = new_id
                imported_count += 1
                remaining_locations.remove(loc)

    item_map: dict[str, str] = {}
    for item in items:
        item_id = item.get("id")
        name = (item.get("name") or "").strip()
        if not item_id or not name:
            skipped_count += 1
            errors.append("Artikel mit fehlender ID oder Name übersprungen")
            continue

        new_location_id = location_map.get(item.get("location_id")) if item.get("location_id") else None
        created = await convex.mutation(
            "admin:importItem",
            {
                "householdId": household_id,
                "ownerUserId": user_id,
                "name": name,
                "description": item.get("description"),
                "locationId": new_location_id,
                "barcode": item.get("barcode"),
                "qrCode": item.get("qr_code"),
                "nfcTagId": item.get("nfc_tag_id"),
                "tags": item.get("tags"),
                "price": item.get("price"),
                "purchaseDate": item.get("purchase_date"),
                "isConsumable": item.get("is_consumable"),
                "quantity": item.get("quantity"),
                "unit": item.get("unit"),
                "minQuantity": item.get("min_quantity"),
                "maintenanceIntervalDays": item.get("maintenance_interval_days"),
                "lastMaintenanceAt": item.get("last_maintenance_at"),
                "nextMaintenanceAt": item.get("next_maintenance_at"),
                "maintenanceNotes": item.get("maintenance_notes"),
                "warrantyEndDate": item.get("warranty_end_date"),
                "expectedLifetimeYears": item.get("expected_lifetime_years"),
                "depreciationMethod": item.get("depreciation_method"),
                "usageCount": item.get("usage_count"),
                "lastUsedAt": item.get("last_used_at"),
                "createdAt": item.get("created_at"),
                "updatedAt": item.get("updated_at"),
            },
        )
        item_map[item_id] = created.get("id") if isinstance(created, dict) else created
        imported_count += 1

    for item in items:
        related = item.get("related_item_ids") or []
        if not related:
            continue
        new_item_id = item_map.get(item.get("id"))
        if not new_item_id:
            continue
        for rel_id in related:
            new_rel_id = item_map.get(rel_id)
            if not new_rel_id:
                continue
            await convex.mutation(
                "items:addRelatedItem",
                {
                    "itemId": new_item_id,
                    "relatedItemId": new_rel_id,
                    "householdId": household_id,
                },
            )

    for loan in loans:
        new_item_id = item_map.get(loan.get("item_id"))
        if not new_item_id:
            skipped_count += 1
            errors.append("Leihgabe übersprungen (Artikel fehlt)")
            continue
        await convex.mutation(
            "admin:importLoan",
            {
                "householdId": household_id,
                "createdBy": user_id,
                "itemId": new_item_id,
                "borrowerName": loan.get("borrower_name") or "Unbekannt",
                "borrowerContact": loan.get("borrower_contact"),
                "loanedAt": loan.get("loaned_at"),
                "expectedReturnAt": loan.get("expected_return_at"),
                "returnedAt": loan.get("returned_at"),
                "notes": loan.get("notes"),
            },
        )
        imported_count += 1

    for record in check_in_out:
        new_item_id = item_map.get(record.get("item_id"))
        if not new_item_id:
            skipped_count += 1
            errors.append("Check-in/out übersprungen (Artikel fehlt)")
            continue
        await convex.mutation(
            "admin:importCheckInOut",
            {
                "householdId": household_id,
                "itemId": new_item_id,
                "action": record.get("action") or "check_in",
                "timestamp": record.get("timestamp"),
                "note": record.get("note"),
            },
        )
        imported_count += 1

    for session in inventory_sessions:
        new_location_id = location_map.get(session.get("location_id"))
        if not new_location_id:
            skipped_count += 1
            errors.append("Inventur-Session übersprungen (Standort fehlt)")
            continue
        status = session.get("status") or "completed"
        if status not in ["in_progress", "completed", "cancelled"]:
            status = "completed"
        scanned = [item_map.get(i) for i in (session.get("scanned_item_ids") or [])]
        scanned = [i for i in scanned if i]
        missing = [item_map.get(i) for i in (session.get("missing_item_ids") or [])]
        missing = [i for i in missing if i]

        await convex.mutation(
            "admin:importInventorySession",
            {
                "householdId": household_id,
                "locationId": new_location_id,
                "startedAt": session.get("started_at"),
                "completedAt": session.get("completed_at"),
                "status": status,
                "scannedItemIds": scanned,
                "missingItemIds": missing,
                "notes": session.get("notes"),
            },
        )
        imported_count += 1

    return ImportResult(
        success=imported_count > 0,
        imported_count=imported_count,
        skipped_count=skipped_count,
        errors=errors[:10],
    )


@router.post("/locations/structure", response_model=ImportResult)
async def import_location_structure(
    file: UploadFile = File(...),
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
):
    payload = await read_json_file(file)
    data = payload.get("data", payload)
    locations = data.get("locations", payload.get("locations", [])) or []

    existing_locations = await convex.query("locations:list", {"householdId": membership.get("householdId")}) or []
    existing_map: dict[str, str] = {}
    for loc in existing_locations:
        key = f"{loc.get('parentId') or 'root'}::{(loc.get('name') or '').lower()}"
        existing_map[key] = loc.get("_id")

    location_map: dict[str, str] = {}
    imported_count = 0
    skipped_count = 0
    errors: list[str] = []

    remaining_locations = list(locations)
    safety = 0
    while remaining_locations and safety < 10000:
        safety += 1
        progress = False
        for loc in list(remaining_locations):
            loc_id = loc.get("id")
            name = (loc.get("name") or "").strip()
            if not loc_id or not name:
                skipped_count += 1
                errors.append("Standort mit fehlender ID oder Name übersprungen")
                remaining_locations.remove(loc)
                continue

            parent_old = loc.get("parent_id")
            if parent_old and parent_old not in location_map:
                continue

            parent_new = location_map.get(parent_old)
            key = f"{parent_new or 'root'}::{name.lower()}"
            if key in existing_map:
                location_map[loc_id] = existing_map[key]
                skipped_count += 1
                remaining_locations.remove(loc)
                progress = True
                continue

            loc_type = loc.get("type") or "room"
            if loc_type not in ["building", "floor", "room", "area", "storage"]:
                loc_type = "room"

            new_id = await convex.mutation(
                "admin:importLocation",
                {
                    "householdId": membership.get("householdId"),
                    "name": name,
                    "description": loc.get("description"),
                    "parentId": parent_new,
                    "type": loc_type,
                    "createdAt": loc.get("created_at"),
                },
            )
            location_map[loc_id] = new_id
            existing_map[key] = new_id
            imported_count += 1
            remaining_locations.remove(loc)
            progress = True

        if not progress:
            for loc in list(remaining_locations):
                loc_id = loc.get("id")
                name = (loc.get("name") or "").strip()
                if not loc_id or not name:
                    skipped_count += 1
                    errors.append("Standort mit fehlender ID oder Name übersprungen")
                    remaining_locations.remove(loc)
                    continue
                key = f"root::{name.lower()}"
                if key in existing_map:
                    location_map[loc_id] = existing_map[key]
                    skipped_count += 1
                    remaining_locations.remove(loc)
                    continue

                loc_type = loc.get("type") or "room"
                if loc_type not in ["building", "floor", "room", "area", "storage"]:
                    loc_type = "room"
                new_id = await convex.mutation(
                    "admin:importLocation",
                    {
                        "householdId": membership.get("householdId"),
                        "name": name,
                        "description": loc.get("description"),
                        "parentId": None,
                        "type": loc_type,
                        "createdAt": loc.get("created_at"),
                    },
                )
                location_map[loc_id] = new_id
                existing_map[key] = new_id
                imported_count += 1
                remaining_locations.remove(loc)

    return ImportResult(
        success=imported_count > 0,
        imported_count=imported_count,
        skipped_count=skipped_count,
        errors=errors[:10],
    )


@router.post("/items/csv", response_model=ImportResult)
async def import_items_csv(
    file: UploadFile = File(...),
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
    user: dict = Depends(get_current_user),
):
    """Importiert Artikel aus einer CSV-Datei."""
    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="Nur CSV-Dateien werden unterstützt")

    content = await file.read()
    try:
        text = content.decode('utf-8-sig')
    except UnicodeDecodeError:
        try:
            text = content.decode('latin-1')
        except UnicodeDecodeError:
            raise HTTPException(status_code=400, detail="Datei-Encoding nicht unterstützt")

    reader = csv.DictReader(io.StringIO(text), delimiter=';')

    locations = await convex.query("locations:list", {"householdId": membership.get("householdId")})
    location_name_to_id = {loc.get("name"): loc.get("_id") for loc in (locations or [])}

    imported_count = 0
    skipped_count = 0
    errors = []

    for row_num, row in enumerate(reader, start=2):
        try:
            name = row.get("Name", "").strip()
            if not name:
                skipped_count += 1
                errors.append(f"Zeile {row_num}: Name fehlt")
                continue

            location_name = row.get("Standort", "").strip()
            location_id = location_name_to_id.get(location_name) if location_name else None

            price = None
            price_str = row.get("Preis", "").strip().replace(",", ".")
            if price_str:
                try:
                    price = float(price_str)
                except ValueError:
                    pass

            purchase_date = None
            date_str = row.get("Kaufdatum", "").strip()
            if date_str:
                try:
                    dt = datetime.strptime(date_str, "%d.%m.%Y")
                    purchase_date = int(dt.timestamp() * 1000)
                except ValueError:
                    pass

            is_consumable = row.get("Verbrauchsartikel", "").strip().lower() in ["ja", "yes", "1", "true"]

            quantity = None
            qty_str = row.get("Menge", "").strip()
            if qty_str:
                try:
                    quantity = float(qty_str)
                except ValueError:
                    pass

            min_quantity = None
            min_qty_str = row.get("Mindestmenge", "").strip()
            if min_qty_str:
                try:
                    min_quantity = float(min_qty_str)
                except ValueError:
                    pass

            tags = []
            tags_str = row.get("Tags", "").strip()
            if tags_str:
                tags = [t.strip() for t in tags_str.split(",") if t.strip()]

            item_data = {
                "name": name,
                "description": row.get("Beschreibung", "").strip() or None,
                "locationId": location_id,
                "householdId": membership.get("householdId"),
                "ownerUserId": user.get("_id"),
                "barcode": row.get("Barcode", "").strip() or None,
                "nfcTagId": row.get("NFC-Tag", "").strip() or None,
                "tags": tags if tags else None,
                "price": price,
                "purchaseDate": purchase_date,
                "isConsumable": is_consumable if is_consumable else None,
                "quantity": quantity,
                "unit": row.get("Einheit", "").strip() or None,
                "minQuantity": min_quantity,
            }

            item_data = {k: v for k, v in item_data.items() if v is not None}

            await convex.mutation("items:create", item_data)
            imported_count += 1

        except Exception as e:
            skipped_count += 1
            errors.append(f"Zeile {row_num}: {str(e)}")

    return ImportResult(
        success=imported_count > 0,
        imported_count=imported_count,
        skipped_count=skipped_count,
        errors=errors[:10]
    )


@router.post("/locations/csv", response_model=ImportResult)
async def import_locations_csv(
    file: UploadFile = File(...),
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
):
    """Importiert Standorte aus einer CSV-Datei."""
    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="Nur CSV-Dateien werden unterstützt")

    content = await file.read()
    try:
        text = content.decode('utf-8-sig')
    except UnicodeDecodeError:
        try:
            text = content.decode('latin-1')
        except UnicodeDecodeError:
            raise HTTPException(status_code=400, detail="Datei-Encoding nicht unterstützt")

    reader = csv.DictReader(io.StringIO(text), delimiter=';')

    type_labels_reverse = {
        "Gebäude": "building",
        "Etage": "floor",
        "Raum": "room",
        "Bereich": "area",
        "Lagerort": "storage",
    }

    locations = await convex.query("locations:list", {"householdId": membership.get("householdId")})
    location_name_to_id = {loc.get("name"): loc.get("_id") for loc in (locations or [])}

    imported_count = 0
    skipped_count = 0
    errors = []

    rows = list(reader)

    for row_num, row in enumerate(rows, start=2):
        try:
            name = row.get("Name", "").strip()
            if not name:
                skipped_count += 1
                errors.append(f"Zeile {row_num}: Name fehlt")
                continue

            if name in location_name_to_id:
                skipped_count += 1
                errors.append(f"Zeile {row_num}: Standort '{name}' existiert bereits")
                continue

            type_label = row.get("Typ", "").strip()
            loc_type = type_labels_reverse.get(type_label, type_label.lower())
            if loc_type not in ["building", "floor", "room", "area", "storage"]:
                loc_type = "room"

            parent_name = row.get("Übergeordneter Standort", "").strip()
            parent_id = location_name_to_id.get(parent_name) if parent_name else None

            location_data = {
                "name": name,
                "description": row.get("Beschreibung", "").strip() or None,
                "type": loc_type,
                "parentId": parent_id,
                "householdId": membership.get("householdId"),
            }

            location_data = {k: v for k, v in location_data.items() if v is not None}

            new_id = await convex.mutation("locations:create", location_data)
            location_name_to_id[name] = new_id
            imported_count += 1

        except Exception as e:
            skipped_count += 1
            errors.append(f"Zeile {row_num}: {str(e)}")

    return ImportResult(
        success=imported_count > 0,
        imported_count=imported_count,
        skipped_count=skipped_count,
        errors=errors[:10]
    )
