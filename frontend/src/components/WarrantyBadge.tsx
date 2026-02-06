import { Shield, ShieldAlert, ShieldCheck, ShieldX } from 'lucide-react'
import { format, differenceInDays } from 'date-fns'
import { de } from 'date-fns/locale'

interface WarrantyBadgeProps {
  warrantyEndDate?: number
  compact?: boolean
}

export default function WarrantyBadge({ warrantyEndDate, compact = false }: WarrantyBadgeProps) {
  if (!warrantyEndDate) return null

  const now = Date.now()
  const daysRemaining = differenceInDays(warrantyEndDate, now)
  const isExpired = daysRemaining < 0
  const isExpiringSoon = daysRemaining >= 0 && daysRemaining <= 30
  const isExpiring = daysRemaining >= 0 && daysRemaining <= 90

  const getStatusConfig = () => {
    if (isExpired) {
      return {
        icon: ShieldX,
        label: 'Abgelaufen',
        bgClass: 'bg-red-50 border-red-200',
        textClass: 'text-red-700',
        iconClass: 'text-red-500',
      }
    }
    if (isExpiringSoon) {
      return {
        icon: ShieldAlert,
        label: `${daysRemaining} Tage`,
        bgClass: 'bg-amber-50 border-amber-200',
        textClass: 'text-amber-700',
        iconClass: 'text-amber-500',
      }
    }
    if (isExpiring) {
      return {
        icon: Shield,
        label: `${daysRemaining} Tage`,
        bgClass: 'bg-yellow-50 border-yellow-200',
        textClass: 'text-yellow-700',
        iconClass: 'text-yellow-500',
      }
    }
    return {
      icon: ShieldCheck,
      label: 'Aktiv',
      bgClass: 'bg-green-50 border-green-200',
      textClass: 'text-green-700',
      iconClass: 'text-green-500',
    }
  }

  const config = getStatusConfig()
  const Icon = config.icon

  if (compact) {
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${config.bgClass} ${config.textClass}`}
        title={`Garantie bis ${format(new Date(warrantyEndDate), 'dd.MM.yyyy', { locale: de })}`}
      >
        <Icon className={`w-3 h-3 ${config.iconClass}`} />
        {config.label}
      </span>
    )
  }

  return (
    <div className={`flex items-center gap-3 p-3 rounded-lg border ${config.bgClass}`}>
      <Icon className={`w-5 h-5 ${config.iconClass}`} />
      <div className="flex-1 min-w-0">
        <div className={`text-sm font-medium ${config.textClass}`}>
          Garantie: {config.label}
        </div>
        <div className="text-xs text-gray-500">
          bis {format(new Date(warrantyEndDate), 'dd. MMMM yyyy', { locale: de })}
        </div>
      </div>
    </div>
  )
}
