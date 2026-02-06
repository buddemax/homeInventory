import { useState, useMemo, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { Plus, Search, Mic, QrCode, Package, X, Filter, SortAsc, Tag, Camera, Calendar, History } from 'lucide-react'
import { itemsApi, locationsApi, checkInOutApi } from '../api/client'
import type { VoiceProcessResult } from '../types'
import ItemCard from '../components/ItemCard'
import QRScanner from '../components/QRScanner'
import VoiceInput from '../components/VoiceInput'
import ImageAnalysisModal from '../components/ImageAnalysisModal'
import { useDebounce } from '../hooks/useDebounce'

type SortOption = 'name' | 'usage' | 'recent' | 'created'
type StatusFilter = 'all' | 'available' | 'checked_out'
type UsageTimeFilter = 'all' | 'today' | 'week' | 'month' | 'quarter' | 'year'

export default function Items() {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [search, setSearch] = useState(searchParams.get('search') || '')
  const [locationFilter, setLocationFilter] = useState<string>('')
  const [tagFilter, setTagFilter] = useState<string>('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [usageTimeFilter, setUsageTimeFilter] = useState<UsageTimeFilter>('all')
  const [minUsageCount, setMinUsageCount] = useState<number | ''>('')
  const [sortBy, setSortBy] = useState<SortOption>('name')
  const [showFilters, setShowFilters] = useState(false)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showQRScanner, setShowQRScanner] = useState(false)
  const [showVoiceInput, setShowVoiceInput] = useState(false)
  const [showImageAnalysis, setShowImageAnalysis] = useState(false)
  const [newItem, setNewItem] = useState({ name: '', description: '', location_id: '', barcode: '', tags: '' })

  // Calculate used_after timestamp based on usageTimeFilter
  const usedAfterTimestamp = useMemo(() => {
    if (usageTimeFilter === 'all') return undefined
    const now = Date.now()
    const dayMs = 24 * 60 * 60 * 1000
    switch (usageTimeFilter) {
      case 'today':
        return now - dayMs
      case 'week':
        return now - 7 * dayMs
      case 'month':
        return now - 30 * dayMs
      case 'quarter':
        return now - 90 * dayMs
      case 'year':
        return now - 365 * dayMs
      default:
        return undefined
    }
  }, [usageTimeFilter])

  const useContextSearch = usageTimeFilter !== 'all' || (minUsageCount !== '' && minUsageCount > 0)

  const debouncedSearch = useDebounce(search, 300)

  useEffect(() => {
    const action = searchParams.get('action')
    if (action === 'create') {
      setShowCreateModal(true)
      searchParams.delete('action')
      setSearchParams(searchParams, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const { data: items, isLoading } = useQuery({
    queryKey: ['items', locationFilter, debouncedSearch, usedAfterTimestamp, minUsageCount, useContextSearch],
    queryFn: () => {
      if (useContextSearch) {
        return itemsApi.searchWithContext({
          query: debouncedSearch || undefined,
          location_id: locationFilter || undefined,
          used_after: usedAfterTimestamp,
          min_usage_count: minUsageCount !== '' ? minUsageCount : undefined,
          include_history: true,
        })
      }
      return itemsApi.list({
        location_id: locationFilter || undefined,
        search: debouncedSearch || undefined,
      })
    },
  })

  const { data: locations } = useQuery({
    queryKey: ['locations'],
    queryFn: locationsApi.list,
  })

  const { data: itemStatuses } = useQuery({
    queryKey: ['item-statuses', items?.map(i => i._id).join(',')],
    queryFn: async () => {
      if (!items || items.length === 0) return {}
      const statuses: Record<string, string> = {}
      await Promise.all(
        items.map(async (item) => {
          try {
            const status = await checkInOutApi.getStatus(item._id)
            statuses[item._id] = status.status
          } catch {
            statuses[item._id] = 'available'
          }
        })
      )
      return statuses
    },
    enabled: !!items && items.length > 0 && statusFilter !== 'all',
  })

  const createMutation = useMutation({
    mutationFn: (data: typeof newItem) => itemsApi.create({
      name: data.name,
      description: data.description || undefined,
      location_id: data.location_id || undefined,
      barcode: data.barcode || undefined,
      tags: data.tags ? data.tags.split(',').map(t => t.trim()).filter(Boolean) : undefined,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['items'] })
      setShowCreateModal(false)
      setNewItem({ name: '', description: '', location_id: '', barcode: '', tags: '' })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => itemsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['items'] })
      queryClient.invalidateQueries({ queryKey: ['stats'] })
    },
  })

  const allTags = useMemo(() => {
    if (!items) return []
    const tagSet = new Set<string>()
    items.forEach((item) => {
      item.tags?.forEach((tag) => tagSet.add(tag))
    })
    return Array.from(tagSet).sort()
  }, [items])

  const filteredAndSortedItems = useMemo(() => {
    if (!items) return []

    let result = [...items]

    if (tagFilter) {
      result = result.filter((item) => item.tags?.includes(tagFilter))
    }

    if (statusFilter !== 'all' && itemStatuses) {
      result = result.filter((item) => {
        const status = itemStatuses[item._id] || 'available'
        if (statusFilter === 'available') return status === 'available'
        if (statusFilter === 'checked_out') return status === 'checked_out'
        return true
      })
    }

    result.sort((a, b) => {
      switch (sortBy) {
        case 'name':
          return a.name.localeCompare(b.name)
        case 'usage':
          return (b.usage_count || 0) - (a.usage_count || 0)
        case 'recent':
          return (b.last_used_at || 0) - (a.last_used_at || 0)
        case 'created':
          return (b.created_at || 0) - (a.created_at || 0)
        default:
          return 0
      }
    })

    return result
  }, [items, tagFilter, statusFilter, itemStatuses, sortBy])

  const handleVoiceResult = (result: VoiceProcessResult) => {
    const { extraction, action_result } = result

    if (action_result?.action_executed === 'created' || action_result?.action_executed === 'moved') {
      queryClient.invalidateQueries({ queryKey: ['items'] })
      queryClient.invalidateQueries({ queryKey: ['locations'] })
    }

    if (extraction.action === 'find' && extraction.item_name) {
      setSearch(extraction.item_name)
    }

    if (extraction.action === 'create' && extraction.item_name && action_result?.action_executed !== 'created') {
      setNewItem({
        name: extraction.item_name,
        description: extraction.description || '',
        location_id: extraction.location_id || '',
        barcode: '',
        tags: '',
      })
      setShowVoiceInput(false)
      setShowCreateModal(true)
    }
  }

  const handleQRScan = async (code: string) => {
    const result = await itemsApi.scan(code)
    if (result.found && result.item) {
      window.location.href = `/items/${result.item._id}`
    } else {
      alert('Artikel nicht gefunden')
    }
    setShowQRScanner(false)
  }

  const clearFilters = () => {
    setSearch('')
    setLocationFilter('')
    setTagFilter('')
    setStatusFilter('all')
    setUsageTimeFilter('all')
    setMinUsageCount('')
    setSortBy('name')
  }

  const hasActiveFilters = search || locationFilter || tagFilter || statusFilter !== 'all' || usageTimeFilter !== 'all' || (minUsageCount !== '' && minUsageCount > 0) || sortBy !== 'name'

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Artikel</h1>
          <p className="text-surface-500 mt-1">Verwalte dein Inventar</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowQRScanner(true)}
            className="btn btn-secondary"
          >
            <QrCode className="w-4 h-4" />
            <span className="hidden sm:inline ml-2">Scannen</span>
          </button>
          <button
            onClick={() => setShowVoiceInput(true)}
            className="btn btn-secondary"
          >
            <Mic className="w-4 h-4" />
            <span className="hidden sm:inline ml-2">Sprache</span>
          </button>
          <button
            onClick={() => setShowImageAnalysis(true)}
            className="btn btn-secondary"
          >
            <Camera className="w-4 h-4" />
            <span className="hidden sm:inline ml-2">Foto-Scan</span>
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="btn btn-primary"
          >
            <Plus className="w-4 h-4" />
            <span className="ml-2">Neu</span>
          </button>
        </div>
      </div>

      {/* Search and Filter Bar */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-surface-400" />
            <input
              type="text"
              placeholder="Artikel suchen..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input pl-12 pr-10"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-4 top-1/2 transform -translate-y-1/2 text-surface-400 hover:text-surface-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`btn ${showFilters ? 'btn-primary' : 'btn-secondary'}`}
          >
            <Filter className="w-4 h-4" />
            <span className="ml-2">Filter</span>
            {hasActiveFilters && (
              <span className="w-2 h-2 bg-primary-500 rounded-full ml-2"></span>
            )}
          </button>
        </div>

        {/* Expanded Filters */}
        {showFilters && (
          <div className="card bg-surface-50 border-surface-200 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="label">Standort</label>
                <select
                  value={locationFilter}
                  onChange={(e) => setLocationFilter(e.target.value)}
                  className="input"
                >
                  <option value="">Alle Standorte</option>
                  {locations?.map((loc) => (
                    <option key={loc._id} value={loc._id}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label flex items-center gap-1">
                  <Tag className="w-3 h-3" />
                  Tag
                </label>
                <select
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value)}
                  className="input"
                >
                  <option value="">Alle Tags</option>
                  {allTags.map((tag) => (
                    <option key={tag} value={tag}>
                      {tag}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Status</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                  className="input"
                >
                  <option value="all">Alle</option>
                  <option value="available">Verfügbar</option>
                  <option value="checked_out">Ausgecheckt</option>
                </select>
              </div>
            </div>

            {/* Context-Aware Search Section */}
            <div className="pt-3 border-t border-surface-200">
              <p className="text-sm font-medium text-surface-700 mb-3 flex items-center gap-2">
                <History className="w-4 h-4" />
                Kontext-Suche (Nutzungshistorie)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="label flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    Zuletzt verwendet
                  </label>
                  <select
                    value={usageTimeFilter}
                    onChange={(e) => setUsageTimeFilter(e.target.value as UsageTimeFilter)}
                    className="input"
                  >
                    <option value="all">Beliebig</option>
                    <option value="today">Heute</option>
                    <option value="week">Letzte Woche</option>
                    <option value="month">Letzter Monat</option>
                    <option value="quarter">Letztes Quartal</option>
                    <option value="year">Letztes Jahr</option>
                  </select>
                </div>
                <div>
                  <label className="label">Mind. Nutzungen</label>
                  <input
                    type="number"
                    min="0"
                    value={minUsageCount}
                    onChange={(e) => setMinUsageCount(e.target.value === '' ? '' : parseInt(e.target.value))}
                    placeholder="z.B. 5"
                    className="input"
                  />
                </div>
                <div>
                  <label className="label">Sortierung</label>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className="input"
                  >
                    <option value="name">Name (A-Z)</option>
                    <option value="usage">Meistgenutzt</option>
                    <option value="recent">Zuletzt verwendet</option>
                    <option value="created">Neueste zuerst</option>
                  </select>
                </div>
              </div>
            </div>

            {hasActiveFilters && (
              <div className="flex justify-end">
                <button
                  onClick={clearFilters}
                  className="text-sm text-primary-600 hover:text-primary-700 font-medium"
                >
                  Filter zurücksetzen
                </button>
              </div>
            )}
          </div>
        )}

        {/* Active Filter Chips */}
        {hasActiveFilters && !showFilters && (
          <div className="flex flex-wrap gap-2">
            {search && (
              <span className="badge badge-primary">
                Suche: {search}
                <button onClick={() => setSearch('')} className="ml-1 hover:text-primary-900">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {locationFilter && (
              <span className="badge badge-primary">
                Standort: {locations?.find(l => l._id === locationFilter)?.name}
                <button onClick={() => setLocationFilter('')} className="ml-1 hover:text-primary-900">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {tagFilter && (
              <span className="badge badge-primary">
                <Tag className="w-3 h-3" />
                {tagFilter}
                <button onClick={() => setTagFilter('')} className="ml-1 hover:text-primary-900">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {statusFilter !== 'all' && (
              <span className="badge badge-primary">
                Status: {statusFilter === 'available' ? 'Verfügbar' : 'Ausgecheckt'}
                <button onClick={() => setStatusFilter('all')} className="ml-1 hover:text-primary-900">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {usageTimeFilter !== 'all' && (
              <span className="badge badge-primary">
                <Calendar className="w-3 h-3" />
                {usageTimeFilter === 'today' && 'Heute genutzt'}
                {usageTimeFilter === 'week' && 'Diese Woche'}
                {usageTimeFilter === 'month' && 'Diesen Monat'}
                {usageTimeFilter === 'quarter' && 'Dieses Quartal'}
                {usageTimeFilter === 'year' && 'Dieses Jahr'}
                <button onClick={() => setUsageTimeFilter('all')} className="ml-1 hover:text-primary-900">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {minUsageCount !== '' && minUsageCount > 0 && (
              <span className="badge badge-primary">
                <History className="w-3 h-3" />
                ≥{minUsageCount}x genutzt
                <button onClick={() => setMinUsageCount('')} className="ml-1 hover:text-primary-900">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}
            {sortBy !== 'name' && (
              <span className="badge badge-neutral">
                <SortAsc className="w-3 h-3" />
                {sortBy === 'usage' && 'Meistgenutzt'}
                {sortBy === 'recent' && 'Zuletzt verwendet'}
                {sortBy === 'created' && 'Neueste zuerst'}
              </span>
            )}
            <button
              onClick={clearFilters}
              className="text-sm text-surface-500 hover:text-surface-700 font-medium"
            >
              Alle zurücksetzen
            </button>
          </div>
        )}
      </div>

      {/* Results Count */}
      {items && (
        <p className="text-sm text-surface-500">
          {filteredAndSortedItems.length} {filteredAndSortedItems.length === 1 ? 'Artikel' : 'Artikel'} gefunden
          {hasActiveFilters && items.length !== filteredAndSortedItems.length && (
            <span className="text-surface-400"> (von {items.length} insgesamt)</span>
          )}
        </p>
      )}

      {/* Items Grid */}
      {isLoading ? (
        <div className="flex items-center justify-center h-64">
          <div className="spinner w-8 h-8"></div>
        </div>
      ) : filteredAndSortedItems.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredAndSortedItems.map((item) => (
            <ItemCard
              key={item._id}
              item={item}
              onDelete={(id) => deleteMutation.mutate(id)}
            />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <Package className="empty-state-icon" />
          <p className="empty-state-title">
            {hasActiveFilters ? 'Keine Artikel gefunden' : 'Keine Artikel vorhanden'}
          </p>
          <p className="empty-state-description">
            {hasActiveFilters
              ? 'Versuche andere Filter oder erstelle einen neuen Artikel'
              : 'Erstelle deinen ersten Artikel, um zu beginnen'
            }
          </p>
          {hasActiveFilters ? (
            <button
              onClick={clearFilters}
              className="btn btn-secondary mt-4"
            >
              Filter zurücksetzen
            </button>
          ) : (
            <button
              onClick={() => setShowCreateModal(true)}
              className="btn btn-primary mt-4"
            >
              <Plus className="w-4 h-4 mr-2" />
              Ersten Artikel erstellen
            </button>
          )}
        </div>
      )}

      {/* Create Modal */}
      {showCreateModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2 className="text-lg font-semibold text-surface-900">Neuer Artikel</h2>
              <button onClick={() => setShowCreateModal(false)} className="btn btn-ghost btn-icon-sm">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                createMutation.mutate(newItem)
              }}
            >
              <div className="modal-body space-y-4">
                <div>
                  <label className="label">Name *</label>
                  <input
                    type="text"
                    value={newItem.name}
                    onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
                    className="input"
                    required
                  />
                </div>
                <div>
                  <label className="label">Beschreibung</label>
                  <textarea
                    value={newItem.description}
                    onChange={(e) => setNewItem({ ...newItem, description: e.target.value })}
                    className="input"
                    rows={3}
                  />
                </div>
                <div>
                  <label className="label">Standort</label>
                  <select
                    value={newItem.location_id}
                    onChange={(e) => setNewItem({ ...newItem, location_id: e.target.value })}
                    className="input"
                  >
                    <option value="">Kein Standort</option>
                    {locations?.map((loc) => (
                      <option key={loc._id} value={loc._id}>
                        {loc.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">Barcode (optional)</label>
                  <input
                    type="text"
                    value={newItem.barcode}
                    onChange={(e) => setNewItem({ ...newItem, barcode: e.target.value })}
                    className="input"
                    placeholder="z.B. EAN-13, EAN-8, Code 128"
                  />
                </div>
                <div>
                  <label className="label flex items-center gap-1">
                    <Tag className="w-4 h-4" />
                    Tags (optional)
                  </label>
                  <input
                    type="text"
                    value={newItem.tags}
                    onChange={(e) => setNewItem({ ...newItem, tags: e.target.value })}
                    className="input"
                    placeholder="Werkzeug, Elektro, Küche (kommagetrennt)"
                  />
                  <p className="text-xs text-surface-400 mt-1">Mehrere Tags mit Komma trennen</p>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="btn btn-secondary"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={createMutation.isPending}
                >
                  {createMutation.isPending ? 'Speichern...' : 'Erstellen'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showQRScanner && (
        <QRScanner
          onScan={handleQRScan}
          onClose={() => setShowQRScanner(false)}
        />
      )}

      {showVoiceInput && (
        <VoiceInput
          onResult={handleVoiceResult}
          onClose={() => setShowVoiceInput(false)}
        />
      )}

      {showImageAnalysis && (
        <ImageAnalysisModal
          onClose={() => setShowImageAnalysis(false)}
          onItemCreated={() => {
            queryClient.invalidateQueries({ queryKey: ['items'] })
          }}
        />
      )}
    </div>
  )
}
