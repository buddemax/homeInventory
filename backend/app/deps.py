from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt

from .services.auth import decode_access_token
from .services.convex_client import convex

security = HTTPBearer(auto_error=False)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> dict:
    if not credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )

    token = credentials.credentials
    try:
        payload = decode_access_token(token)
    except jwt.PyJWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )

    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload",
        )

    user = await convex.query("users:get", {"id": user_id})
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )

    return user


async def get_current_membership(
    user: dict = Depends(get_current_user),
) -> dict:
    membership = await convex.query(
        "memberships:getPrimaryForUser", {"userId": user.get("_id")}
    )
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No household membership found",
        )
    return membership


async def get_current_household(
    membership: dict = Depends(get_current_membership),
) -> dict:
    household = await convex.query(
        "households:get", {"id": membership.get("householdId")}
    )
    if not household:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Household not found",
        )
    return household


def require_role(allowed_roles: list[str]):
    async def checker(membership: dict = Depends(get_current_membership)) -> dict:
        if membership.get("role") not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions",
            )
        return membership

    return checker
