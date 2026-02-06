from fastapi import APIRouter, HTTPException, Depends
from typing import Optional, List
from pydantic import BaseModel

from ..services.convex_client import convex
from ..services.audit import log_audit
from ..deps import get_current_membership, get_current_user, require_role

router = APIRouter(prefix="/api/inventory", tags=["inventory"])


class InventorySession(BaseModel):
    id: str
    location_id: str
    started_at: int
    completed_at: Optional[int] = None
    status: str
    scanned_item_ids: List[str]
    missing_item_ids: Optional[List[str]] = None
    notes: Optional[str] = None


class SessionCreateRequest(BaseModel):
    location_id: str
    notes: Optional[str] = None


class ScanItemRequest(BaseModel):
    qr_code: str


class CompleteSessionRequest(BaseModel):
    notes: Optional[str] = None


def transform_session(session: dict) -> dict:
    if not session:
        return None
    return {
        "id": session.get("_id"),
        "location_id": session.get("locationId"),
        "started_at": session.get("startedAt"),
        "completed_at": session.get("completedAt"),
        "status": session.get("status"),
        "scanned_item_ids": session.get("scannedItemIds", []),
        "missing_item_ids": session.get("missingItemIds"),
        "notes": session.get("notes"),
    }


def transform_item(item: dict) -> dict:
    if not item:
        return None
    return {
        "_id": item.get("_id"),
        "name": item.get("name"),
        "description": item.get("description"),
        "location_id": item.get("locationId"),
        "qr_code": item.get("qrCode"),
    }


@router.post("/sessions")
async def create_session(
    request: SessionCreateRequest,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
    user: dict = Depends(get_current_user),
):
    """Startet eine neue Inventur-Session für einen Standort."""
    try:
        session_id = await convex.mutation(
            "inventorySessions:create",
            {
                "locationId": request.location_id,
                "notes": request.notes,
                "householdId": membership.get("householdId"),
            }
        )
        await log_audit(
            membership.get("householdId"),
            user.get("_id"),
            "inventory_started",
            "inventorySession",
            session_id,
            message="Inventur gestartet",
        )
        return {"id": session_id, "message": "Inventur-Session gestartet"}
    except Exception as e:
        error_msg = str(e)
        if "bereits eine aktive" in error_msg:
            raise HTTPException(status_code=409, detail=error_msg)
        raise HTTPException(status_code=500, detail=error_msg)


@router.get("/sessions/active")
async def get_active_session(
    location_id: Optional[str] = None,
    membership: dict = Depends(get_current_membership),
):
    """Gibt die aktive Inventur-Session zurück (optional für einen Standort)."""
    args = {}
    if location_id:
        args["locationId"] = location_id
    args["householdId"] = membership.get("householdId")

    session = await convex.query("inventorySessions:getActive", args)
    if not session:
        return None
    return transform_session(session)


@router.get("/sessions/{session_id}")
async def get_session(
    session_id: str,
    membership: dict = Depends(get_current_membership),
):
    """Gibt Details einer Inventur-Session zurück."""
    session = await convex.query(
        "inventorySessions:get",
        {"id": session_id, "householdId": membership.get("householdId")},
    )
    if not session:
        raise HTTPException(status_code=404, detail="Session nicht gefunden")
    return transform_session(session)


@router.get("/sessions/{session_id}/details")
async def get_session_with_details(
    session_id: str,
    membership: dict = Depends(get_current_membership),
):
    """Gibt erweiterte Details einer Inventur-Session inkl. Artikelinformationen zurück."""
    result = await convex.query(
        "inventorySessions:getWithDetails",
        {"sessionId": session_id, "householdId": membership.get("householdId")},
    )
    if not result:
        raise HTTPException(status_code=404, detail="Session nicht gefunden")

    return {
        "id": result.get("_id"),
        "location_id": result.get("locationId"),
        "location": result.get("location"),
        "started_at": result.get("startedAt"),
        "completed_at": result.get("completedAt"),
        "status": result.get("status"),
        "scanned_items": [transform_item(i) for i in result.get("scannedItems", [])],
        "missing_items": [transform_item(i) for i in result.get("missingItems", [])],
        "total_items_at_location": result.get("totalItemsAtLocation", 0),
        "notes": result.get("notes"),
    }


@router.post("/sessions/{session_id}/scan")
async def scan_item(
    session_id: str,
    request: ScanItemRequest,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
):
    """Scannt einen Artikel und fügt ihn zur Session hinzu."""
    # First, find the item by QR code
    item = await convex.query(
        "items:getByQrCode",
        {"qrCode": request.qr_code, "householdId": membership.get("householdId")},
    )
    if not item:
        raise HTTPException(status_code=404, detail="Artikel nicht gefunden")

    # Get session to check location
    session = await convex.query(
        "inventorySessions:get",
        {"id": session_id, "householdId": membership.get("householdId")},
    )
    if not session:
        raise HTTPException(status_code=404, detail="Session nicht gefunden")

    # Check if item belongs to this location
    item_location_id = item.get("locationId")
    session_location_id = session.get("locationId")

    wrong_location = item_location_id != session_location_id if item_location_id else False

    # Add item to session
    try:
        result = await convex.mutation(
            "inventorySessions:addScannedItem",
            {
                "sessionId": session_id,
                "itemId": item["_id"],
                "householdId": membership.get("householdId"),
            }
        )

        return {
            "item": transform_item(item),
            "already_scanned": result.get("alreadyScanned", False),
            "wrong_location": wrong_location,
            "scanned_count": len(result.get("session", {}).get("scannedItemIds", [])),
        }
    except Exception as e:
        error_msg = str(e)
        if "nicht aktiv" in error_msg:
            raise HTTPException(status_code=400, detail="Session ist nicht aktiv")
        raise HTTPException(status_code=500, detail=error_msg)


@router.post("/sessions/{session_id}/complete")
async def complete_session(
    session_id: str,
    request: Optional[CompleteSessionRequest] = None,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
    user: dict = Depends(get_current_user),
):
    """Schließt die Inventur-Session ab und berechnet fehlende Artikel."""
    try:
        notes = request.notes if request else None
        result = await convex.mutation(
            "inventorySessions:complete",
            {
                "sessionId": session_id,
                "notes": notes,
                "householdId": membership.get("householdId"),
            }
        )
        await log_audit(
            membership.get("householdId"),
            user.get("_id"),
            "inventory_completed",
            "inventorySession",
            session_id,
            message="Inventur abgeschlossen",
            metadata={
                "scanned_count": result.get("scannedCount", 0),
                "missing_count": result.get("missingCount", 0),
            },
        )

        return {
            "message": "Inventur abgeschlossen",
            "scanned_count": result.get("scannedCount", 0),
            "missing_count": result.get("missingCount", 0),
            "total_items": result.get("totalItems", 0),
            "missing_item_ids": result.get("missingItemIds", []),
        }
    except Exception as e:
        error_msg = str(e)
        if "nicht aktiv" in error_msg:
            raise HTTPException(status_code=400, detail="Session ist nicht aktiv")
        raise HTTPException(status_code=500, detail=error_msg)


@router.delete("/sessions/{session_id}")
async def cancel_session(
    session_id: str,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
    user: dict = Depends(get_current_user),
):
    """Bricht eine aktive Inventur-Session ab."""
    try:
        await convex.mutation(
            "inventorySessions:cancel",
            {"sessionId": session_id, "householdId": membership.get("householdId")},
        )
        await log_audit(
            membership.get("householdId"),
            user.get("_id"),
            "inventory_cancelled",
            "inventorySession",
            session_id,
            message="Inventur abgebrochen",
        )
        return {"message": "Inventur-Session abgebrochen"}
    except Exception as e:
        error_msg = str(e)
        if "nicht aktiv" in error_msg:
            raise HTTPException(status_code=400, detail="Session ist nicht aktiv")
        if "nicht gefunden" in error_msg:
            raise HTTPException(status_code=404, detail="Session nicht gefunden")
        raise HTTPException(status_code=500, detail=error_msg)


@router.get("/locations/{location_id}/history")
async def get_location_history(
    location_id: str,
    limit: int = 10,
    membership: dict = Depends(get_current_membership),
):
    """Gibt die Inventur-Historie für einen Standort zurück."""
    sessions = await convex.query(
        "inventorySessions:getHistory",
        {"locationId": location_id, "limit": limit, "householdId": membership.get("householdId")}
    )
    return [transform_session(s) for s in (sessions or [])]


@router.get("/locations/{location_id}/last-inventory")
async def get_last_inventory(
    location_id: str,
    membership: dict = Depends(get_current_membership),
):
    """Gibt das Datum der letzten Inventur für einen Standort zurück."""
    result = await convex.query(
        "inventorySessions:getLastInventoryDate",
        {"locationId": location_id, "householdId": membership.get("householdId")}
    )
    return {"last_inventory_at": result}


@router.get("/locations/needing-inventory")
async def get_locations_needing_inventory(
    days_threshold: int = 90,
    membership: dict = Depends(get_current_membership),
):
    """Gibt Standorte zurück, die eine Inventur benötigen."""
    result = await convex.query(
        "inventorySessions:getLocationsNeedingInventory",
        {
            "daysSinceLastInventory": days_threshold,
            "householdId": membership.get("householdId"),
        }
    )

    return [
        {
            "location": {
                "id": item["location"]["_id"],
                "name": item["location"]["name"],
                "type": item["location"]["type"],
            },
            "last_inventory_at": item.get("lastInventoryAt"),
            "item_count": item.get("itemCount", 0),
        }
        for item in (result or [])
    ]
