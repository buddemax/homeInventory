import { useState } from 'react'
import { ChevronRight, ChevronDown, Building2, Layers, Home, Grid3X3, Box } from 'lucide-react'
import type { LocationTree as LocationTreeType } from '../types'

type LocationType = 'building' | 'floor' | 'room' | 'area' | 'storage'

const typeIcons: Record<LocationType, React.ComponentType<{ className?: string }>> = {
  building: Building2,
  floor: Layers,
  room: Home,
  area: Grid3X3,
  storage: Box,
}

const typeColors: Record<LocationType, { bg: string; text: string }> = {
  building: { bg: 'bg-primary-100', text: 'text-primary-600' },
  floor: { bg: 'bg-success-100', text: 'text-success-600' },
  room: { bg: 'bg-warning-100', text: 'text-warning-600' },
  area: { bg: 'bg-purple-100', text: 'text-purple-600' },
  storage: { bg: 'bg-surface-100', text: 'text-surface-600' },
}

interface LocationTreeProps {
  locations: LocationTreeType[]
  selectedId?: string
  onSelect?: (id: string) => void
}

function LocationNode({
  location,
  level = 0,
  selectedId,
  onSelect,
}: {
  location: LocationTreeType
  level?: number
  selectedId?: string
  onSelect?: (id: string) => void
}) {
  const [expanded, setExpanded] = useState(true)
  const Icon = typeIcons[location.type as LocationType] || Box
  const colors = typeColors[location.type as LocationType] || typeColors.storage
  const hasChildren = location.children && location.children.length > 0
  const isSelected = selectedId === location._id

  return (
    <div>
      <div
        className={`tree-node cursor-pointer ${
          isSelected ? 'bg-primary-50 ring-1 ring-primary-200' : ''
        }`}
        style={{ paddingLeft: `${level * 20 + 12}px` }}
        onClick={() => onSelect?.(location._id)}
      >
        {hasChildren ? (
          <button
            onClick={(e) => {
              e.stopPropagation()
              setExpanded(!expanded)
            }}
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
        <span className={`flex-1 truncate ${isSelected ? 'text-primary-700 font-medium' : 'text-surface-700'}`}>
          {location.name}
        </span>
      </div>
      {expanded && hasChildren && (
        <div>
          {location.children.map((child) => (
            <LocationNode
              key={child._id}
              location={child}
              level={level + 1}
              selectedId={selectedId}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export default function LocationTree({ locations, selectedId, onSelect }: LocationTreeProps) {
  if (!locations || locations.length === 0) {
    return (
      <div className="empty-state py-8">
        <Building2 className="w-12 h-12 text-surface-300 mx-auto mb-3" />
        <p className="text-surface-500">Keine Standorte vorhanden</p>
      </div>
    )
  }

  return (
    <div className="space-y-1">
      {locations.map((location) => (
        <LocationNode
          key={location._id}
          location={location}
          selectedId={selectedId}
          onSelect={onSelect}
        />
      ))}
    </div>
  )
}
