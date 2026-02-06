from pydantic import BaseModel, Field
from typing import Optional, List, Literal
from datetime import datetime


class LocationBase(BaseModel):
    name: str
    description: Optional[str] = None
    parent_id: Optional[str] = None
    type: Literal["building", "floor", "room", "area", "storage"]


class LocationCreate(LocationBase):
    pass


class LocationUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    parent_id: Optional[str] = None
    type: Optional[Literal["building", "floor", "room", "area", "storage"]] = None


class Location(LocationBase):
    id: str = Field(alias="_id")
    created_at: int

    class Config:
        populate_by_name = True


class LocationTree(Location):
    children: List["LocationTree"] = []


class ItemBase(BaseModel):
    name: str
    description: Optional[str] = None
    location_id: Optional[str] = None
    barcode: Optional[str] = None
    nfc_tag_id: Optional[str] = None
    tags: Optional[List[str]] = None
    owner_user_id: Optional[str] = None
    price: Optional[float] = None
    purchase_date: Optional[int] = None
    is_consumable: Optional[bool] = None
    quantity: Optional[float] = None
    unit: Optional[str] = None
    min_quantity: Optional[float] = None
    maintenance_interval_days: Optional[int] = None
    maintenance_notes: Optional[str] = None
    warranty_end_date: Optional[int] = None
    expected_lifetime_years: Optional[float] = None
    depreciation_method: Optional[Literal["linear", "none"]] = None
    related_item_ids: Optional[List[str]] = None


class ItemCreate(ItemBase):
    pass


class ItemUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    location_id: Optional[str] = None
    barcode: Optional[str] = None
    nfc_tag_id: Optional[str] = None
    tags: Optional[List[str]] = None
    owner_user_id: Optional[str] = None
    price: Optional[float] = None
    purchase_date: Optional[int] = None
    is_consumable: Optional[bool] = None
    quantity: Optional[float] = None
    unit: Optional[str] = None
    min_quantity: Optional[float] = None
    maintenance_interval_days: Optional[int] = None
    maintenance_notes: Optional[str] = None
    warranty_end_date: Optional[int] = None
    expected_lifetime_years: Optional[float] = None
    depreciation_method: Optional[Literal["linear", "none"]] = None


class Item(ItemBase):
    id: str = Field(alias="_id")
    qr_code: str
    images: List[str] = []
    tags: Optional[List[str]] = []
    owner_user_id: Optional[str] = None
    price: Optional[float] = None
    purchase_date: Optional[int] = None
    is_consumable: Optional[bool] = None
    quantity: Optional[float] = None
    unit: Optional[str] = None
    min_quantity: Optional[float] = None
    maintenance_interval_days: Optional[int] = None
    last_maintenance_at: Optional[int] = None
    next_maintenance_at: Optional[int] = None
    maintenance_notes: Optional[str] = None
    warranty_end_date: Optional[int] = None
    expected_lifetime_years: Optional[float] = None
    depreciation_method: Optional[Literal["linear", "none"]] = None
    related_item_ids: Optional[List[str]] = None
    usage_count: int = 0
    last_used_at: Optional[int] = None
    created_at: int
    updated_at: int

    class Config:
        populate_by_name = True


class ItemCreateResponse(BaseModel):
    id: str
    qr_code: str


class CheckInOutBase(BaseModel):
    item_id: str
    action: Literal["check_in", "check_out"]
    note: Optional[str] = None


class CheckInOutCreate(BaseModel):
    item_id: str
    action: Literal["check_in", "check_out"]
    note: Optional[str] = None


class CheckInOut(CheckInOutBase):
    id: str = Field(alias="_id")
    timestamp: int

    class Config:
        populate_by_name = True


class ItemStatus(BaseModel):
    status: Literal["available", "checked_out"]
    last_action: Optional[CheckInOut] = None


class LoanBase(BaseModel):
    item_id: str
    borrower_name: str
    borrower_contact: Optional[str] = None
    expected_return_at: Optional[int] = None
    notes: Optional[str] = None


class LoanCreate(LoanBase):
    pass


class LoanUpdate(BaseModel):
    borrower_name: Optional[str] = None
    borrower_contact: Optional[str] = None
    expected_return_at: Optional[int] = None
    notes: Optional[str] = None


class Loan(LoanBase):
    id: str = Field(alias="_id")
    loaned_at: int
    returned_at: Optional[int] = None

    class Config:
        populate_by_name = True


class LoanReturn(BaseModel):
    notes: Optional[str] = None


class VoiceTranscribeResponse(BaseModel):
    text: str
    duration: Optional[float] = None


class VoiceExtractResponse(BaseModel):
    item_id: Optional[str] = None
    item_name: Optional[str] = None
    description: Optional[str] = None
    location_id: Optional[str] = None
    location_name: Optional[str] = None
    location: Optional[str] = None  # Für Kompatibilität
    action: Optional[Literal["create", "find", "move", "loan", "return", "check_in", "check_out", "create_location"]] = None
    borrower_name: Optional[str] = None
    # Felder für Standort-Erstellung
    new_location_name: Optional[str] = None
    new_location_type: Optional[Literal["building", "floor", "room", "area", "storage"]] = None
    new_location_description: Optional[str] = None
    parent_location_id: Optional[str] = None
    parent_location_name: Optional[str] = None
    raw_text: str


class VoiceProcessResponse(BaseModel):
    transcription: VoiceTranscribeResponse
    extraction: VoiceExtractResponse


class NFCAssign(BaseModel):
    item_id: str
    nfc_tag_id: str


class CodeScanResponse(BaseModel):
    item: Optional[Item] = None
    found: bool
    code_type: Literal["qr", "barcode", "nfc"]


class QRCodeResponse(BaseModel):
    qr_code: str
    image_base64: str


class BarcodeResponse(BaseModel):
    barcode: str
    image_base64: str


class ImageUploadResponse(BaseModel):
    storage_id: str
    url: str


class StatsResponse(BaseModel):
    total_items: int
    total_locations: int
    items_checked_out: int
    active_loans: int
    overdue_loans: int
    most_used_items: List[Item]


class ImageAnalysisResponse(BaseModel):
    name: str
    description: Optional[str] = None
    tags: List[str] = []
    estimated_price: Optional[float] = None
    barcode: Optional[str] = None
    confidence: float
    error: Optional[str] = None


class ShoppingListItem(BaseModel):
    item_id: str
    name: str
    current_quantity: float
    min_quantity: float
    unit: Optional[str] = None
    needed_quantity: float


class ItemValuation(BaseModel):
    original_price: float
    current_value: float
    age_years: float
    depreciated_amount: float


class TotalValuation(BaseModel):
    total_original_value: float
    total_current_value: float
    total_depreciation: float
    item_count: int


class SpendingReportPeriod(BaseModel):
    key: str
    label: str
    total: float
    item_count: int


class SpendingReportCategory(BaseModel):
    name: str
    total: float
    item_count: int


class SpendingReportResponse(BaseModel):
    total_spent: float
    item_count: int
    monthly_totals: List[SpendingReportPeriod]
    categories: List[SpendingReportCategory]


class AuthRegisterRequest(BaseModel):
    email: str
    name: str
    password: str
    household_name: Optional[str] = None


class AuthLoginRequest(BaseModel):
    email: str
    password: str


class User(BaseModel):
    id: str = Field(alias="_id")
    email: str
    name: str
    created_at: int
    last_login_at: Optional[int] = None

    class Config:
        populate_by_name = True


class Household(BaseModel):
    id: str = Field(alias="_id")
    name: str
    invite_code: str
    created_at: int
    created_by: str

    class Config:
        populate_by_name = True


class Membership(BaseModel):
    id: str = Field(alias="_id")
    user_id: str
    household_id: str
    role: Literal["owner", "admin", "editor", "viewer"]
    is_primary: bool
    created_at: int

    class Config:
        populate_by_name = True


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: User
    household: Household
    membership: Membership


class Notification(BaseModel):
    id: str = Field(alias="_id")
    type: str
    title: str
    message: str
    entity_type: Optional[str] = None
    entity_id: Optional[str] = None
    is_read: bool
    created_at: int

    class Config:
        populate_by_name = True


class AuditLog(BaseModel):
    id: str = Field(alias="_id")
    user_id: str
    entity_type: str
    entity_id: Optional[str] = None
    action: str
    message: Optional[str] = None
    metadata: Optional[dict] = None
    created_at: int

    class Config:
        populate_by_name = True
