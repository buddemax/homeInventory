from fastapi import APIRouter, HTTPException, Depends
from typing import List, Optional

from ..models.schemas import CheckInOutCreate, CheckInOut, ItemStatus
from ..services.convex_client import convex
from ..deps import get_current_membership, get_current_user, require_role
from ..services.audit import log_audit

router = APIRouter(prefix="/api/checkinout", tags=["check-in/out"])


def transform_checkinout(record: dict) -> dict:
    if not record:
        return None
    return {
        "_id": record.get("_id"),
        "item_id": record.get("itemId"),
        "action": record.get("action"),
        "timestamp": record.get("timestamp"),
        "note": record.get("note"),
    }


@router.post("")
async def check_in_out(
    data: CheckInOutCreate,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
    user: dict = Depends(get_current_user),
):
    if data.action == "check_out":
        try:
            args = {"itemId": data.item_id, "householdId": membership.get("householdId")}
            if data.note:
                args["note"] = data.note

            result = await convex.mutation("checkInOut:checkOut", args)
            await log_audit(
                membership.get("householdId"),
                user.get("_id"),
                "item_checked_out",
                "checkInOut",
                result,
                message="Artikel ausgecheckt",
            )
            return {"message": "Item checked out", "id": result}
        except Exception as e:
            raise HTTPException(status_code=400, detail=str(e))

    elif data.action == "check_in":
        try:
            args = {"itemId": data.item_id, "householdId": membership.get("householdId")}
            if data.note:
                args["note"] = data.note

            result = await convex.mutation("checkInOut:checkIn", args)
            await log_audit(
                membership.get("householdId"),
                user.get("_id"),
                "item_checked_in",
                "checkInOut",
                result,
                message="Artikel eingecheckt",
            )
            return {"message": "Item checked in", "id": result}
        except Exception as e:
            raise HTTPException(status_code=400, detail=str(e))

    raise HTTPException(status_code=400, detail="Invalid action")


@router.get("/item/{item_id}/status", response_model=ItemStatus)
async def get_item_status(
    item_id: str,
    membership: dict = Depends(get_current_membership),
):
    result = await convex.query(
        "checkInOut:getItemStatus",
        {"itemId": item_id, "householdId": membership.get("householdId")},
    )
    return {
        "status": result.get("status"),
        "last_action": transform_checkinout(result.get("lastAction")),
    }


@router.get("/item/{item_id}/history", response_model=List[CheckInOut])
async def get_item_history(
    item_id: str,
    start_date: Optional[int] = None,
    end_date: Optional[int] = None,
    membership: dict = Depends(get_current_membership),
):
    args = {"itemId": item_id, "householdId": membership.get("householdId")}

    if start_date:
        args["startDate"] = start_date
    if end_date:
        args["endDate"] = end_date

    records = await convex.query("checkInOut:getHistory", args)
    return [transform_checkinout(record) for record in records]


@router.get("/recent")
async def get_recent_activity(
    limit: int = 20,
    membership: dict = Depends(get_current_membership),
):
    records = await convex.query(
        "checkInOut:getRecentActivity",
        {"limit": limit, "householdId": membership.get("householdId")},
    )
    if records is None:
        return []
    return [
        {
            **transform_checkinout(record),
            "item_name": record.get("itemName"),
        }
        for record in records
    ]


@router.get("", response_model=List[CheckInOut])
async def list_check_in_outs(
    item_id: Optional[str] = None,
    limit: Optional[int] = None,
    membership: dict = Depends(get_current_membership),
):
    args = {}

    if item_id:
        args["itemId"] = item_id
    if limit:
        args["limit"] = limit

    args["householdId"] = membership.get("householdId")
    records = await convex.query("checkInOut:list", args)
    if records is None:
        return []
    return [transform_checkinout(record) for record in records]
