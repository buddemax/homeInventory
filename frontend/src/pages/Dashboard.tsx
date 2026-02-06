import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Package, MapPin, LogOut, AlertTriangle, TrendingUp, Activity, Users, Mic, Plus, QrCode, Search, Wrench, Shield, Euro, Clock } from 'lucide-react'
import { statsApi, checkInOutApi, locationsApi, itemsApi, notificationsApi } from '../api/client'
import { format, subDays, startOfDay } from 'date-fns'
import { de } from 'date-fns/locale'
import { Link, useNavigate } from 'react-router-dom'
import VoiceInput from '../components/VoiceInput'
import QRScanner from '../components/QRScanner'
import type { VoiceProcessResult } from '../types'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend,
} from 'recharts'

const COLORS = ['#0b84f3', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899']

function StatCard({
  title,
  value,
  icon: Icon,
  color,
  bgColor,
}: {
  title: string
  value: number | string
  icon: React.ElementType
  color: string
  bgColor: string
}) {
  return (
    <div className="stat-card">
      <div className={`stat-icon-box ${bgColor}`}>
        <Icon className={`w-6 h-6 ${color}`} />
      </div>
      <div className="flex-1">
        <p className="text-sm text-surface-500 font-medium">{title}</p>
        <p className="text-3xl font-bold text-surface-900 mt-0.5">{value}</p>
      </div>
    </div>
  )
}

export default function Dashboard() {
  const navigate = useNavigate()
  const [showVoiceInput, setShowVoiceInput] = useState(false)
  const [showScanner, setShowScanner] = useState(false)
  const [reportYear, setReportYear] = useState(new Date().getFullYear())
  const [reportTag, setReportTag] = useState('')

  const handleVoiceResult = (_result: VoiceProcessResult) => {
    // Voice result processed, data refreshed on close
  }

  const { data: stats, isLoading: statsLoading, refetch: refetchStats } = useQuery({
    queryKey: ['stats'],
    queryFn: statsApi.get,
  })

  const { data: recentActivity, refetch: refetchActivity } = useQuery({
    queryKey: ['recent-activity'],
    queryFn: () => checkInOutApi.getRecentActivity(10),
  })

  const { data: locations, refetch: refetchLocations } = useQuery({
    queryKey: ['locations'],
    queryFn: locationsApi.list,
  })

  const { data: lowStockItems, refetch: refetchLowStock } = useQuery({
    queryKey: ['low-stock'],
    queryFn: itemsApi.getLowStock,
  })

  const { data: dueMaintenanceItems, refetch: refetchDueMaintenance } = useQuery({
    queryKey: ['due-maintenance'],
    queryFn: itemsApi.getDueMaintenance,
  })

  const { data: expiringWarrantyItems, refetch: refetchExpiringWarranty } = useQuery({
    queryKey: ['expiring-warranty'],
    queryFn: () => itemsApi.getExpiringWarranty(30),
  })

  const { data: totalValuation, refetch: refetchTotalValuation } = useQuery({
    queryKey: ['total-valuation'],
    queryFn: itemsApi.getTotalValuation,
  })

  const { data: spendingReport, refetch: refetchSpendingReport } = useQuery({
    queryKey: ['spending-report', reportYear, reportTag.trim().toLowerCase()],
    queryFn: () => itemsApi.getSpendingReport({
      year: reportYear,
      tag: reportTag.trim() || undefined,
    }),
  })

  const { data: endOfLifeItems, refetch: refetchEndOfLife } = useQuery({
    queryKey: ['end-of-life'],
    queryFn: () => itemsApi.getEndOfLife(90),
  })

  const { data: notifications, refetch: refetchNotifications } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationsApi.list({ limit: 5 }),
  })

  const handleVoiceClose = () => {
    setShowVoiceInput(false)
    refetchStats()
    refetchActivity()
    refetchLocations()
    refetchLowStock()
    refetchDueMaintenance()
    refetchExpiringWarranty()
    refetchTotalValuation()
    refetchSpendingReport()
    refetchEndOfLife()
    refetchNotifications()
  }

  if (statsLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="spinner w-8 h-8"></div>
      </div>
    )
  }

  const usageData = (stats?.most_used_items || []).slice(0, 5).map((item) => ({
    name: item.name.length > 15 ? item.name.substring(0, 15) + '...' : item.name,
    usage: item.usage_count || 0,
  }))

  const locationTypeData = locations ? [
    { name: 'Gebäude', value: locations.filter(l => l.type === 'building').length },
    { name: 'Etagen', value: locations.filter(l => l.type === 'floor').length },
    { name: 'Räume', value: locations.filter(l => l.type === 'room').length },
    { name: 'Bereiche', value: locations.filter(l => l.type === 'area').length },
    { name: 'Lagerorte', value: locations.filter(l => l.type === 'storage').length },
  ].filter(d => d.value > 0) : []

  const activityTrendData = Array.from({ length: 7 }, (_, i) => {
    const date = subDays(new Date(), 6 - i)
    const dayStart = startOfDay(date).getTime()
    const dayEnd = dayStart + 24 * 60 * 60 * 1000

    const dayActivities = (recentActivity || []).filter(a => {
      const ts = a.timestamp
      return ts >= dayStart && ts < dayEnd
    })

    return {
      date: format(date, 'EEE', { locale: de }),
      checkIn: dayActivities.filter(a => a.action === 'check_in').length,
      checkOut: dayActivities.filter(a => a.action === 'check_out').length,
    }
  })

  const reportYears = Array.from({ length: 8 }, (_, index) => new Date().getFullYear() - index)

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold text-surface-900">Dashboard</h1>
        <p className="text-surface-500 mt-1">Willkommen bei Home Inventory</p>
      </div>

      {/* Voice Control Card */}
      <div className="card bg-gradient-to-br from-primary-600 via-primary-600 to-primary-700 text-white border-0 shadow-soft-lg">
        <div className="flex items-center justify-between gap-6">
          <div className="flex-1">
            <h2 className="text-xl font-semibold mb-2">Sprachsteuerung</h2>
            <p className="text-primary-100 text-sm mb-3">
              Steuere dein Inventar mit Sprachbefehlen:
            </p>
            <ul className="text-primary-100 text-sm space-y-1.5">
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 bg-primary-300 rounded-full"></span>
                "Erstelle einen Artikel Bohrmaschine im Keller"
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 bg-primary-300 rounded-full"></span>
                "Suche nach Hammer"
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 bg-primary-300 rounded-full"></span>
                "Verleihe Stichsäge an Thomas"
              </li>
            </ul>
          </div>
          <button
            onClick={() => setShowVoiceInput(true)}
            className="w-20 h-20 bg-white rounded-2xl flex items-center justify-center shadow-soft-lg hover:shadow-soft-xl transition-all duration-200 hover:scale-105 active:scale-95"
          >
            <Mic className="w-10 h-10 text-primary-600" />
          </button>
        </div>
      </div>

      {/* Voice Input Modal */}
      {showVoiceInput && (
        <VoiceInput
          onResult={handleVoiceResult}
          onClose={handleVoiceClose}
        />
      )}

      {/* Notifications */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-surface-900">Benachrichtigungen</h2>
        </div>
        {notifications && notifications.length > 0 ? (
          <div className="space-y-3">
            {notifications.map((n) => (
              <div key={n._id} className="flex items-start justify-between gap-3 p-3 rounded-xl bg-surface-50 border border-surface-100">
                <div>
                  <p className="text-sm font-medium text-surface-900">{n.title}</p>
                  <p className="text-xs text-surface-500">{n.message}</p>
                </div>
                {!n.is_read && (
                  <span className="badge badge-warning">Neu</span>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-surface-500">Keine neuen Benachrichtigungen</p>
        )}
      </div>

      {/* QR Scanner Modal */}
      {showScanner && (
        <QRScanner
          onScan={(code) => {
            setShowScanner(false)
            navigate(`/items?search=${encodeURIComponent(code)}`)
          }}
          onClose={() => setShowScanner(false)}
        />
      )}

      {/* Quick Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <button
          onClick={() => setShowScanner(true)}
          className="card-hover flex flex-col items-center justify-center gap-3 py-6"
        >
          <div className="w-12 h-12 bg-primary-100 rounded-xl flex items-center justify-center">
            <QrCode className="w-6 h-6 text-primary-600" />
          </div>
          <span className="text-sm font-medium text-surface-700">QR scannen</span>
        </button>
        <Link
          to="/items?action=create"
          className="card-hover flex flex-col items-center justify-center gap-3 py-6"
        >
          <div className="w-12 h-12 bg-success-100 rounded-xl flex items-center justify-center">
            <Plus className="w-6 h-6 text-success-600" />
          </div>
          <span className="text-sm font-medium text-surface-700">Neuer Artikel</span>
        </Link>
        <Link
          to="/locations?action=create"
          className="card-hover flex flex-col items-center justify-center gap-3 py-6"
        >
          <div className="w-12 h-12 bg-primary-100 rounded-xl flex items-center justify-center">
            <MapPin className="w-6 h-6 text-primary-600" />
          </div>
          <span className="text-sm font-medium text-surface-700">Neuer Standort</span>
        </Link>
        <Link
          to="/items"
          className="card-hover flex flex-col items-center justify-center gap-3 py-6"
        >
          <div className="w-12 h-12 bg-warning-100 rounded-xl flex items-center justify-center">
            <Search className="w-6 h-6 text-warning-600" />
          </div>
          <span className="text-sm font-medium text-surface-700">Artikel suchen</span>
        </Link>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Artikel gesamt"
          value={stats?.total_items || 0}
          icon={Package}
          color="text-primary-600"
          bgColor="bg-primary-100"
        />
        <StatCard
          title="Standorte"
          value={stats?.total_locations || 0}
          icon={MapPin}
          color="text-success-600"
          bgColor="bg-success-100"
        />
        <StatCard
          title="Ausgecheckt"
          value={stats?.items_checked_out || 0}
          icon={LogOut}
          color="text-warning-600"
          bgColor="bg-warning-100"
        />
        <StatCard
          title="Aktive Leihgaben"
          value={stats?.active_loans || 0}
          icon={Users}
          color="text-purple-600"
          bgColor="bg-purple-100"
        />
      </div>

      {/* Valuation Summary */}
      {totalValuation && totalValuation.item_count > 0 && (
        <div className="card">
          <h2 className="section-header mb-4">
            <Euro className="w-5 h-5 text-primary-600" />
            Vermögenswerte
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-4 bg-surface-50 rounded-xl">
              <p className="text-xs text-surface-400 font-medium">Anschaffungswert</p>
              <p className="text-xl font-bold text-surface-900 mt-1">
                {totalValuation.total_original_value.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
              </p>
            </div>
            <div className="p-4 bg-primary-50 rounded-xl">
              <p className="text-xs text-primary-500 font-medium">Aktueller Wert</p>
              <p className="text-xl font-bold text-primary-700 mt-1">
                {totalValuation.total_current_value.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
              </p>
            </div>
            <div className="p-4 bg-surface-50 rounded-xl">
              <p className="text-xs text-surface-400 font-medium">Abschreibungen</p>
              <p className="text-xl font-bold text-danger-600 mt-1">
                -{totalValuation.total_depreciation.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
              </p>
            </div>
            <div className="p-4 bg-surface-50 rounded-xl">
              <p className="text-xs text-surface-400 font-medium">Erfasste Artikel</p>
              <p className="text-xl font-bold text-surface-900 mt-1">
                {totalValuation.item_count}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Spending Report */}
      <div className="card">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-4">
          <h2 className="section-header">
            <Euro className="w-5 h-5 text-primary-600" />
            Ausgaben-Report
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs text-surface-500">
              Jahr
              <select
                value={reportYear}
                onChange={(event) => setReportYear(Number(event.target.value))}
                className="mt-1 w-full input text-sm"
              >
                {reportYears.map((yearOption) => (
                  <option key={yearOption} value={yearOption}>
                    {yearOption}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-surface-500">
              Tag-Filter (optional)
              <input
                type="text"
                value={reportTag}
                onChange={(event) => setReportTag(event.target.value)}
                className="mt-1 w-full input text-sm"
                placeholder="z. B. Werkzeug"
              />
            </label>
          </div>
        </div>

        {spendingReport && spendingReport.item_count > 0 ? (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 bg-primary-50 rounded-xl">
                <p className="text-xs text-primary-500 font-medium">Ausgaben gesamt</p>
                <p className="text-2xl font-bold text-primary-700 mt-1">
                  {spendingReport.total_spent.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                </p>
              </div>
              <div className="p-4 bg-surface-50 rounded-xl">
                <p className="text-xs text-surface-400 font-medium">Berücksichtigte Käufe</p>
                <p className="text-2xl font-bold text-surface-900 mt-1">
                  {spendingReport.item_count}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <p className="text-sm font-semibold text-surface-700 mb-3">Monatliche Ausgaben</p>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={spendingReport.monthly_totals}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fill: '#64748b', fontSize: 12 }} />
                    <YAxis tick={{ fill: '#64748b', fontSize: 12 }} />
                    <Tooltip
                      formatter={(value: number) => [`${value.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`, 'Ausgaben']}
                      contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
                    />
                    <Bar dataKey="total" fill="#0b84f3" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div>
                <p className="text-sm font-semibold text-surface-700 mb-3">Kategorien</p>
                <div className="space-y-2">
                  {spendingReport.categories.slice(0, 6).map((category, index) => (
                    <div key={category.name} className="flex items-center justify-between p-3 rounded-xl bg-surface-50">
                      <div className="flex items-center gap-3">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: COLORS[index % COLORS.length] }}
                        ></span>
                        <span className="text-sm text-surface-700">{category.name}</span>
                      </div>
                      <span className="text-sm font-semibold text-surface-900">
                        {category.total.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="py-8 text-center">
            <p className="text-surface-500">Für den gewählten Filter liegen keine Ausgaben vor.</p>
          </div>
        )}
      </div>

      {/* Alerts */}
      {stats?.overdue_loans !== undefined && stats.overdue_loans > 0 && (
        <div className="alert alert-danger">
          <AlertTriangle className="w-5 h-5 text-danger-600 flex-shrink-0" />
          <div>
            <p className="font-medium text-danger-800">
              {stats.overdue_loans} überfällige Leihgabe{stats.overdue_loans === 1 ? '' : 'n'}
            </p>
            <Link to="/loans" className="text-sm text-danger-700 hover:text-danger-800 font-medium">
              Jetzt überprüfen
            </Link>
          </div>
        </div>
      )}

      {lowStockItems && lowStockItems.length > 0 && (
        <div className="alert alert-warning">
          <Package className="w-5 h-5 text-warning-600 flex-shrink-0" />
          <div className="flex-1">
            <p className="font-medium text-warning-800">
              {lowStockItems.length} Verbrauchsartikel mit niedrigem Bestand
            </p>
            <div className="text-sm text-warning-700 mt-1">
              {lowStockItems.slice(0, 3).map((item, index) => (
                <span key={item._id}>
                  <Link to={`/items/${item._id}`} className="hover:underline font-medium">
                    {item.name}
                  </Link>
                  {' '}({item.quantity} {item.unit || 'Stk.'})
                  {index < Math.min(lowStockItems.length - 1, 2) && ', '}
                </span>
              ))}
              {lowStockItems.length > 3 && (
                <span> und {lowStockItems.length - 3} weitere</span>
              )}
            </div>
          </div>
        </div>
      )}

      {dueMaintenanceItems && dueMaintenanceItems.length > 0 && (
        <div className="alert alert-warning">
          <Wrench className="w-5 h-5 text-warning-600 flex-shrink-0" />
          <div className="flex-1">
            <p className="font-medium text-warning-800">
              {dueMaintenanceItems.length} Artikel mit fälliger Wartung
            </p>
            <div className="text-sm text-warning-700 mt-1">
              {dueMaintenanceItems.slice(0, 3).map((item, index) => (
                <span key={item._id}>
                  <Link to={`/items/${item._id}`} className="hover:underline font-medium">
                    {item.name}
                  </Link>
                  {index < Math.min(dueMaintenanceItems.length - 1, 2) && ', '}
                </span>
              ))}
              {dueMaintenanceItems.length > 3 && (
                <span> und {dueMaintenanceItems.length - 3} weitere</span>
              )}
            </div>
          </div>
        </div>
      )}

      {expiringWarrantyItems && expiringWarrantyItems.length > 0 && (
        <div className="alert alert-warning">
          <Shield className="w-5 h-5 text-warning-600 flex-shrink-0" />
          <div className="flex-1">
            <p className="font-medium text-warning-800">
              {expiringWarrantyItems.length} Artikel mit ablaufender Garantie
            </p>
            <div className="text-sm text-warning-700 mt-1">
              {expiringWarrantyItems.slice(0, 3).map((item, index) => (
                <span key={item._id}>
                  <Link to={`/items/${item._id}`} className="hover:underline font-medium">
                    {item.name}
                  </Link>
                  {item.warranty_end_date && (
                    <span className="text-warning-600">
                      {' '}({format(new Date(item.warranty_end_date), 'dd.MM.yyyy', { locale: de })})
                    </span>
                  )}
                  {index < Math.min(expiringWarrantyItems.length - 1, 2) && ', '}
                </span>
              ))}
              {expiringWarrantyItems.length > 3 && (
                <span> und {expiringWarrantyItems.length - 3} weitere</span>
              )}
            </div>
          </div>
        </div>
      )}

      {endOfLifeItems && endOfLifeItems.length > 0 && (
        <div className="alert alert-warning">
          <Clock className="w-5 h-5 text-warning-600 flex-shrink-0" />
          <div className="flex-1">
            <p className="font-medium text-warning-800">
              {endOfLifeItems.length} Artikel am Lebensende
            </p>
            <div className="text-sm text-warning-700 mt-1">
              {endOfLifeItems.slice(0, 3).map((item, index) => (
                <span key={item._id}>
                  <Link to={`/items/${item._id}`} className="hover:underline font-medium">
                    {item.name}
                  </Link>
                  {index < Math.min(endOfLifeItems.length - 1, 2) && ', '}
                </span>
              ))}
              {endOfLifeItems.length > 3 && (
                <span> und {endOfLifeItems.length - 3} weitere</span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <h2 className="section-header mb-6">
            <TrendingUp className="w-5 h-5 text-primary-600" />
            Meistgenutzte Artikel
          </h2>
          {usageData.length > 0 ? (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={usageData} layout="vertical" margin={{ left: 0, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fill: '#64748b', fontSize: 12 }} />
                <YAxis dataKey="name" type="category" width={100} tick={{ fill: '#64748b', fontSize: 12 }} />
                <Tooltip
                  formatter={(value: number) => [`${value}x verwendet`, 'Nutzung']}
                  contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }}
                />
                <Bar dataKey="usage" fill="#0b84f3" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[250px] flex items-center justify-center">
              <p className="text-surface-400">Noch keine Nutzungsdaten vorhanden</p>
            </div>
          )}
        </div>

        <div className="card">
          <h2 className="section-header mb-6">
            <MapPin className="w-5 h-5 text-primary-600" />
            Standort-Verteilung
          </h2>
          {locationTypeData.length > 0 ? (
            <div className="flex items-center">
              <ResponsiveContainer width="50%" height={200}>
                <PieChart>
                  <Pie
                    data={locationTypeData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {locationTypeData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex-1 space-y-3">
                {locationTypeData.map((item, index) => (
                  <div key={item.name} className="flex items-center gap-3">
                    <div
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: COLORS[index % COLORS.length] }}
                    />
                    <span className="text-sm text-surface-600 flex-1">{item.name}</span>
                    <span className="text-sm font-semibold text-surface-900">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="h-[200px] flex items-center justify-center">
              <p className="text-surface-400">Keine Standorte vorhanden</p>
            </div>
          )}
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <h2 className="section-header mb-6">
            <Activity className="w-5 h-5 text-primary-600" />
            Aktivitäten (letzte 7 Tage)
          </h2>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={activityTrendData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 12 }} />
              <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 12 }} />
              <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0' }} />
              <Legend />
              <Line
                type="monotone"
                dataKey="checkIn"
                name="Eingecheckt"
                stroke="#22c55e"
                strokeWidth={2}
                dot={{ r: 4 }}
              />
              <Line
                type="monotone"
                dataKey="checkOut"
                name="Ausgecheckt"
                stroke="#f59e0b"
                strokeWidth={2}
                dot={{ r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="card">
          <h2 className="section-header mb-6">Letzte Aktivitäten</h2>
          {recentActivity && recentActivity.length > 0 ? (
            <ul className="space-y-1 max-h-[230px] overflow-y-auto">
              {recentActivity.map((activity) => (
                <li key={activity._id} className="flex items-center justify-between py-3 px-3 rounded-xl hover:bg-surface-50 transition-colors">
                  <div className="flex items-center gap-3">
                    <span className={`status-dot ${
                      activity.action === 'check_out' ? 'status-dot-checked-out' : 'status-dot-available'
                    }`}></span>
                    <span className="truncate max-w-[180px] text-surface-700">{activity.item_name}</span>
                    <span className="text-sm text-surface-400">
                      {activity.action === 'check_out' ? 'aus' : 'ein'}
                    </span>
                  </div>
                  <span className="text-xs text-surface-400 whitespace-nowrap">
                    {format(new Date(activity.timestamp), 'dd.MM. HH:mm', { locale: de })}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="h-[200px] flex items-center justify-center">
              <p className="text-surface-400">Keine Aktivitäten vorhanden</p>
            </div>
          )}
        </div>
      </div>

      {/* Active Loans Info */}
      {stats?.active_loans !== undefined && stats.active_loans > 0 && (
        <div className="alert alert-info">
          <Users className="w-5 h-5 text-primary-600 flex-shrink-0" />
          <div>
            <p className="font-medium text-primary-800">
              {stats.active_loans} aktive{stats.active_loans === 1 ? 's' : ''} Leihgabe{stats.active_loans === 1 ? '' : 'n'}
            </p>
            <Link to="/loans" className="text-sm text-primary-700 hover:text-primary-800 font-medium">
              Alle Leihgaben anzeigen
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}
