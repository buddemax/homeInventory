export interface Location {
  _id: string
  name: string
  description?: string
  parent_id?: string
  type: 'building' | 'floor' | 'room' | 'area' | 'storage'
  created_at: number
}

export interface LocationTree extends Location {
  children: LocationTree[]
}

export interface Item {
  _id: string
  name: string
  description?: string
  location_id?: string
  owner_user_id?: string
  barcode?: string
  qr_code: string
  nfc_tag_id?: string
  images: string[]
  tags?: string[]
  price?: number
  purchase_date?: number
  is_consumable?: boolean
  quantity?: number
  unit?: string
  min_quantity?: number
  maintenance_interval_days?: number
  last_maintenance_at?: number
  next_maintenance_at?: number
  maintenance_notes?: string
  warranty_end_date?: number
  expected_lifetime_years?: number
  depreciation_method?: 'linear' | 'none'
  related_item_ids?: string[]
  usage_count: number
  last_used_at?: number
  created_at: number
  updated_at: number
}

export interface CheckInOut {
  _id: string
  item_id: string
  action: 'check_in' | 'check_out'
  timestamp: number
  note?: string
}

export interface ItemStatus {
  status: 'available' | 'checked_out'
  last_action?: CheckInOut
}

export interface Loan {
  _id: string
  item_id: string
  borrower_name: string
  borrower_contact?: string
  loaned_at: number
  expected_return_at?: number
  returned_at?: number
  notes?: string
}

export interface Stats {
  total_items: number
  total_locations: number
  items_checked_out: number
  active_loans: number
  overdue_loans: number
  most_used_items: Item[]
}

export interface VoiceExtraction {
  item_id?: string
  item_name?: string
  description?: string
  location_id?: string
  location_name?: string
  location?: string  // Für Kompatibilität
  action?: 'create' | 'find' | 'move' | 'loan' | 'return' | 'check_in' | 'check_out' | 'create_location'
  borrower_name?: string
  // Felder für Standort-Erstellung
  new_location_name?: string
  new_location_type?: 'building' | 'floor' | 'room' | 'area' | 'storage'
  new_location_description?: string
  parent_location_id?: string
  parent_location_name?: string
  raw_text: string
}

export interface VoiceActionResult {
  action_executed?: string
  action_result?: Record<string, unknown>
  message?: string
  item?: Item
  location?: Location
  similar_items?: Item[]
  similar_locations?: Location[]
}

export interface VoiceProcessResult {
  transcription: {
    text: string
    duration?: number
  }
  extraction: VoiceExtraction
  action_result?: VoiceActionResult
}

export interface ImageAnalysisResult {
  name: string
  description?: string
  tags: string[]
  estimated_price?: number
  barcode?: string
  confidence: number
  error?: string
}

export interface ShoppingListItem {
  item_id: string
  name: string
  current_quantity: number
  min_quantity: number
  unit?: string
  needed_quantity: number
}

export interface ItemValuation {
  original_price: number
  current_value: number
  age_years: number
  depreciated_amount: number
}

export interface TotalValuation {
  total_original_value: number
  total_current_value: number
  total_depreciation: number
  item_count: number
}

export interface SpendingReportPeriod {
  key: string
  label: string
  total: number
  item_count: number
}

export interface SpendingReportCategory {
  name: string
  total: number
  item_count: number
}

export interface SpendingReport {
  total_spent: number
  item_count: number
  monthly_totals: SpendingReportPeriod[]
  categories: SpendingReportCategory[]
}

export interface ScanSession {
  session_id: string
  location: Location | null
  items_count: number
  locations_count: number
}

export interface ScanSessionStatus {
  session_id: string
  location: Location | null
  created_items: Item[]
  total_items: number
  session_age_seconds?: number
}

export interface ScanSessionEndResult {
  session_id: string
  items_created: number
  items: Item[]
  location: Location | null
}

export interface User {
  _id: string
  email: string
  name: string
  created_at: number
  last_login_at?: number
}

export interface Household {
  _id: string
  name: string
  invite_code: string
  created_at: number
  created_by: string
}

export interface Membership {
  _id: string
  user_id: string
  household_id: string
  role: 'owner' | 'admin' | 'editor' | 'viewer'
  is_primary: boolean
  created_at: number
}

export interface AuthResponse {
  access_token: string
  token_type: 'bearer'
  user: User
  household: Household
  membership: Membership
}

export interface Notification {
  _id: string
  type: string
  title: string
  message: string
  entity_type?: string
  entity_id?: string
  is_read: boolean
  created_at: number
}

export interface AuditLog {
  _id: string
  user_id: string
  user?: { _id: string; name: string; email: string }
  entity_type: string
  entity_id?: string
  action: string
  message?: string
  metadata?: Record<string, unknown>
  created_at: number
}
