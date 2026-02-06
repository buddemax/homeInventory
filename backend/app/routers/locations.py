from fastapi import APIRouter, HTTPException, Depends
from typing import List, Optional

from ..models.schemas import (
    LocationCreate,
    LocationUpdate,
    Location,
    LocationTree,
)
from ..services.convex_client import convex
from ..services.audit import log_audit
from ..deps import get_current_membership, require_role

router = APIRouter(prefix="/api/locations", tags=["locations"])


def transform_location(loc: dict) -> dict:
    if not loc:
        return None
    return {
        "_id": loc.get("_id"),
        "name": loc.get("name"),
        "description": loc.get("description"),
        "parent_id": loc.get("parentId"),
        "type": loc.get("type"),
        "created_at": loc.get("createdAt"),
    }


def transform_location_tree(loc: dict) -> dict:
    if not loc:
        return None
    return {
        "_id": loc.get("_id"),
        "name": loc.get("name"),
        "description": loc.get("description"),
        "parent_id": loc.get("parentId"),
        "type": loc.get("type"),
        "created_at": loc.get("createdAt"),
        "children": [transform_location_tree(child) for child in loc.get("children", [])],
    }


@router.post("")
async def create_location(
    location: LocationCreate,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
):
    args = {
        "name": location.name,
        "type": location.type,
        "householdId": membership.get("householdId"),
    }

    if location.description:
        args["description"] = location.description
    if location.parent_id:
        args["parentId"] = location.parent_id

    result = await convex.mutation("locations:create", args)
    if result is None:
        raise HTTPException(status_code=500, detail="Failed to create location")
    await log_audit(
        membership.get("householdId"),
        membership.get("userId"),
        "location_created",
        "location",
        result,
        message=f"Standort erstellt: {location.name}",
    )
    return {"id": result}


@router.get("", response_model=List[Location])
async def list_locations(
    membership: dict = Depends(get_current_membership),
):
    locations = await convex.query("locations:list", {"householdId": membership.get("householdId")})
    if locations is None:
        return []
    return [transform_location(loc) for loc in locations]


@router.get("/tree", response_model=List[LocationTree])
async def get_location_tree(
    membership: dict = Depends(get_current_membership),
):
    tree = await convex.query("locations:getTree", {"householdId": membership.get("householdId")})
    if tree is None:
        return []
    return [transform_location_tree(loc) for loc in tree]


@router.get("/{location_id}", response_model=Location)
async def get_location(
    location_id: str,
    membership: dict = Depends(get_current_membership),
):
    location = await convex.query("locations:get", {"id": location_id, "householdId": membership.get("householdId")})
    if not location:
        raise HTTPException(status_code=404, detail="Location not found")
    return transform_location(location)


@router.get("/{location_id}/children", response_model=List[Location])
async def get_children(
    location_id: str,
    membership: dict = Depends(get_current_membership),
):
    children = await convex.query(
        "locations:getChildren",
        {"parentId": location_id, "householdId": membership.get("householdId")},
    )
    return [transform_location(child) for child in children]


@router.get("/{location_id}/path")
async def get_location_path(
    location_id: str,
    membership: dict = Depends(get_current_membership),
):
    path = await convex.query("locations:getPath", {"id": location_id, "householdId": membership.get("householdId")})
    return path


@router.put("/{location_id}", response_model=str)
async def update_location(
    location_id: str,
    location: LocationUpdate,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
):
    existing = await convex.query("locations:get", {"id": location_id, "householdId": membership.get("householdId")})
    if not existing:
        raise HTTPException(status_code=404, detail="Location not found")

    args = {"id": location_id, "householdId": membership.get("householdId")}

    if location.name is not None:
        args["name"] = location.name
    if location.description is not None:
        args["description"] = location.description
    if location.parent_id is not None:
        args["parentId"] = location.parent_id
    if location.type is not None:
        args["type"] = location.type

    result = await convex.mutation("locations:update", args)
    await log_audit(
        membership.get("householdId"),
        membership.get("userId"),
        "location_updated",
        "location",
        location_id,
        message="Standort aktualisiert",
    )
    return result


@router.delete("/{location_id}")
async def delete_location(
    location_id: str,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
):
    existing = await convex.query("locations:get", {"id": location_id, "householdId": membership.get("householdId")})
    if not existing:
        raise HTTPException(status_code=404, detail="Location not found")

    try:
        await convex.mutation("locations:remove", {"id": location_id, "householdId": membership.get("householdId")})
        await log_audit(
            membership.get("householdId"),
            membership.get("userId"),
            "location_deleted",
            "location",
            location_id,
            message="Standort gelöscht",
        )
        return {"message": "Location deleted successfully"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/roots", response_model=List[Location])
async def get_root_locations(
    membership: dict = Depends(get_current_membership),
):
    roots = await convex.query("locations:getChildren", {"householdId": membership.get("householdId")})
    return [transform_location(loc) for loc in roots]
