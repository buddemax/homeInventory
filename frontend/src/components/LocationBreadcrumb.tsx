import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ChevronRight, MapPin } from 'lucide-react'
import { locationsApi } from '../api/client'

interface LocationBreadcrumbProps {
  locationId: string
  showIcon?: boolean
  linkToLocations?: boolean
}

export default function LocationBreadcrumb({
  locationId,
  showIcon = true,
  linkToLocations = true,
}: LocationBreadcrumbProps) {
  const { data: path, isLoading } = useQuery({
    queryKey: ['location-path', locationId],
    queryFn: () => locationsApi.getPath(locationId),
    enabled: !!locationId,
  })

  if (isLoading) {
    return (
      <span className="text-gray-400 text-sm">Laden...</span>
    )
  }

  if (!path || path.length === 0) {
    return (
      <span className="text-gray-500 flex items-center gap-1">
        {showIcon && <MapPin className="w-4 h-4 text-gray-400" />}
        Nicht zugewiesen
      </span>
    )
  }

  return (
    <nav className="flex items-center gap-1 text-sm flex-wrap">
      {showIcon && <MapPin className="w-4 h-4 text-gray-400 flex-shrink-0" />}
      {path.map((loc, index) => (
        <span key={loc._id} className="flex items-center">
          {index > 0 && <ChevronRight className="w-3 h-3 text-gray-400 mx-1" />}
          {linkToLocations ? (
            <Link
              to={`/locations?highlight=${loc._id}`}
              className="text-primary-600 hover:text-primary-700 hover:underline"
            >
              {loc.name}
            </Link>
          ) : (
            <span className="text-gray-700">{loc.name}</span>
          )}
        </span>
      ))}
    </nav>
  )
}
