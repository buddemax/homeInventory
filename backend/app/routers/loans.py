from fastapi import APIRouter, HTTPException, Depends
from typing import List, Optional

from ..models.schemas import LoanCreate, LoanUpdate, Loan, LoanReturn
from ..services.convex_client import convex
from ..services.audit import log_audit
from ..deps import get_current_membership, get_current_user, require_role

router = APIRouter(prefix="/api/loans", tags=["loans"])


def transform_loan(loan: dict) -> dict:
    if not loan:
        return None
    return {
        "_id": loan.get("_id"),
        "item_id": loan.get("itemId"),
        "borrower_name": loan.get("borrowerName"),
        "borrower_contact": loan.get("borrowerContact"),
        "loaned_at": loan.get("loanedAt"),
        "expected_return_at": loan.get("expectedReturnAt"),
        "returned_at": loan.get("returnedAt"),
        "notes": loan.get("notes"),
    }


@router.post("", response_model=str)
async def create_loan(
    loan: LoanCreate,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
    user: dict = Depends(get_current_user),
):
    args = {
        "itemId": loan.item_id,
        "borrowerName": loan.borrower_name,
        "householdId": membership.get("householdId"),
        "createdBy": user.get("_id"),
    }

    if loan.borrower_contact:
        args["borrowerContact"] = loan.borrower_contact
    if loan.expected_return_at:
        args["expectedReturnAt"] = loan.expected_return_at
    if loan.notes:
        args["notes"] = loan.notes

    try:
        result = await convex.mutation("loans:create", args)
        await log_audit(
            membership.get("householdId"),
            user.get("_id"),
            "loan_created",
            "loan",
            result,
            message=f"Leihgabe erstellt für {loan.borrower_name}",
        )
        # Notify item owner if loan was created by someone else
        item = await convex.query(
            "items:get",
            {"id": loan.item_id, "householdId": membership.get("householdId")},
        )
        owner_id = item.get("ownerUserId") if item else None
        if owner_id and owner_id != user.get("_id"):
            await convex.mutation(
                "notifications:create",
                {
                    "householdId": membership.get("householdId"),
                    "userId": owner_id,
                    "type": "loan",
                    "title": "Dein Artikel wurde verliehen",
                    "message": f"{item.get('name', 'Ein Artikel')} wurde verliehen.",
                    "entityType": "loan",
                    "entityId": result,
                },
            )
        return result
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("", response_model=List[Loan])
async def list_loans(
    active_only: bool = False,
    item_id: Optional[str] = None,
    membership: dict = Depends(get_current_membership),
):
    args = {}

    if active_only:
        args["activeOnly"] = True
    if item_id:
        args["itemId"] = item_id

    args["householdId"] = membership.get("householdId")
    loans = await convex.query("loans:list", args)
    if loans is None:
        return []
    return [transform_loan(loan) for loan in loans]


@router.get("/overdue", response_model=List[Loan])
async def get_overdue_loans(
    membership: dict = Depends(get_current_membership),
):
    loans = await convex.query("loans:getOverdue", {"householdId": membership.get("householdId")})
    if loans is None:
        return []
    return [transform_loan(loan) for loan in loans]


@router.get("/{loan_id}", response_model=Loan)
async def get_loan(
    loan_id: str,
    membership: dict = Depends(get_current_membership),
):
    loan = await convex.query("loans:get", {"id": loan_id, "householdId": membership.get("householdId")})
    if not loan:
        raise HTTPException(status_code=404, detail="Loan not found")
    return transform_loan(loan)


@router.get("/item/{item_id}/active", response_model=Optional[Loan])
async def get_active_loan_for_item(
    item_id: str,
    membership: dict = Depends(get_current_membership),
):
    loan = await convex.query(
        "loans:getActiveForItem",
        {"itemId": item_id, "householdId": membership.get("householdId")},
    )
    return transform_loan(loan) if loan else None


@router.put("/{loan_id}", response_model=str)
async def update_loan(
    loan_id: str,
    loan: LoanUpdate,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
):
    existing = await convex.query("loans:get", {"id": loan_id, "householdId": membership.get("householdId")})
    if not existing:
        raise HTTPException(status_code=404, detail="Loan not found")

    args = {"id": loan_id, "householdId": membership.get("householdId")}

    if loan.borrower_name is not None:
        args["borrowerName"] = loan.borrower_name
    if loan.borrower_contact is not None:
        args["borrowerContact"] = loan.borrower_contact
    if loan.expected_return_at is not None:
        args["expectedReturnAt"] = loan.expected_return_at
    if loan.notes is not None:
        args["notes"] = loan.notes

    result = await convex.mutation("loans:update", args)
    return result


@router.put("/{loan_id}/return")
async def return_loan(
    loan_id: str,
    data: LoanReturn = None,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
):
    existing = await convex.query("loans:get", {"id": loan_id, "householdId": membership.get("householdId")})
    if not existing:
        raise HTTPException(status_code=404, detail="Loan not found")

    args = {"id": loan_id, "householdId": membership.get("householdId")}
    if data and data.notes:
        args["notes"] = data.notes

    try:
        result = await convex.mutation("loans:markReturned", args)
        await log_audit(
            membership.get("householdId"),
            user.get("_id"),
            "loan_returned",
            "loan",
            result,
            message="Leihgabe zurückgegeben",
        )
        return {"message": "Loan marked as returned", "id": result}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete("/{loan_id}")
async def delete_loan(
    loan_id: str,
    membership: dict = Depends(require_role(["owner", "admin", "editor"])),
    user: dict = Depends(get_current_user),
):
    existing = await convex.query("loans:get", {"id": loan_id, "householdId": membership.get("householdId")})
    if not existing:
        raise HTTPException(status_code=404, detail="Loan not found")

    await convex.mutation("loans:remove", {"id": loan_id, "householdId": membership.get("householdId")})
    await log_audit(
        membership.get("householdId"),
        user.get("_id"),
        "loan_deleted",
        "loan",
        loan_id,
        message="Leihgabe gelöscht",
    )
    return {"message": "Loan deleted successfully"}
