import secrets
from fastapi import APIRouter, HTTPException, Depends

from ..models.schemas import AuthRegisterRequest, AuthLoginRequest, AuthResponse
from ..services.convex_client import convex
from ..services.auth import hash_password, verify_password, create_access_token
from ..deps import get_current_user, get_current_membership

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _format_user(user: dict) -> dict:
    return {
        "_id": user.get("_id"),
        "email": user.get("email"),
        "name": user.get("name"),
        "created_at": user.get("createdAt"),
        "last_login_at": user.get("lastLoginAt"),
    }


def _format_household(household: dict) -> dict:
    return {
        "_id": household.get("_id"),
        "name": household.get("name"),
        "invite_code": household.get("inviteCode"),
        "created_at": household.get("createdAt"),
        "created_by": household.get("createdBy"),
    }


def _format_membership(membership: dict) -> dict:
    return {
        "_id": membership.get("_id"),
        "user_id": membership.get("userId"),
        "household_id": membership.get("householdId"),
        "role": membership.get("role"),
        "is_primary": membership.get("isPrimary"),
        "created_at": membership.get("createdAt"),
    }


@router.post("/register", response_model=AuthResponse)
async def register(payload: AuthRegisterRequest):
    email = payload.email.strip().lower()
    if not email or not payload.password:
        raise HTTPException(status_code=400, detail="Email und Passwort erforderlich")

    # Check if email already exists
    existing_user = await convex.query("users:getByEmail", {"email": email})
    if existing_user:
        raise HTTPException(status_code=400, detail="Diese Email ist bereits registriert")

    password_hash = hash_password(payload.password)
    try:
        user_id = await convex.mutation(
            "users:create",
            {
                "email": email,
                "name": payload.name.strip() or "User",
                "passwordHash": password_hash,
            },
        )
    except Exception:
        raise HTTPException(status_code=400, detail="Diese Email ist bereits registriert")

    if not user_id:
        raise HTTPException(status_code=500, detail="Fehler beim Erstellen des Benutzers")

    invite_code = secrets.token_urlsafe(6)
    household_name = payload.household_name or "Mein Haushalt"
    household_id = await convex.mutation(
        "households:create",
        {
            "name": household_name,
            "inviteCode": invite_code,
            "createdBy": user_id,
        },
    )

    if not household_id:
        raise HTTPException(status_code=500, detail="Fehler beim Erstellen des Haushalts")

    membership_id = await convex.mutation(
        "memberships:create",
        {
            "userId": user_id,
            "householdId": household_id,
            "role": "owner",
            "isPrimary": True,
        },
    )

    if not membership_id:
        raise HTTPException(status_code=500, detail="Fehler beim Erstellen der Mitgliedschaft")

    # Backfill existing data to this household if needed
    try:
        await convex.mutation(
            "admin:assignHouseholdToExistingData",
            {
                "householdId": household_id,
                "ownerUserId": user_id,
            },
        )
    except Exception:
        pass  # Ignore backfill errors

    user = await convex.query("users:get", {"id": user_id})
    household = await convex.query("households:get", {"id": household_id})
    membership = await convex.query("memberships:get", {"id": membership_id})

    token = create_access_token(user_id)

    return {
        "access_token": token,
        "token_type": "bearer",
        "user": _format_user(user),
        "household": _format_household(household),
        "membership": _format_membership(membership),
    }


@router.post("/login", response_model=AuthResponse)
async def login(payload: AuthLoginRequest):
    email = payload.email.strip().lower()
    user = await convex.query("users:getByEmail", {"email": email})
    if not user:
        raise HTTPException(status_code=401, detail="Ungültige Anmeldedaten")

    if not verify_password(payload.password, user.get("passwordHash", "")):
        raise HTTPException(status_code=401, detail="Ungültige Anmeldedaten")

    await convex.mutation("users:updateLastLogin", {"id": user.get("_id")})
    membership = await convex.query(
        "memberships:getPrimaryForUser", {"userId": user.get("_id")}
    )
    if not membership:
        raise HTTPException(status_code=403, detail="Kein Haushalt gefunden")

    household = await convex.query("households:get", {"id": membership.get("householdId")})
    if not household:
        raise HTTPException(status_code=403, detail="Haushalt nicht gefunden")

    await convex.mutation(
        "admin:assignHouseholdToExistingData",
        {"householdId": membership.get("householdId"), "ownerUserId": user.get("_id")},
    )

    token = create_access_token(user.get("_id"))

    return {
        "access_token": token,
        "token_type": "bearer",
        "user": _format_user(user),
        "household": _format_household(household),
        "membership": _format_membership(membership),
    }


@router.get("/me", response_model=AuthResponse)
async def me(
    user: dict = Depends(get_current_user),
    membership: dict = Depends(get_current_membership),
):
    household = await convex.query("households:get", {"id": membership.get("householdId")})
    if not household:
        raise HTTPException(status_code=403, detail="Haushalt nicht gefunden")

    token = create_access_token(user.get("_id"))

    return {
        "access_token": token,
        "token_type": "bearer",
        "user": _format_user(user),
        "household": _format_household(household),
        "membership": _format_membership(membership),
    }
