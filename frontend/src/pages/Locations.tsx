import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { Plus, Edit, Trash2, ChevronRight, ChevronDown, Building2, Layers, Home, Grid3X3, Box, X, Package } from 'lucide-react'
import { locationsApi, itemsApi } from '../api/client'
import type { LocationTree, Location } from '../types'

type LocationType = 'building' | 'floor' | 'room' | 'area' | 'storage'

const typeIcons: Record<LocationType, React.ComponentType<{ className?: string }>> = {
  building: Building2,
  floor: Layers,
  room: Home,
  area: Grid3X3,
  storage: Box,
}

const typeLabels: Record<LocationType, string> = {
  building: 'Gebäude',
  floor: 'Etage',
  room: 'Raum',
  area: 'Bereich',
  storage: 'Lagerort',
}

const typeColors: Record<LocationType, { bg: string; text: string }> = {
  building: { bg: 'bg-primary-100', text: 'text-primary-600' },
  floor: { bg: 'bg-success-100', text: 'text-success-600' },
  room: { bg: 'bg-warning-100', text: 'text-warning-600' },
  area: { bg: 'bg-purple-100', text: 'text-purple-600' },
  storage: { bg: 'bg-surface-100', text: 'text-surface-600' },
}

const typeHierarchy: LocationType[] = ['building', 'floor', 'room', 'area', 'storage']

function LocationNode({
  location,
  level = 0,
  onEdit,
  onDelete,
  onAddChild,
  itemCounts,
}: {
  location: LocationTree
  level?: number
  onEdit: (loc: Location) => void
  onDelete: (id: string) => void
  onAddChild: (parentId: string, parentType: LocationType) => void
  itemCounts: Record<string, number>
}) {
  const [expanded, setExpanded] = useState(true)
  const Icon = typeIcons[location.type as LocationType] || Box
  const colors = typeColors[location.type as LocationType] || typeColors.storage
  const hasChildren = location.children && location.children.length > 0
  const itemCount = itemCounts[location._id] || 0

  return (
    <div>
      <div
        className="tree-node group"
        style={{ paddingLeft: `${level * 24 + 12}px` }}
      >
        {hasChildren ? (
          <button
            onClick={() => setExpanded(!expanded)}
            className="p-1 text-surface-400 hover:text-surface-600 transition-colors"
          >
            {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
        ) : (
          <span className="w-6" />
        )}
        <div className={`tree-node-icon ${colors.bg}`}>
          <Icon className={`w-4 h-4 ${colors.text}`} />
        </div>
        <span className="flex-1 font-medium text-surface-800">{location.name}</span>
        {itemCount > 0 && (
          <span className="badge badge-primary">
            <Package className="w-3 h-3" />
            {itemCount}
          </span>
        )}
        <span className="badge badge-neutral text-xs">
          {typeLabels[location.type as LocationType] || location.type}
        </span>
        <div className="opacity-0 group-hover:opacity-100 flex gap-1 transition-opacity">
          <button
            onClick={() => onAddChild(location._id, location.type as LocationType)}
            className="btn btn-ghost btn-icon-sm"
            title="Unterstandort hinzufügen"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            onClick={() => onEdit(location)}
            className="btn btn-ghost btn-icon-sm"
            title="Bearbeiten"
          >
            <Edit className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              if (confirm(`${location.name} wirklich löschen?`)) {
                onDelete(location._id)
              }
            }}
            className="btn btn-ghost btn-icon-sm text-danger-600 hover:bg-danger-50"
            title="Löschen"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
      {expanded && hasChildren && (
        <div>
          {location.children.map((child) => (
            <LocationNode
              key={child._id}
              location={child}
              level={level + 1}
              onEdit={onEdit}
              onDelete={onDelete}
              onAddChild={onAddChild}
              itemCounts={itemCounts}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export default function Locations() {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [showModal, setShowModal] = useState(false)
  const [editingLocation, setEditingLocation] = useState<Location | null>(null)
  const [parentId, setParentId] = useState<string | null>(null)
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    type: 'building' as LocationType,
  })

  useEffect(() => {
    const action = searchParams.get('action')
    if (action === 'create') {
      openCreateModal(null, null)
      searchParams.delete('action')
      setSearchParams(searchParams, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const { data: tree, isLoading } = useQuery({
    queryKey: ['locations-tree'],
    queryFn: locationsApi.getTree,
  })

  const { data: flatLocations } = useQuery({
    queryKey: ['locations'],
    queryFn: locationsApi.list,
  })

  const { data: items } = useQuery({
    queryKey: ['items'],
    queryFn: () => itemsApi.list(),
  })

  const itemCounts = items?.reduce((acc, item) => {
    if (item.location_id) {
      acc[item.location_id] = (acc[item.location_id] || 0) + 1
    }
    return acc
  }, {} as Record<string, number>) || {}

  const createMutation = useMutation({
    mutationFn: (data: { name: string; description?: string; parent_id?: string; type: LocationType }) =>
      locationsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['locations-tree'] })
      queryClient.invalidateQueries({ queryKey: ['locations'] })
      closeModal()
    },
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Location> }) =>
      locationsApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['locations-tree'] })
      queryClient.invalidateQueries({ queryKey: ['locations'] })
      closeModal()
    },
  })

  const deleteMutation = useMutation({
    mutationFn: locationsApi.delete,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['locations-tree'] })
      queryClient.invalidateQueries({ queryKey: ['locations'] })
    },
    onError: (error: Error) => {
      alert(error.message)
    },
  })

  const closeModal = () => {
    setShowModal(false)
    setEditingLocation(null)
    setParentId(null)
    setFormData({ name: '', description: '', type: 'building' })
  }

  const getNextType = (parentType: LocationType | null): LocationType => {
    if (!parentType) return 'building'
    const currentIndex = typeHierarchy.indexOf(parentType)
    if (currentIndex === -1 || currentIndex >= typeHierarchy.length - 1) {
      return 'storage'
    }
    return typeHierarchy[currentIndex + 1]
  }

  const openCreateModal = (parentId: string | null = null, parentType: LocationType | null = null) => {
    setEditingLocation(null)
    setParentId(parentId)
    setFormData({ name: '', description: '', type: getNextType(parentType) })
    setShowModal(true)
  }

  const openEditModal = (location: Location) => {
    setEditingLocation(location)
    setParentId(location.parent_id || null)
    setFormData({
      name: location.name,
      description: location.description || '',
      type: location.type,
    })
    setShowModal(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    if (editingLocation) {
      updateMutation.mutate({
        id: editingLocation._id,
        data: {
          name: formData.name,
          description: formData.description || undefined,
          type: formData.type,
        },
      })
    } else {
      createMutation.mutate({
        name: formData.name,
        description: formData.description || undefined,
        parent_id: parentId || undefined,
        type: formData.type,
      })
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="spinner w-8 h-8"></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Standorte</h1>
          <p className="text-surface-500 mt-1">Organisiere deine Lagerorte</p>
        </div>
        <button
          onClick={() => openCreateModal(null, null)}
          className="btn btn-primary"
        >
          <Plus className="w-4 h-4 mr-2" />
          Neuer Standort
        </button>
      </div>

      {/* Location Tree */}
      <div className="card">
        {tree && tree.length > 0 ? (
          <div className="divide-y divide-surface-100">
            {tree.map((location) => (
              <LocationNode
                key={location._id}
                location={location}
                onEdit={openEditModal}
                onDelete={(id) => deleteMutation.mutate(id)}
                onAddChild={(parentId, parentType) => openCreateModal(parentId, parentType)}
                itemCounts={itemCounts}
              />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <Building2 className="empty-state-icon" />
            <p className="empty-state-title">Keine Standorte vorhanden</p>
            <p className="empty-state-description">
              Beginne mit einem Gebäude und füge dann Etagen, Räume, Bereiche und Lagerorte hinzu.
            </p>
            <button
              onClick={() => openCreateModal(null, null)}
              className="btn btn-primary mt-4"
            >
              <Plus className="w-4 h-4 mr-2" />
              Erstes Gebäude erstellen
            </button>
          </div>
        )}
      </div>

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2 className="text-lg font-semibold text-surface-900">
                {editingLocation ? 'Standort bearbeiten' : 'Neuer Standort'}
              </h2>
              <button onClick={closeModal} className="btn btn-ghost btn-icon-sm">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="modal-body space-y-4">
                {parentId && flatLocations && (
                  <div className="p-3 bg-surface-50 rounded-xl">
                    <p className="text-sm text-surface-500">
                      Übergeordnet: <span className="font-medium text-surface-700">{flatLocations.find((l) => l._id === parentId)?.name}</span>
                    </p>
                  </div>
                )}

                <div>
                  <label className="label">Name *</label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="input"
                    required
                  />
                </div>
                <div>
                  <label className="label">Beschreibung</label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="input"
                    rows={2}
                  />
                </div>
                <div>
                  <label className="label">Typ</label>
                  <select
                    value={formData.type}
                    onChange={(e) => setFormData({ ...formData, type: e.target.value as LocationType })}
                    className="input"
                  >
                    <option value="building">Gebäude</option>
                    <option value="floor">Etage</option>
                    <option value="room">Raum</option>
                    <option value="area">Bereich</option>
                    <option value="storage">Lagerort</option>
                  </select>
                  <p className="text-xs text-surface-400 mt-2">
                    Hierarchie: Gebäude → Etage → Raum → Bereich → Lagerort
                  </p>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" onClick={closeModal} className="btn btn-secondary">
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={createMutation.isPending || updateMutation.isPending}
                >
                  {createMutation.isPending || updateMutation.isPending ? 'Speichern...' : 'Speichern'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
