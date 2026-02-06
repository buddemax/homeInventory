from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import Literal

from ..services.convex_client import convex
from ..deps import get_current_user, get_current_membership, require_role
from ..services.audit import log_audit

router = APIRouter(prefix="/api/households", tags=["households"])


class JoinHouseholdRequest(BaseModel):
    invite_code: str


class UpdateRoleRequest(BaseModel):
    role: Literal["owner", "admin", "editor", "viewer"]


class UpdateHouseholdRequest(BaseModel):
    name: str


def _format_membership(membership: dict) -> dict:
    return {
        "_id": membership.get("_id"),
        "user_id": membership.get("userId"),
        "household_id": membership.get("householdId"),
        "role": membership.get("role"),
        "is_primary": membership.get("isPrimary"),
        "created_at": membership.get("createdAt"),
    }


def _format_household(household: dict) -> dict:
    return {
        "_id": household.get("_id"),
        "name": household.get("name"),
        "invite_code": household.get("inviteCode"),
        "created_at": household.get("createdAt"),
        "created_by": household.get("createdBy"),
    }


@router.get("/current")
async def get_current_household(
    membership: dict = Depends(get_current_membership),
):
    household = await convex.query("households:get", {"id": membership.get("householdId")})
    if not household:
        raise HTTPException(status_code=404, detail="Haushalt nicht gefunden")
    return {
        "household": _format_household(household),
        "membership": _format_membership(membership),
    }


@router.get("/members")
async def list_members(
    membership: dict = Depends(get_current_membership),
):
    members = await convex.query(
        "memberships:listByHousehold", {"householdId": membership.get("householdId")}
    )
    result = []
    for m in members or []:
        user = await convex.query("users:get", {"id": m.get("userId")})
        if not user:
            continue
        result.append({
            "membership": _format_membership(m),
            "user": {
                "_id": user.get("_id"),
                "email": user.get("email"),
                "name": user.get("name"),
                "createdAt": user.get("createdAt"),
            },
        })
    return result


@router.post("/join")
async def join_household(
    payload: JoinHouseholdRequest,
    user: dict = Depends(get_current_user),
):
    invite_code = payload.invite_code.strip()
    if not invite_code:
        raise HTTPException(status_code=400, detail="Einladungscode fehlt")

    household = await convex.query("households:getByInviteCode", {"inviteCode": invite_code})
    if not household:
        raise HTTPException(status_code=404, detail="Haushalt nicht gefunden")

    existing = await convex.query(
        "memberships:getByUserHousehold",
        {"userId": user.get("_id"), "householdId": household.get("_id")},
    )
    if existing:
        await convex.mutation("memberships:setPrimary", {"id": existing.get("_id")})
        return {"membership": _format_membership(existing), "household": _format_household(household)}

    membership_id = await convex.mutation(
        "memberships:create",
        {
            "userId": user.get("_id"),
            "householdId": household.get("_id"),
            "role": "viewer",
            "isPrimary": True,
        },
    )

    membership = await convex.query("memberships:get", {"id": membership_id})
    await log_audit(
        household.get("_id"),
        user.get("_id"),
        "member_joined",
        "membership",
        membership_id,
        message=f"{user.get('name')} ist beigetreten",
    )

    return {"membership": _format_membership(membership), "household": _format_household(household)}


@router.patch("/members/{member_id}")
async def update_member_role(
    member_id: str,
    payload: UpdateRoleRequest,
    membership: dict = Depends(require_role(["owner", "admin"])),
    user: dict = Depends(get_current_user),
):
    target = await convex.query("memberships:get", {"id": member_id})
    if not target or target.get("householdId") != membership.get("householdId"):
        raise HTTPException(status_code=404, detail="Mitglied nicht gefunden")

    if target.get("role") == "owner" and payload.role != "owner":
        members = await convex.query(
            "memberships:listByHousehold", {"householdId": membership.get("householdId")}
        )
        owner_count = len([m for m in (members or []) if m.get("role") == "owner"])
        if owner_count <= 1:
            raise HTTPException(status_code=400, detail="Mindestens ein Owner erforderlich")

    await convex.mutation("memberships:updateRole", {"id": member_id, "role": payload.role})
    await log_audit(
        membership.get("householdId"),
        user.get("_id"),
        "member_role_updated",
        "membership",
        member_id,
        metadata={"role": payload.role},
    )

    return {"status": "ok"}


@router.delete("/members/{member_id}")
async def remove_member(
    member_id: str,
    membership: dict = Depends(require_role(["owner", "admin"])),
    user: dict = Depends(get_current_user),
):
    target = await convex.query("memberships:get", {"id": member_id})
    if not target or target.get("householdId") != membership.get("householdId"):
        raise HTTPException(status_code=404, detail="Mitglied nicht gefunden")

    if target.get("role") == "owner":
        members = await convex.query(
            "memberships:listByHousehold", {"householdId": membership.get("householdId")}
        )
        owner_count = len([m for m in (members or []) if m.get("role") == "owner"])
        if owner_count <= 1:
            raise HTTPException(status_code=400, detail="Mindestens ein Owner erforderlich")

    await convex.mutation("memberships:remove", {"id": member_id})
    await log_audit(
        membership.get("householdId"),
        user.get("_id"),
        "member_removed",
        "membership",
        member_id,
    )
    return {"status": "ok"}


@router.put("")
async def update_household(
    payload: UpdateHouseholdRequest,
    membership: dict = Depends(require_role(["owner", "admin"])),
    user: dict = Depends(get_current_user),
):
    if not payload.name.strip():
        raise HTTPException(status_code=400, detail="Name fehlt")

    await convex.mutation(
        "households:update",
        {"id": membership.get("householdId"), "name": payload.name.strip()},
    )
    await log_audit(
        membership.get("householdId"),
        user.get("_id"),
        "household_updated",
        "household",
        membership.get("householdId"),
        metadata={"name": payload.name.strip()},
    )
    return {"status": "ok"}
