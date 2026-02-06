from typing import Optional

from .convex_client import convex


async def log_audit(
    household_id: str,
    user_id: str,
    action: str,
    entity_type: str,
    entity_id: Optional[str] = None,
    message: Optional[str] = None,
    metadata: Optional[dict] = None,
) -> None:
    await convex.mutation(
        "auditLogs:create",
        {
            "householdId": household_id,
            "userId": user_id,
            "action": action,
            "entityType": entity_type,
            "entityId": entity_id,
            "message": message,
            "metadata": metadata,
        },
    )
