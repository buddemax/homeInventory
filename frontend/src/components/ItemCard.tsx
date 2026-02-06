import { useState } from 'react'
import { Link } from 'react-router-dom'
import { MapPin, Clock, QrCode, Tag, Trash2 } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { de } from 'date-fns/locale'
import type { Item } from '../types'
import { locationsApi, checkInOutApi } from '../api/client'
import WarrantyBadge from './WarrantyBadge'
import LifetimeProgress from './LifetimeProgress'

interface ItemCardProps {
  item: Item
  onDelete?: (id: string) => void
}

export default function ItemCard({ item, onDelete }: ItemCardProps) {
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  const { data: locations } = useQuery({
    queryKey: ['locations'],
    queryFn: locationsApi.list,
  })

  const { data: status } = useQuery({
    queryKey: ['item-status', item._id],
    queryFn: () => checkInOutApi.getStatus(item._id),
  })

  const location = locations?.find((l) => l._id === item.location_id)

  const handleDeleteClick = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setShowDeleteConfirm(true)
  }

  const handleConfirmDelete = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    onDelete?.(item._id)
    setShowDeleteConfirm(false)
  }

  const handleCancelDelete = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setShowDeleteConfirm(false)
  }

  return (
    <Link
      to={`/items/${item._id}`}
      className="card-interactive block group relative"
    >
      {/* Delete Button */}
      {onDelete && (
        <button
          onClick={handleDeleteClick}
          className="absolute top-3 right-3 p-1.5 rounded-lg bg-surface-100 text-surface-400 opacity-0 group-hover:opacity-100 hover:bg-red-100 hover:text-red-600 transition-all z-10"
          title="Löschen"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      )}

      {/* Delete Confirmation Overlay */}
      {showDeleteConfirm && (
        <div className="absolute inset-0 bg-white/95 rounded-xl flex flex-col items-center justify-center gap-3 z-20 p-4">
          <p className="text-sm text-surface-700 text-center font-medium">
            "{item.name}" löschen?
          </p>
          <div className="flex gap-2">
            <button
              onClick={handleCancelDelete}
              className="btn btn-secondary btn-sm"
            >
              Abbrechen
            </button>
            <button
              onClick={handleConfirmDelete}
              className="btn btn-sm bg-red-600 hover:bg-red-700 text-white"
            >
              Löschen
            </button>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-surface-900 truncate group-hover:text-primary-600 transition-colors">
            {item.name}
          </h3>
          {item.description && (
            <p className="text-sm text-surface-500 line-clamp-2 mt-1">
              {item.description}
            </p>
          )}
        </div>
        <span className={`badge flex-shrink-0 ${
          status?.status === 'checked_out'
            ? 'badge-warning'
            : 'badge-success'
        }`}>
          {status?.status === 'checked_out' ? 'Ausgecheckt' : 'Verfügbar'}
        </span>
      </div>

      {/* Tags */}
      {item.tags && item.tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {item.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="badge badge-primary"
            >
              <Tag className="w-3 h-3" />
              {tag}
            </span>
          ))}
          {item.tags.length > 3 && (
            <span className="badge badge-neutral">
              +{item.tags.length - 3}
            </span>
          )}
        </div>
      )}

      {/* Metadata */}
      <div className="mt-4 pt-4 border-t border-surface-100 flex flex-wrap gap-4 text-sm text-surface-500">
        {location && (
          <div className="flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-surface-400" />
            <span>{location.name}</span>
          </div>
        )}
        {item.usage_count > 0 && (
          <div className="flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-surface-400" />
            <span>{item.usage_count}x verwendet</span>
          </div>
        )}
        {item.qr_code && (
          <div className="flex items-center gap-1.5">
            <QrCode className="w-4 h-4 text-surface-400" />
            <span className="sr-only">Hat QR-Code</span>
          </div>
        )}
      </div>

      {/* Warranty & Lifetime Indicators */}
      {(item.warranty_end_date || (item.expected_lifetime_years && item.purchase_date)) && (
        <div className="mt-3 pt-3 border-t border-surface-100 space-y-2">
          {item.warranty_end_date && (
            <WarrantyBadge warrantyEndDate={item.warranty_end_date} compact />
          )}
          {item.expected_lifetime_years && item.purchase_date && (
            <LifetimeProgress
              purchaseDate={item.purchase_date}
              expectedLifetimeYears={item.expected_lifetime_years}
              showLabel={false}
              compact
            />
          )}
        </div>
      )}

      {/* Last used */}
      {item.last_used_at && (
        <p className="text-xs text-surface-400 mt-3">
          Zuletzt: {format(new Date(item.last_used_at), 'dd.MM.yyyy', { locale: de })}
        </p>
      )}
    </Link>
  )
}
