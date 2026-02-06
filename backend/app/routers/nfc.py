from fastapi import APIRouter, HTTPException, Depends
from typing import Optional

from ..models.schemas import NFCAssign, Item
from ..services.convex_client import convex
from ..deps import get_current_membership, require_role

router = APIRouter(prefix="/api/nfc", tags=["nfc"])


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
        "usage_count": item.get("usageCount", 0),
        "last_used_at": item.get("lastUsedAt"),
        "created_at": item.get("createdAt"),
        "updated_at": item.get("updatedAt"),
    }


@router.post("/assign")
async def assign_nfc_tag(
    data: NFCAssign,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
):
    item = await convex.query("items:get", {"id": data.item_id, "householdId": membership.get("householdId")})
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    existing = await convex.query(
        "items:getByNfcTag",
        {"nfcTagId": data.nfc_tag_id, "householdId": membership.get("householdId")},
    )
    if existing and existing.get("_id") != data.item_id:
        raise HTTPException(
            status_code=400,
            detail=f"NFC tag already assigned to item: {existing.get('name')}",
        )

    await convex.mutation(
        "items:update",
        {
            "id": data.item_id,
            "nfcTagId": data.nfc_tag_id,
            "householdId": membership.get("householdId"),
        }
    )
    return {"message": "NFC tag assigned successfully"}


@router.get("/{tag_id}")
async def get_item_by_nfc(
    tag_id: str,
    membership: dict = Depends(get_current_membership),
):
    item = await convex.query(
        "items:getByNfcTag",
        {"nfcTagId": tag_id, "householdId": membership.get("householdId")},
    )
    if not item:
        return {"found": False, "item": None}

    return {"found": True, "item": transform_item(item)}


@router.delete("/{tag_id}")
async def remove_nfc_tag(
    tag_id: str,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
):
    item = await convex.query(
        "items:getByNfcTag",
        {"nfcTagId": tag_id, "householdId": membership.get("householdId")},
    )
    if not item:
        raise HTTPException(status_code=404, detail="NFC tag not found")

    await convex.mutation(
        "items:update",
        {
            "id": item.get("_id"),
            "nfcTagId": None,
            "householdId": membership.get("householdId"),
        },
    )
    return {"message": "NFC tag removed successfully"}


@router.post("/{tag_id}/toggle-checkout")
async def toggle_checkout_by_nfc(
    tag_id: str,
    note: Optional[str] = None,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
):
    item = await convex.query(
        "items:getByNfcTag",
        {"nfcTagId": tag_id, "householdId": membership.get("householdId")},
    )
    if not item:
        raise HTTPException(status_code=404, detail="NFC tag not found")

    item_id = item.get("_id")
    status = await convex.query(
        "checkInOut:getItemStatus",
        {"itemId": item_id, "householdId": membership.get("householdId")},
    )

    args = {"itemId": item_id, "householdId": membership.get("householdId")}
    if note:
        args["note"] = note

    if status.get("status") == "checked_out":
        result = await convex.mutation("checkInOut:checkIn", args)
        return {
            "action": "check_in",
            "message": f"{item.get('name')} checked in",
            "id": result,
        }
    else:
        result = await convex.mutation("checkInOut:checkOut", args)
        return {
            "action": "check_out",
            "message": f"{item.get('name')} checked out",
            "id": result,
        }
