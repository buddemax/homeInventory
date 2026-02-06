import axios from 'axios'
import type { Item, Location, LocationTree, Loan, CheckInOut, ItemStatus, Stats, VoiceProcessResult, VoiceExtraction, VoiceActionResult, ImageAnalysisResult, ShoppingListItem, ItemValuation, TotalValuation, SpendingReport, AuthResponse, User, Household, Membership, Notification, AuditLog } from '../types'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '',
})

const AUTH_TOKEN_KEY = 'home_inventory_token'

export const authStorage = {
  getToken: () => localStorage.getItem(AUTH_TOKEN_KEY),
  setToken: (token: string) => localStorage.setItem(AUTH_TOKEN_KEY, token),
  clearToken: () => localStorage.removeItem(AUTH_TOKEN_KEY),
}

api.interceptors.request.use((config) => {
  const token = authStorage.getToken()
  if (token) {
    config.headers = config.headers ?? {}
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

export const authApi = {
  register: async (payload: { email: string; name: string; password: string; household_name?: string }): Promise<AuthResponse> => {
    const { data } = await api.post('/api/auth/register', payload)
    return data
  },

  login: async (payload: { email: string; password: string }): Promise<AuthResponse> => {
    const { data } = await api.post('/api/auth/login', payload)
    return data
  },

  me: async (): Promise<AuthResponse> => {
    const { data } = await api.get('/api/auth/me')
    return data
  },
}

export const householdsApi = {
  current: async (): Promise<{ household: Household; membership: Membership }> => {
    const { data } = await api.get('/api/households/current')
    return data
  },

  listMembers: async (): Promise<Array<{ membership: Membership; user: User }>> => {
    const { data } = await api.get('/api/households/members')
    return data
  },

  join: async (inviteCode: string): Promise<{ household: Household; membership: Membership }> => {
    const { data } = await api.post('/api/households/join', { invite_code: inviteCode })
    return data
  },

  updateMemberRole: async (memberId: string, role: Membership['role']): Promise<{ status: string }> => {
    const { data } = await api.patch(`/api/households/members/${memberId}`, { role })
    return data
  },

  removeMember: async (memberId: string): Promise<{ status: string }> => {
    const { data } = await api.delete(`/api/households/members/${memberId}`)
    return data
  },

  updateHousehold: async (name: string): Promise<{ status: string }> => {
    const { data } = await api.put('/api/households', { name })
    return data
  },
}

export const notificationsApi = {
  list: async (params?: { limit?: number; unread_only?: boolean }): Promise<Notification[]> => {
    const { data } = await api.get('/api/notifications', { params })
    return data
  },

  markRead: async (id: string): Promise<{ status: string }> => {
    const { data } = await api.post(`/api/notifications/${id}/read`)
    return data
  },

  markAllRead: async (): Promise<{ status: string; count: number }> => {
    const { data } = await api.post('/api/notifications/mark-all-read')
    return data
  },
}

export const auditApi = {
  list: async (limit = 50): Promise<AuditLog[]> => {
    const { data } = await api.get('/api/audit', { params: { limit } })
    return data
  },
}

export const itemsApi = {
  list: async (params?: { location_id?: string; search?: string }): Promise<Item[]> => {
    const { data } = await api.get('/api/items', { params })
    return data
  },

  get: async (id: string): Promise<Item> => {
    const { data } = await api.get(`/api/items/${id}`)
    return data
  },

  create: async (item: {
    name: string;
    description?: string;
    location_id?: string;
    barcode?: string;
    nfc_tag_id?: string;
    tags?: string[];
    is_consumable?: boolean;
    quantity?: number;
    unit?: string;
    min_quantity?: number;
  }): Promise<{ id: string; qr_code: string }> => {
    const { data } = await api.post('/api/items', item)
    return data
  },

  update: async (id: string, item: Partial<Item>): Promise<string> => {
    const { data } = await api.put(`/api/items/${id}`, item)
    return data
  },

  delete: async (id: string): Promise<void> => {
    await api.delete(`/api/items/${id}`)
  },

  getQrCode: async (id: string, size?: number): Promise<{ qr_code: string; image_base64: string }> => {
    const { data } = await api.get(`/api/items/${id}/qrcode`, { params: { size } })
    return data
  },

  getBarcode: async (id: string, barcodeType?: string): Promise<{ barcode: string; barcode_type: string; image_base64: string }> => {
    const { data } = await api.get(`/api/items/${id}/barcode`, { params: { barcode_type: barcodeType } })
    return data
  },

  getBarcodeTypes: async (): Promise<{ types: string[] }> => {
    const { data } = await api.get('/api/items/barcode-types')
    return data
  },

  scan: async (code: string): Promise<{ found: boolean; code_type: string; item?: Item }> => {
    const { data } = await api.get(`/api/items/scan/${code}`)
    return data
  },

  uploadImage: async (id: string, file: File): Promise<{ storage_id: string; url: string }> => {
    const formData = new FormData()
    formData.append('file', file)
    const { data } = await api.post(`/api/items/${id}/images`, formData)
    return data
  },

  removeImage: async (id: string, storageId: string): Promise<void> => {
    await api.delete(`/api/items/${id}/images/${storageId}`)
  },

  incrementUsage: async (id: string): Promise<void> => {
    await api.post(`/api/items/${id}/increment-usage`)
  },

  duplicate: async (id: string, name?: string, location_id?: string): Promise<{ id: string; qr_code: string }> => {
    const { data } = await api.post(`/api/items/${id}/duplicate`, null, {
      params: { name, location_id },
    })
    return data
  },

  adjustQuantity: async (id: string, amount: number): Promise<{ new_quantity: number }> => {
    const { data } = await api.post(`/api/items/${id}/adjust-quantity`, null, {
      params: { amount },
    })
    return data
  },

  getLowStock: async (): Promise<Item[]> => {
    const { data } = await api.get('/api/items/low-stock')
    return data
  },

  getDueMaintenance: async (): Promise<Item[]> => {
    const { data } = await api.get('/api/items/due-maintenance')
    return data
  },

  getUpcomingMaintenance: async (daysAhead?: number): Promise<Item[]> => {
    const { data } = await api.get('/api/items/upcoming-maintenance', {
      params: { days_ahead: daysAhead },
    })
    return data
  },

  setMaintenance: async (id: string, intervalDays?: number, notes?: string): Promise<void> => {
    await api.post(`/api/items/${id}/set-maintenance`, null, {
      params: {
        maintenance_interval_days: intervalDays,
        maintenance_notes: notes,
      },
    })
  },

  recordMaintenance: async (id: string, notes?: string): Promise<{ last_maintenance_at: number; next_maintenance_at?: number }> => {
    const { data } = await api.post(`/api/items/${id}/record-maintenance`, null, {
      params: { notes },
    })
    return data
  },

  analyzeImages: async (files: File[]): Promise<ImageAnalysisResult> => {
    const formData = new FormData()
    files.forEach((file) => {
      formData.append('files', file)
    })
    const { data } = await api.post('/api/items/analyze-images', formData)
    return data
  },

  getExpiringWarranty: async (daysAhead = 30): Promise<Item[]> => {
    const { data } = await api.get('/api/items/expiring-warranty', { params: { days_ahead: daysAhead } })
    return data
  },

  getShoppingList: async (): Promise<ShoppingListItem[]> => {
    const { data } = await api.get('/api/items/shopping-list')
    return data
  },

  getValuation: async (id: string): Promise<ItemValuation | null> => {
    const { data } = await api.get(`/api/items/${id}/valuation`)
    return data
  },

  getEndOfLife: async (thresholdPercent = 90): Promise<Item[]> => {
    const { data } = await api.get('/api/items/end-of-life', { params: { threshold_percent: thresholdPercent } })
    return data
  },

  getTotalValuation: async (): Promise<TotalValuation> => {
    const { data } = await api.get('/api/items/total-valuation')
    return data
  },

  getSpendingReport: async (params?: {
    year?: number
    tag?: string
    start_date?: number
    end_date?: number
  }): Promise<SpendingReport> => {
    const { data } = await api.get('/api/items/spending-report', { params })
    return data
  },

  getRelatedItems: async (id: string): Promise<Item[]> => {
    const { data } = await api.get(`/api/items/${id}/related`)
    return data
  },

  addRelatedItem: async (id: string, relatedId: string): Promise<void> => {
    await api.post(`/api/items/${id}/related/${relatedId}`)
  },

  removeRelatedItem: async (id: string, relatedId: string): Promise<void> => {
    await api.delete(`/api/items/${id}/related/${relatedId}`)
  },

  searchWithContext: async (params: {
    query?: string
    location_id?: string
    tags?: string[]
    used_after?: number
    used_before?: number
    min_usage_count?: number
    include_history?: boolean
  }): Promise<(Item & { recent_history?: Array<{ action: string; timestamp: number; note?: string }> })[]> => {
    const { data } = await api.get('/api/items/search', {
      params: {
        query: params.query,
        location_id: params.location_id,
        tags: params.tags?.join(','),
        used_after: params.used_after,
        used_before: params.used_before,
        min_usage_count: params.min_usage_count,
        include_history: params.include_history,
      },
    })
    return data
  },
}

export const locationsApi = {
  list: async (): Promise<Location[]> => {
    const { data } = await api.get('/api/locations')
    return data
  },

  getTree: async (): Promise<LocationTree[]> => {
    const { data } = await api.get('/api/locations/tree')
    return data
  },

  get: async (id: string): Promise<Location> => {
    const { data } = await api.get(`/api/locations/${id}`)
    return data
  },

  getPath: async (id: string): Promise<Array<{ _id: string; name: string }>> => {
    const { data } = await api.get(`/api/locations/${id}/path`)
    return data
  },

  create: async (location: { name: string; description?: string; parent_id?: string; type: 'building' | 'floor' | 'room' | 'area' | 'storage' }): Promise<string> => {
    const { data } = await api.post('/api/locations', location)
    return data
  },

  update: async (id: string, location: Partial<Location>): Promise<string> => {
    const { data } = await api.put(`/api/locations/${id}`, location)
    return data
  },

  delete: async (id: string): Promise<void> => {
    await api.delete(`/api/locations/${id}`)
  },
}

export const loansApi = {
  list: async (params?: { active_only?: boolean; item_id?: string }): Promise<Loan[]> => {
    const { data } = await api.get('/api/loans', { params })
    return data
  },

  getOverdue: async (): Promise<Loan[]> => {
    const { data } = await api.get('/api/loans/overdue')
    return data
  },

  get: async (id: string): Promise<Loan> => {
    const { data } = await api.get(`/api/loans/${id}`)
    return data
  },

  getActiveForItem: async (itemId: string): Promise<Loan | null> => {
    const { data } = await api.get(`/api/loans/item/${itemId}/active`)
    return data
  },

  create: async (loan: { item_id: string; borrower_name: string; borrower_contact?: string; expected_return_at?: number; notes?: string }): Promise<string> => {
    const { data } = await api.post('/api/loans', loan)
    return data
  },

  update: async (id: string, loan: Partial<Loan>): Promise<string> => {
    const { data } = await api.put(`/api/loans/${id}`, loan)
    return data
  },

  markReturned: async (id: string, notes?: string): Promise<void> => {
    await api.put(`/api/loans/${id}/return`, { notes })
  },

  delete: async (id: string): Promise<void> => {
    await api.delete(`/api/loans/${id}`)
  },
}

export const checkInOutApi = {
  list: async (params?: { item_id?: string; limit?: number }): Promise<CheckInOut[]> => {
    const { data } = await api.get('/api/checkinout', { params })
    return data
  },

  getStatus: async (itemId: string): Promise<ItemStatus> => {
    const { data } = await api.get(`/api/checkinout/item/${itemId}/status`)
    return data
  },

  getHistory: async (itemId: string, params?: { start_date?: number; end_date?: number }): Promise<CheckInOut[]> => {
    const { data } = await api.get(`/api/checkinout/item/${itemId}/history`, { params })
    return data
  },

  getRecentActivity: async (limit?: number): Promise<Array<CheckInOut & { item_name: string }>> => {
    const { data } = await api.get('/api/checkinout/recent', { params: { limit } })
    return data
  },

  checkIn: async (itemId: string, note?: string): Promise<void> => {
    await api.post('/api/checkinout', { item_id: itemId, action: 'check_in', note })
  },

  checkOut: async (itemId: string, note?: string): Promise<void> => {
    await api.post('/api/checkinout', { item_id: itemId, action: 'check_out', note })
  },
}

export const nfcApi = {
  assign: async (itemId: string, tagId: string): Promise<void> => {
    await api.post('/api/nfc/assign', { item_id: itemId, nfc_tag_id: tagId })
  },

  getByTag: async (tagId: string): Promise<{ found: boolean; item?: Item }> => {
    const { data } = await api.get(`/api/nfc/${tagId}`)
    return data
  },

  removeTag: async (tagId: string): Promise<void> => {
    await api.delete(`/api/nfc/${tagId}`)
  },

  toggleCheckout: async (tagId: string, note?: string): Promise<{ action: string; message: string }> => {
    const { data } = await api.post(`/api/nfc/${tagId}/toggle-checkout`, null, { params: { note } })
    return data
  },
}

export const voiceApi = {
  transcribe: async (audioBlob: Blob, language?: string): Promise<{ text: string; duration?: number }> => {
    const formData = new FormData()
    formData.append('file', audioBlob, 'audio.webm')
    if (language) {
      formData.append('language', language)
    }
    const { data } = await api.post('/api/voice/transcribe', formData)
    return data
  },

  extract: async (text: string): Promise<VoiceProcessResult['extraction']> => {
    const { data } = await api.post('/api/voice/extract', null, { params: { text } })
    return data
  },

  process: async (audioBlob: Blob, language?: string, autoExecute: boolean = true): Promise<VoiceProcessResult> => {
    const formData = new FormData()
    formData.append('file', audioBlob, 'audio.webm')
    if (language) {
      formData.append('language', language)
    }
    const { data } = await api.post('/api/voice/process', formData, {
      params: { auto_execute: autoExecute },
    })
    return data
  },

  executeAction: async (extraction: VoiceExtraction): Promise<VoiceActionResult> => {
    const { data } = await api.post('/api/voice/execute', extraction)
    return data
  },
}

export const statsApi = {
  get: async (): Promise<Stats> => {
    const { data } = await api.get('/api/stats')
    return data
  },
}

export interface InventorySession {
  id: string
  location_id: string
  started_at: number
  completed_at?: number
  status: 'in_progress' | 'completed' | 'cancelled'
  scanned_item_ids: string[]
  missing_item_ids?: string[]
  notes?: string
}

export interface InventorySessionDetails extends InventorySession {
  location?: Location
  scanned_items: Item[]
  missing_items: Item[]
  total_items_at_location: number
}

export interface ScanItemResult {
  item: Item
  already_scanned: boolean
  wrong_location: boolean
  scanned_count: number
}

export interface CompleteSessionResult {
  message: string
  scanned_count: number
  missing_count: number
  total_items: number
  missing_item_ids: string[]
}

export interface LocationNeedingInventory {
  location: {
    id: string
    name: string
    type: string
  }
  last_inventory_at: number | null
  item_count: number
}

export const inventoryApi = {
  createSession: async (locationId: string, notes?: string): Promise<{ id: string; message: string }> => {
    const { data } = await api.post('/api/inventory/sessions', { location_id: locationId, notes })
    return data
  },

  getActiveSession: async (locationId?: string): Promise<InventorySession | null> => {
    const { data } = await api.get('/api/inventory/sessions/active', { params: { location_id: locationId } })
    return data
  },

  getSession: async (sessionId: string): Promise<InventorySession> => {
    const { data } = await api.get(`/api/inventory/sessions/${sessionId}`)
    return data
  },

  getSessionDetails: async (sessionId: string): Promise<InventorySessionDetails> => {
    const { data } = await api.get(`/api/inventory/sessions/${sessionId}/details`)
    return data
  },

  scanItem: async (sessionId: string, qrCode: string): Promise<ScanItemResult> => {
    const { data } = await api.post(`/api/inventory/sessions/${sessionId}/scan`, { qr_code: qrCode })
    return data
  },

  completeSession: async (sessionId: string, notes?: string): Promise<CompleteSessionResult> => {
    const { data } = await api.post(`/api/inventory/sessions/${sessionId}/complete`, { notes })
    return data
  },

  cancelSession: async (sessionId: string): Promise<{ message: string }> => {
    const { data } = await api.delete(`/api/inventory/sessions/${sessionId}`)
    return data
  },

  getLocationHistory: async (locationId: string, limit = 10): Promise<InventorySession[]> => {
    const { data } = await api.get(`/api/inventory/locations/${locationId}/history`, { params: { limit } })
    return data
  },

  getLastInventory: async (locationId: string): Promise<{ last_inventory_at: number | null }> => {
    const { data } = await api.get(`/api/inventory/locations/${locationId}/last-inventory`)
    return data
  },

  getLocationsNeedingInventory: async (daysThreshold = 90): Promise<LocationNeedingInventory[]> => {
    const { data } = await api.get('/api/inventory/locations/needing-inventory', { params: { days_threshold: daysThreshold } })
    return data
  },
}

export interface ImportResult {
  success: boolean
  imported_count: number
  skipped_count: number
  errors: string[]
}

export const exportApi = {
  itemsCsv: async (locationId?: string): Promise<void> => {
    const params = locationId ? { location_id: locationId } : {}
    const response = await api.get('/api/export/items/csv', {
      params,
      responseType: 'blob',
    })
    downloadBlob(response.data, getFilenameFromResponse(response) || 'inventar_artikel.csv')
  },

  locationsCsv: async (): Promise<void> => {
    const response = await api.get('/api/export/locations/csv', {
      responseType: 'blob',
    })
    downloadBlob(response.data, getFilenameFromResponse(response) || 'inventar_standorte.csv')
  },

  loansCsv: async (activeOnly?: boolean): Promise<void> => {
    const params = activeOnly ? { active_only: true } : {}
    const response = await api.get('/api/export/loans/csv', {
      params,
      responseType: 'blob',
    })
    downloadBlob(response.data, getFilenameFromResponse(response) || 'inventar_leihgaben.csv')
  },

  fullZip: async (): Promise<void> => {
    const response = await api.get('/api/export/full/csv', {
      responseType: 'blob',
    })
    downloadBlob(response.data, getFilenameFromResponse(response) || 'inventar_komplett.zip')
  },

  fullJson: async (): Promise<void> => {
    const response = await api.get('/api/export/full/json', {
      responseType: 'blob',
    })
    downloadBlob(response.data, getFilenameFromResponse(response) || 'inventar_backup.json')
  },

  locationsStructureJson: async (): Promise<void> => {
    const response = await api.get('/api/export/locations/structure', {
      responseType: 'blob',
    })
    downloadBlob(response.data, getFilenameFromResponse(response) || 'standorte_struktur.json')
  },

  importItemsCsv: async (file: File): Promise<ImportResult> => {
    const formData = new FormData()
    formData.append('file', file)
    const { data } = await api.post('/api/export/items/csv', formData)
    return data
  },

  importLocationsCsv: async (file: File): Promise<ImportResult> => {
    const formData = new FormData()
    formData.append('file', file)
    const { data } = await api.post('/api/export/locations/csv', formData)
    return data
  },

  importFullJson: async (file: File): Promise<ImportResult> => {
    const formData = new FormData()
    formData.append('file', file)
    const { data } = await api.post('/api/export/full/json', formData)
    return data
  },

  importLocationsStructure: async (file: File): Promise<ImportResult> => {
    const formData = new FormData()
    formData.append('file', file)
    const { data } = await api.post('/api/export/locations/structure', formData)
    return data
  },
}

function getFilenameFromResponse(response: { headers: Record<string, unknown> }): string | null {
  const contentDisposition = response.headers['content-disposition'] as string | undefined
  if (contentDisposition) {
    const match = contentDisposition.match(/filename="?([^"]+)"?/)
    if (match) {
      return match[1]
    }
  }
  return null
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.URL.revokeObjectURL(url)
}

export default api
