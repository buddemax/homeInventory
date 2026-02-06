import os
from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware

from .routers import items, locations, loans, checkinout, voice, nfc, export, inventory, auth, households, notifications, audit
from .deps import get_current_membership

app = FastAPI(
    title="Home Inventory API",
    description="API für die Verwaltung von Haushaltsgegenständen",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(items.router)
app.include_router(locations.router)
app.include_router(loans.router)
app.include_router(checkinout.router)
app.include_router(voice.router)
app.include_router(nfc.router)
app.include_router(export.router)
app.include_router(inventory.router)
app.include_router(auth.router)
app.include_router(households.router)
app.include_router(notifications.router)
app.include_router(audit.router)


@app.get("/")
async def root():
    return {"message": "Home Inventory API", "version": "1.0.0"}


@app.get("/health")
async def health_check():
    return {"status": "healthy"}


@app.get("/api/stats")
async def get_stats(
    membership: dict = Depends(get_current_membership),
):
    from .services.convex_client import convex

    household_id = membership.get("householdId")

    items_list = await convex.query("items:list", {"householdId": household_id}) or []
    locations_list = await convex.query("locations:list", {"householdId": household_id}) or []
    active_loans = await convex.query("loans:list", {"activeOnly": True, "householdId": household_id}) or []
    overdue_loans = await convex.query("loans:getOverdue", {"householdId": household_id}) or []

    checked_out_count = 0
    for item in items_list:
        status = await convex.query(
            "checkInOut:getItemStatus", {"itemId": item["_id"], "householdId": household_id}
        )
        if status and status.get("status") == "checked_out":
            checked_out_count += 1

    most_used = sorted(items_list, key=lambda x: x.get("usageCount", 0), reverse=True)[
        :5
    ]

    return {
        "total_items": len(items_list),
        "total_locations": len(locations_list),
        "items_checked_out": checked_out_count,
        "active_loans": len(active_loans),
        "overdue_loans": len(overdue_loans),
        "most_used_items": most_used,
    }


if __name__ == "__main__":
    import uvicorn

    host = os.getenv("HOST", "0.0.0.0")
    port = int(os.getenv("PORT", 8000))
    debug = os.getenv("DEBUG", "true").lower() == "true"

    uvicorn.run("app.main:app", host=host, port=port, reload=debug)
