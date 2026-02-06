from fastapi import APIRouter, Depends
from typing import Optional

from ..services.convex_client import convex
from ..deps import get_current_user, get_current_membership

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


def transform_notification(n: dict) -> dict:
    return {
        "_id": n.get("_id"),
        "type": n.get("type"),
        "title": n.get("title"),
        "message": n.get("message"),
        "entity_type": n.get("entityType"),
        "entity_id": n.get("entityId"),
        "is_read": n.get("isRead"),
        "created_at": n.get("createdAt"),
    }


@router.get("")
async def list_notifications(
    limit: int = 50,
    unread_only: bool = False,
    user: dict = Depends(get_current_user),
    membership: dict = Depends(get_current_membership),
):
    notifications = await convex.query(
        "notifications:listByUser",
        {
            "userId": user.get("_id"),
            "limit": limit,
            "unreadOnly": unread_only,
        },
    )
    return [transform_notification(n) for n in (notifications or [])]


@router.post("/{notification_id}/read")
async def mark_notification_read(
    notification_id: str,
    user: dict = Depends(get_current_user),
    membership: dict = Depends(get_current_membership),
):
    notification = await convex.query("notifications:get", {"id": notification_id})
    if not notification or notification.get("userId") != user.get("_id"):
        return {"status": "not_found"}
    await convex.mutation("notifications:markRead", {"id": notification_id})
    return {"status": "ok"}


@router.post("/mark-all-read")
async def mark_all_read(
    user: dict = Depends(get_current_user),
    membership: dict = Depends(get_current_membership),
):
    count = await convex.mutation("notifications:markAllRead", {"userId": user.get("_id")})
    return {"status": "ok", "count": count}
