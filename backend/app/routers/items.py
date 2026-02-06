from fastapi import APIRouter, HTTPException, UploadFile, File, Depends
from typing import Optional, List

from ..models.schemas import (
    ItemCreate,
    ItemUpdate,
    Item,
    ItemCreateResponse,
    QRCodeResponse,
    ImageUploadResponse,
    ImageAnalysisResponse,
    ShoppingListItem,
    ItemValuation,
    TotalValuation,
    SpendingReportResponse,
)
from ..services.convex_client import convex
from ..services.qr_generator import generate_qr_code
from ..services.barcode_gen import generate_barcode, get_supported_barcode_types
from ..services.gemini_extract import get_gemini_service
from ..services.audit import log_audit
from ..deps import get_current_membership, get_current_user, require_role

router = APIRouter(prefix="/api/items", tags=["items"])


def transform_item(item: dict) -> dict:
    if not item:
        return None
    return {
        "_id": item.get("_id"),
        "name": item.get("name"),
        "description": item.get("description"),
        "location_id": item.get("locationId"),
        "owner_user_id": item.get("ownerUserId"),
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


# ============================================
# STATIC ROUTES (must come before /{item_id})
# ============================================

@router.post("", response_model=ItemCreateResponse)
async def create_item(
    item: ItemCreate,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
    user: dict = Depends(get_current_user),
):
    args = {
        "name": item.name,
        "householdId": membership.get("householdId"),
        "ownerUserId": user.get("_id"),
    }

    if item.description:
        args["description"] = item.description
    if item.location_id:
        args["locationId"] = item.location_id
    if item.barcode:
        args["barcode"] = item.barcode
    if item.nfc_tag_id:
        args["nfcTagId"] = item.nfc_tag_id
    if item.tags:
        args["tags"] = item.tags
    if item.price is not None:
        args["price"] = item.price
    if item.purchase_date is not None:
        args["purchaseDate"] = item.purchase_date
    if item.is_consumable is not None:
        args["isConsumable"] = item.is_consumable
    if item.quantity is not None:
        args["quantity"] = item.quantity
    if item.unit:
        args["unit"] = item.unit
    if item.min_quantity is not None:
        args["minQuantity"] = item.min_quantity
    if item.warranty_end_date is not None:
        args["warrantyEndDate"] = item.warranty_end_date
    if item.expected_lifetime_years is not None:
        args["expectedLifetimeYears"] = item.expected_lifetime_years
    if item.depreciation_method is not None:
        args["depreciationMethod"] = item.depreciation_method

    result = await convex.mutation("items:create", args)
    await log_audit(
        membership.get("householdId"),
        user.get("_id"),
        "item_created",
        "item",
        result.get("id"),
        message=f"Artikel erstellt: {item.name}",
    )
    return {"id": result["id"], "qr_code": result["qrCode"]}


@router.get("", response_model=List[Item])
async def list_items(
    location_id: Optional[str] = None,
    search: Optional[str] = None,
    membership: dict = Depends(get_current_membership),
):
    args = {}
    if location_id:
        args["locationId"] = location_id
    if search:
        args["search"] = search

    args["householdId"] = membership.get("householdId")
    items = await convex.query("items:list", args)
    if items is None:
        return []
    return [transform_item(item) for item in items]


@router.post("/analyze-images", response_model=ImageAnalysisResponse)
async def analyze_images(
    files: List[UploadFile] = File(...),
    membership: dict = Depends(get_current_membership),
):
    """Analysiert Bilder mittels Gemini Vision und extrahiert Artikelinformationen."""
    if not files:
        raise HTTPException(status_code=400, detail="Mindestens ein Bild erforderlich")

    if len(files) > 5:
        raise HTTPException(status_code=400, detail="Maximal 5 Bilder erlaubt")

    allowed_types = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]
    max_size = 10 * 1024 * 1024

    images = []
    mime_types = []

    for file in files:
        content_type = file.content_type or "application/octet-stream"
        if content_type not in allowed_types:
            raise HTTPException(
                status_code=400,
                detail=f"Ungültiges Bildformat: {content_type}. Erlaubt: JPEG, PNG, WebP, HEIC"
            )

        content = await file.read()

        if len(content) > max_size:
            raise HTTPException(
                status_code=400,
                detail=f"Bild '{file.filename}' ist zu groß. Maximal 10MB erlaubt."
            )

        images.append(content)
        mime_types.append(content_type)

    try:
        gemini_service = get_gemini_service()
        result = await gemini_service.extract_from_images(images, mime_types)
        return result
    except Exception as e:
        print(f"Image analysis error: {e}")
        raise HTTPException(
            status_code=500,
            detail="Bildanalyse fehlgeschlagen. Bitte versuche es erneut."
        )


@router.get("/barcode-types")
async def get_barcode_types(
    membership: dict = Depends(get_current_membership),
):
    return {"types": get_supported_barcode_types()}


@router.get("/scan/{code}")
async def scan_code(
    code: str,
    membership: dict = Depends(get_current_membership),
):
    item = await convex.query(
        "items:getByQrCode",
        {"qrCode": code, "householdId": membership.get("householdId")},
    )
    if item:
        return {
            "found": True,
            "code_type": "qr",
            "item": transform_item(item),
        }

    item = await convex.query(
        "items:getByBarcode",
        {"barcode": code, "householdId": membership.get("householdId")},
    )
    if item:
        return {
            "found": True,
            "code_type": "barcode",
            "item": transform_item(item),
        }

    return {"found": False, "code_type": "unknown", "item": None}


@router.get("/low-stock", response_model=List[Item])
async def get_low_stock_items(
    membership: dict = Depends(get_current_membership),
):
    """Gibt alle Verbrauchsartikel mit niedrigem Bestand zurück."""
    items = await convex.query("items:getLowStock", {"householdId": membership.get("householdId")})
    if items is None:
        return []
    return [transform_item(item) for item in items]


@router.get("/due-maintenance", response_model=List[Item])
async def get_due_maintenance_items(
    membership: dict = Depends(get_current_membership),
):
    """Gibt alle Artikel zurück, deren Wartung fällig ist."""
    items = await convex.query("items:getDueMaintenance", {"householdId": membership.get("householdId")})
    if items is None:
        return []
    return [transform_item(item) for item in items]


@router.get("/upcoming-maintenance", response_model=List[Item])
async def get_upcoming_maintenance_items(
    days_ahead: int = 7,
    membership: dict = Depends(get_current_membership),
):
    """Gibt alle Artikel zurück, deren Wartung bald fällig ist."""
    items = await convex.query(
        "items:getUpcomingMaintenance",
        {"daysAhead": days_ahead, "householdId": membership.get("householdId")},
    )
    if items is None:
        return []
    return [transform_item(item) for item in items]


@router.get("/expiring-warranty", response_model=List[Item])
async def get_expiring_warranty(
    days_ahead: int = 30,
    membership: dict = Depends(get_current_membership),
):
    """Gibt Artikel mit ablaufender Garantie zurück (Standard: 30 Tage)."""
    items = await convex.query(
        "items:getExpiringWarranty",
        {"daysAhead": days_ahead, "householdId": membership.get("householdId")},
    )
    if items is None:
        return []
    return [transform_item(item) for item in items]


@router.get("/end-of-life", response_model=List[Item])
async def get_end_of_life_items(
    threshold_percent: int = 90,
    membership: dict = Depends(get_current_membership),
):
    """Gibt Artikel zurück, die ihr Lebensende erreichen (Standard: 90% der Lebensdauer)."""
    items = await convex.query(
        "items:getEndOfLife",
        {"thresholdPercent": threshold_percent, "householdId": membership.get("householdId")},
    )
    if items is None:
        return []
    return [transform_item(item) for item in items]


@router.get("/total-valuation", response_model=TotalValuation)
async def get_total_valuation(
    membership: dict = Depends(get_current_membership),
):
    """Berechnet Gesamtwert aller Artikel mit Abschreibung."""
    result = await convex.query("items:getTotalValuation", {"householdId": membership.get("householdId")})
    if result is None:
        return {
            "total_original_value": 0,
            "total_current_value": 0,
            "total_depreciation": 0,
            "item_count": 0,
        }
    return {
        "total_original_value": result.get("totalOriginalValue", 0),
        "total_current_value": result.get("totalCurrentValue", 0),
        "total_depreciation": result.get("totalDepreciation", 0),
        "item_count": result.get("itemCount", 0),
    }


@router.get("/spending-report", response_model=SpendingReportResponse)
async def get_spending_report(
    year: Optional[int] = None,
    tag: Optional[str] = None,
    start_date: Optional[int] = None,
    end_date: Optional[int] = None,
    membership: dict = Depends(get_current_membership),
):
    """Erstellt einen Ausgaben-Report auf Basis von Kaufdatum und Preis."""
    args = {"householdId": membership.get("householdId")}
    if year is not None:
        args["year"] = year
    if tag is not None and tag.strip():
        args["tag"] = tag.strip()
    if start_date is not None:
        args["startDate"] = start_date
    if end_date is not None:
        args["endDate"] = end_date

    result = await convex.query("items:getSpendingReport", args)
    if result is None:
        return {
            "total_spent": 0,
            "item_count": 0,
            "monthly_totals": [],
            "categories": [],
        }

    return {
        "total_spent": result.get("totalSpent", 0),
        "item_count": result.get("itemCount", 0),
        "monthly_totals": [
            {
                "key": month.get("key"),
                "label": month.get("label"),
                "total": month.get("total", 0),
                "item_count": month.get("itemCount", 0),
            }
            for month in result.get("monthlyTotals", [])
        ],
        "categories": [
            {
                "name": category.get("name"),
                "total": category.get("total", 0),
                "item_count": category.get("itemCount", 0),
            }
            for category in result.get("categories", [])
        ],
    }


@router.get("/shopping-list", response_model=List[ShoppingListItem])
async def get_shopping_list(
    membership: dict = Depends(get_current_membership),
):
    """Generiert Einkaufsliste aus Low-Stock-Artikeln."""
    low_stock = await convex.query("items:getLowStock", {"householdId": membership.get("householdId")})
    if low_stock is None:
        return []
    return [
        {
            "item_id": item["_id"],
            "name": item["name"],
            "current_quantity": item.get("quantity", 0),
            "min_quantity": item.get("minQuantity", 0),
            "unit": item.get("unit"),
            "needed_quantity": max(0, item.get("minQuantity", 0) - item.get("quantity", 0)),
        }
        for item in low_stock
    ]


@router.get("/search")
async def search_with_context(
    query: Optional[str] = None,
    location_id: Optional[str] = None,
    tags: Optional[str] = None,
    used_after: Optional[int] = None,
    used_before: Optional[int] = None,
    min_usage_count: Optional[int] = None,
    include_history: bool = False,
    membership: dict = Depends(get_current_membership),
):
    """
    Kontextbasierte Suche nach Artikeln.

    - query: Suchbegriff für Name, Beschreibung und Tags
    - location_id: Filter nach Standort
    - tags: Komma-getrennte Liste von Tags
    - used_after: Timestamp - nur Artikel, die nach diesem Zeitpunkt verwendet wurden
    - used_before: Timestamp - nur Artikel, die vor diesem Zeitpunkt verwendet wurden
    - min_usage_count: Mindestanzahl Nutzungen
    - include_history: Wenn true, werden die letzten 5 Check-In/Out-Einträge mitgeliefert
    """
    args = {}

    if query:
        args["query"] = query
    if location_id:
        args["locationId"] = location_id
    if tags:
        args["tags"] = [t.strip() for t in tags.split(",") if t.strip()]
    if used_after:
        args["usedAfter"] = used_after
    if used_before:
        args["usedBefore"] = used_before
    if min_usage_count:
        args["minUsageCount"] = min_usage_count
    if include_history:
        args["includeHistory"] = include_history

    args["householdId"] = membership.get("householdId")
    items = await convex.query("items:searchWithContext", args)
    if items is None:
        return []

    result = []
    for item in items:
        transformed = transform_item(item)
        if include_history and "recentHistory" in item:
            transformed["recent_history"] = [
                {
                    "action": h.get("action"),
                    "timestamp": h.get("timestamp"),
                    "note": h.get("note"),
                }
                for h in item.get("recentHistory", [])
            ]
        result.append(transformed)

    return result


# ============================================
# DYNAMIC ROUTES (with {item_id} parameter)
# ============================================

@router.get("/{item_id}", response_model=Item)
async def get_item(
    item_id: str,
    membership: dict = Depends(get_current_membership),
):
    item = await convex.query("items:get", {"id": item_id, "householdId": membership.get("householdId")})
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    return transform_item(item)


@router.put("/{item_id}", response_model=str)
async def update_item(
    item_id: str,
    item: ItemUpdate,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
):
    existing = await convex.query("items:get", {"id": item_id, "householdId": membership.get("householdId")})
    if not existing:
        raise HTTPException(status_code=404, detail="Item not found")

    args = {"id": item_id, "householdId": membership.get("householdId")}

    if item.name is not None:
        args["name"] = item.name
    if item.description is not None:
        args["description"] = item.description
    if item.location_id is not None:
        args["locationId"] = item.location_id
    if item.barcode is not None:
        args["barcode"] = item.barcode
    if item.nfc_tag_id is not None:
        args["nfcTagId"] = item.nfc_tag_id
    if item.tags is not None:
        args["tags"] = item.tags
    if item.price is not None:
        args["price"] = item.price
    if item.purchase_date is not None:
        args["purchaseDate"] = item.purchase_date
    if item.is_consumable is not None:
        args["isConsumable"] = item.is_consumable
    if item.quantity is not None:
        args["quantity"] = item.quantity
    if item.unit is not None:
        args["unit"] = item.unit
    if item.min_quantity is not None:
        args["minQuantity"] = item.min_quantity
    if item.warranty_end_date is not None:
        args["warrantyEndDate"] = item.warranty_end_date
    if item.expected_lifetime_years is not None:
        args["expectedLifetimeYears"] = item.expected_lifetime_years
    if item.depreciation_method is not None:
        args["depreciationMethod"] = item.depreciation_method
    if item.owner_user_id is not None:
        args["ownerUserId"] = item.owner_user_id

    result = await convex.mutation("items:update", args)
    await log_audit(
        membership.get("householdId"),
        membership.get("userId"),
        "item_updated",
        "item",
        item_id,
        message="Artikel aktualisiert",
    )
    return result


@router.delete("/{item_id}")
async def delete_item(
    item_id: str,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
):
    existing = await convex.query("items:get", {"id": item_id, "householdId": membership.get("householdId")})
    if not existing:
        raise HTTPException(status_code=404, detail="Item not found")

    await convex.mutation("items:remove", {"id": item_id, "householdId": membership.get("householdId")})
    await log_audit(
        membership.get("householdId"),
        membership.get("userId"),
        "item_deleted",
        "item",
        item_id,
        message="Artikel gelöscht",
    )
    return {"message": "Item deleted successfully"}


@router.get("/{item_id}/qrcode", response_model=QRCodeResponse)
async def get_item_qrcode(
    item_id: str,
    size: int = 200,
    membership: dict = Depends(get_current_membership),
):
    item = await convex.query("items:get", {"id": item_id, "householdId": membership.get("householdId")})
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    qr_code = item.get("qrCode")
    image_base64 = generate_qr_code(qr_code, size)

    return {"qr_code": qr_code, "image_base64": image_base64}


@router.get("/{item_id}/barcode")
async def get_item_barcode(
    item_id: str,
    barcode_type: str = "code128",
    membership: dict = Depends(get_current_membership),
):
    item = await convex.query("items:get", {"id": item_id, "householdId": membership.get("householdId")})
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    barcode_value = item.get("barcode")
    if not barcode_value:
        raise HTTPException(status_code=400, detail="Item has no barcode")

    if barcode_type not in get_supported_barcode_types():
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported barcode type. Supported: {get_supported_barcode_types()}",
        )

    image_base64 = generate_barcode(barcode_value, barcode_type)

    return {"barcode": barcode_value, "barcode_type": barcode_type, "image_base64": image_base64}


@router.post("/{item_id}/images", response_model=ImageUploadResponse)
async def upload_image(
    item_id: str,
    file: UploadFile = File(...),
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
):
    item = await convex.query("items:get", {"id": item_id, "householdId": membership.get("householdId")})
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    upload_url = await convex.mutation("items:generateUploadUrl", {})

    import httpx

    async with httpx.AsyncClient() as client:
        content = await file.read()
        response = await client.post(
            upload_url,
            content=content,
            headers={"Content-Type": file.content_type or "image/jpeg"},
        )
        response.raise_for_status()
        result = response.json()

    storage_id = result.get("storageId")

    await convex.mutation("items:addImage", {"id": item_id, "storageId": storage_id, "householdId": membership.get("householdId")})

    image_url = await convex.query("items:getImageUrl", {"storageId": storage_id})

    return {"storage_id": storage_id, "url": image_url}


@router.delete("/{item_id}/images/{storage_id}")
async def remove_image(
    item_id: str,
    storage_id: str,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
):
    item = await convex.query("items:get", {"id": item_id, "householdId": membership.get("householdId")})
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    await convex.mutation("items:removeImage", {"id": item_id, "storageId": storage_id, "householdId": membership.get("householdId")})
    return {"message": "Image removed successfully"}


@router.post("/{item_id}/increment-usage")
async def increment_usage(
    item_id: str,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
):
    item = await convex.query("items:get", {"id": item_id, "householdId": membership.get("householdId")})
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    await convex.mutation("items:incrementUsage", {"id": item_id, "householdId": membership.get("householdId")})
    return {"message": "Usage incremented"}


@router.post("/{item_id}/duplicate", response_model=ItemCreateResponse)
async def duplicate_item(
    item_id: str,
    name: Optional[str] = None,
    location_id: Optional[str] = None,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
    user: dict = Depends(get_current_user),
):
    """Dupliziert einen Artikel als Vorlage für einen neuen Artikel."""
    existing = await convex.query("items:get", {"id": item_id, "householdId": membership.get("householdId")})
    if not existing:
        raise HTTPException(status_code=404, detail="Item not found")

    args = {
        "sourceId": item_id,
        "householdId": membership.get("householdId"),
        "ownerUserId": user.get("_id"),
    }
    if name:
        args["name"] = name
    if location_id:
        args["locationId"] = location_id

    result = await convex.mutation("items:duplicate", args)
    return {"id": result["id"], "qr_code": result["qrCode"]}


@router.post("/{item_id}/adjust-quantity")
async def adjust_quantity(
    item_id: str,
    amount: float,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
):
    """Passt die Menge eines Verbrauchsartikels an."""
    existing = await convex.query("items:get", {"id": item_id, "householdId": membership.get("householdId")})
    if not existing:
        raise HTTPException(status_code=404, detail="Item not found")

    if not existing.get("isConsumable"):
        raise HTTPException(status_code=400, detail="Item is not a consumable")

    new_quantity = await convex.mutation(
        "items:adjustQuantity",
        {"id": item_id, "amount": amount, "householdId": membership.get("householdId")},
    )
    return {"new_quantity": new_quantity}


@router.post("/{item_id}/set-maintenance")
async def set_maintenance(
    item_id: str,
    maintenance_interval_days: Optional[int] = None,
    maintenance_notes: Optional[str] = None,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
):
    """Setzt das Wartungsintervall für einen Artikel."""
    existing = await convex.query("items:get", {"id": item_id, "householdId": membership.get("householdId")})
    if not existing:
        raise HTTPException(status_code=404, detail="Item not found")

    args = {"id": item_id, "householdId": membership.get("householdId")}
    if maintenance_interval_days is not None:
        args["maintenanceIntervalDays"] = maintenance_interval_days
    if maintenance_notes is not None:
        args["maintenanceNotes"] = maintenance_notes

    result = await convex.mutation("items:setMaintenance", args)
    return {"message": "Maintenance settings updated", "id": result}


@router.post("/{item_id}/record-maintenance")
async def record_maintenance(
    item_id: str,
    notes: Optional[str] = None,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
):
    """Erfasst eine durchgeführte Wartung für einen Artikel."""
    existing = await convex.query("items:get", {"id": item_id, "householdId": membership.get("householdId")})
    if not existing:
        raise HTTPException(status_code=404, detail="Item not found")

    args = {"id": item_id, "householdId": membership.get("householdId")}
    if notes is not None:
        args["notes"] = notes

    result = await convex.mutation("items:recordMaintenance", args)
    return {
        "message": "Maintenance recorded",
        "last_maintenance_at": result.get("lastMaintenanceAt"),
        "next_maintenance_at": result.get("nextMaintenanceAt"),
    }


@router.get("/{item_id}/valuation", response_model=Optional[ItemValuation])
async def get_item_valuation(
    item_id: str,
    membership: dict = Depends(get_current_membership),
):
    """Berechnet aktuellen Wert nach Abschreibung."""
    result = await convex.query(
        "items:calculateCurrentValue",
        {"itemId": item_id, "householdId": membership.get("householdId")},
    )
    return result


@router.get("/{item_id}/related", response_model=List[Item])
async def get_related_items(
    item_id: str,
    membership: dict = Depends(get_current_membership),
):
    """Gibt verknüpfte Artikel zurück."""
    item = await convex.query("items:get", {"id": item_id, "householdId": membership.get("householdId")})
    if not item or not item.get("relatedItemIds"):
        return []

    related = []
    for rid in item["relatedItemIds"]:
        r = await convex.query("items:get", {"id": rid, "householdId": membership.get("householdId")})
        if r:
            related.append(transform_item(r))
    return related


@router.post("/{item_id}/related/{related_id}")
async def add_related_item(
    item_id: str,
    related_id: str,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
):
    """Verknüpft einen Artikel."""
    await convex.mutation(
        "items:addRelatedItem",
        {"itemId": item_id, "relatedItemId": related_id, "householdId": membership.get("householdId")},
    )
    return {"status": "ok"}


@router.delete("/{item_id}/related/{related_id}")
async def remove_related_item(
    item_id: str,
    related_id: str,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
):
    """Entfernt Verknüpfung."""
    await convex.mutation(
        "items:removeRelatedItem",
        {"itemId": item_id, "relatedItemId": related_id, "householdId": membership.get("householdId")},
    )
    return {"status": "ok"}
