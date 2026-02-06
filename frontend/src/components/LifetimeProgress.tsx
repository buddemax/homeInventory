import { useMemo } from 'react'
import { Clock } from 'lucide-react'

interface LifetimeProgressProps {
  purchaseDate?: number
  expectedLifetimeYears?: number
  showLabel?: boolean
  compact?: boolean
}

export default function LifetimeProgress({
  purchaseDate,
  expectedLifetimeYears,
  showLabel = true,
  compact = false,
}: LifetimeProgressProps) {
  const progress = useMemo(() => {
    if (!purchaseDate || !expectedLifetimeYears) return null

    const lifetimeMs = expectedLifetimeYears * 365.25 * 24 * 60 * 60 * 1000
    const ageMs = Date.now() - purchaseDate
    const percentUsed = Math.min(100, Math.max(0, (ageMs / lifetimeMs) * 100))
    const remainingYears = Math.max(0, expectedLifetimeYears - ageMs / (365.25 * 24 * 60 * 60 * 1000))

    return {
      percentUsed: Math.round(percentUsed),
      remainingYears: Math.round(remainingYears * 10) / 10,
      color: (percentUsed >= 90 ? 'danger' : percentUsed >= 70 ? 'warning' : 'success') as 'danger' | 'warning' | 'success',
    }
  }, [purchaseDate, expectedLifetimeYears])

  if (!progress) return null

  const colorClasses = {
    success: {
      bar: 'bg-green-500',
      text: 'text-green-600',
      bg: 'bg-green-50',
    },
    warning: {
      bar: 'bg-amber-500',
      text: 'text-amber-600',
      bg: 'bg-amber-50',
    },
    danger: {
      bar: 'bg-red-500',
      text: 'text-red-600',
      bg: 'bg-red-50',
    },
  }

  const colors = colorClasses[progress.color]

  if (compact) {
    return (
      <div className="flex items-center gap-2">
        <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div
            className={`h-full ${colors.bar} transition-all duration-300`}
            style={{ width: `${progress.percentUsed}%` }}
          />
        </div>
        <span className={`text-xs ${colors.text} whitespace-nowrap`}>
          {progress.remainingYears}J
        </span>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      {showLabel && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-gray-500 flex items-center gap-1.5">
            <Clock className="w-4 h-4" />
            Lebensdauer
          </span>
          <span className={`font-medium ${colors.text}`}>
            {progress.remainingYears > 0
              ? `${progress.remainingYears} Jahre verbleibend`
              : 'Lebensende erreicht'}
          </span>
        </div>
      )}
      <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
        <div
          className={`h-full ${colors.bar} transition-all duration-300`}
          style={{ width: `${progress.percentUsed}%` }}
        />
      </div>
      <div className="flex justify-between text-xs text-gray-400">
        <span>Kauf</span>
        <span>{progress.percentUsed}% genutzt</span>
        <span>{expectedLifetimeYears}J</span>
      </div>
    </div>
  )
}
