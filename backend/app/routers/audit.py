from fastapi import APIRouter, Depends

from ..services.convex_client import convex
from ..deps import get_current_membership

router = APIRouter(prefix="/api/audit", tags=["audit"])


def transform_log(log: dict, user: dict | None) -> dict:
    return {
        "_id": log.get("_id"),
        "user_id": log.get("userId"),
        "user": {
            "_id": user.get("_id"),
            "name": user.get("name"),
            "email": user.get("email"),
        } if user else None,
        "entity_type": log.get("entityType"),
        "entity_id": log.get("entityId"),
        "action": log.get("action"),
        "message": log.get("message"),
        "metadata": log.get("metadata"),
        "created_at": log.get("createdAt"),
    }


@router.get("")
async def list_audit_logs(
    limit: int = 50,
    membership: dict = Depends(get_current_membership),
):
    logs = await convex.query(
        "auditLogs:listByHousehold",
        {"householdId": membership.get("householdId"), "limit": limit},
    )
    result = []
    for log in logs or []:
        user = await convex.query("users:get", {"id": log.get("userId")})
        result.append(transform_log(log, user))
    return result
