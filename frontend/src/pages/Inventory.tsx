import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ClipboardList,
  QrCode,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Play,
  Square,
  MapPin,
  Package,
  ChevronRight,
  RefreshCw,
} from 'lucide-react'
import { locationsApi, inventoryApi, type ScanItemResult } from '../api/client'
import QRScanner from '../components/QRScanner'

type InventoryView = 'start' | 'scanning' | 'results'

export default function Inventory() {
  const queryClient = useQueryClient()
  const [view, setView] = useState<InventoryView>('start')
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null)
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [showScanner, setShowScanner] = useState(false)
  const [lastScanResult, setLastScanResult] = useState<ScanItemResult | null>(null)
  const [scanError, setScanError] = useState<string | null>(null)

  const { data: locations } = useQuery({
    queryKey: ['locations'],
    queryFn: locationsApi.list,
  })

  const { data: activeSession, refetch: refetchActiveSession } = useQuery({
    queryKey: ['inventory', 'active', selectedLocationId],
    queryFn: () => inventoryApi.getActiveSession(selectedLocationId || undefined),
    enabled: !!selectedLocationId,
  })

  const { data: sessionDetails, refetch: refetchSessionDetails } = useQuery({
    queryKey: ['inventory', 'session', activeSessionId],
    queryFn: () => inventoryApi.getSessionDetails(activeSessionId!),
    enabled: !!activeSessionId,
    refetchInterval: view === 'scanning' ? 5000 : false,
  })

  const { data: locationsNeedingInventory } = useQuery({
    queryKey: ['inventory', 'needed'],
    queryFn: () => inventoryApi.getLocationsNeedingInventory(90),
  })

  const createSessionMutation = useMutation({
    mutationFn: (locationId: string) => inventoryApi.createSession(locationId),
    onSuccess: (data) => {
      setActiveSessionId(data.id)
      setView('scanning')
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
    },
  })

  const scanItemMutation = useMutation({
    mutationFn: ({ sessionId, qrCode }: { sessionId: string; qrCode: string }) =>
      inventoryApi.scanItem(sessionId, qrCode),
    onSuccess: (result) => {
      setLastScanResult(result)
      setScanError(null)
      refetchSessionDetails()
    },
    onError: (error: Error) => {
      setScanError(error.message)
      setLastScanResult(null)
    },
  })

  const completeSessionMutation = useMutation({
    mutationFn: (sessionId: string) => inventoryApi.completeSession(sessionId),
    onSuccess: () => {
      setView('results')
      refetchSessionDetails()
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
    },
  })

  const cancelSessionMutation = useMutation({
    mutationFn: (sessionId: string) => inventoryApi.cancelSession(sessionId),
    onSuccess: () => {
      setView('start')
      setActiveSessionId(null)
      setSelectedLocationId(null)
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
    },
  })

  const handleLocationSelect = (locationId: string) => {
    setSelectedLocationId(locationId)
    refetchActiveSession()
  }

  const handleStartSession = () => {
    if (activeSession) {
      setActiveSessionId(activeSession.id)
      setView('scanning')
    } else if (selectedLocationId) {
      createSessionMutation.mutate(selectedLocationId)
    }
  }

  const handleScan = (code: string) => {
    if (activeSessionId) {
      scanItemMutation.mutate({ sessionId: activeSessionId, qrCode: code })
    }
    setShowScanner(false)
  }

  const handleComplete = () => {
    if (activeSessionId) {
      completeSessionMutation.mutate(activeSessionId)
    }
  }

  const handleCancel = () => {
    if (activeSessionId && window.confirm('Inventur wirklich abbrechen? Alle Scan-Daten gehen verloren.')) {
      cancelSessionMutation.mutate(activeSessionId)
    }
  }

  const handleNewInventory = () => {
    setView('start')
    setActiveSessionId(null)
    setSelectedLocationId(null)
    setLastScanResult(null)
    setScanError(null)
  }

  const storageLocations = locations?.filter(l => l.type === 'room' || l.type === 'area' || l.type === 'storage') || []

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Inventur</h1>
          <p className="text-surface-500 mt-1">
            {view === 'start' && 'Standort auswählen und Inventur starten'}
            {view === 'scanning' && 'Artikel scannen'}
            {view === 'results' && 'Inventur abgeschlossen'}
          </p>
        </div>
      </div>

      {/* Start View */}
      {view === 'start' && (
        <div className="grid md:grid-cols-2 gap-6">
          {/* Location Selection */}
          <div className="card">
            <h2 className="text-lg font-semibold text-surface-900 mb-4 flex items-center gap-2">
              <MapPin className="w-5 h-5 text-primary-600" />
              Standort wählen
            </h2>

            <div className="space-y-2 max-h-80 overflow-y-auto">
              {storageLocations.map((location) => (
                <button
                  key={location._id}
                  onClick={() => handleLocationSelect(location._id)}
                  className={`w-full text-left p-3 rounded-xl border transition-all ${
                    selectedLocationId === location._id
                      ? 'border-primary-500 bg-primary-50 text-primary-700'
                      : 'border-surface-200 hover:border-primary-300 hover:bg-surface-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium">{location.name}</p>
                      <p className="text-sm text-surface-500 capitalize">{location.type}</p>
                    </div>
                    {selectedLocationId === location._id && (
                      <CheckCircle2 className="w-5 h-5 text-primary-600" />
                    )}
                  </div>
                </button>
              ))}
            </div>

            {selectedLocationId && (
              <div className="mt-4 pt-4 border-t border-surface-200">
                {activeSession ? (
                  <div className="bg-amber-50 text-amber-700 p-3 rounded-xl mb-3">
                    <p className="text-sm font-medium">Laufende Inventur gefunden</p>
                    <p className="text-sm">
                      {activeSession.scanned_item_ids.length} Artikel bereits gescannt
                    </p>
                  </div>
                ) : null}

                <button
                  onClick={handleStartSession}
                  disabled={createSessionMutation.isPending}
                  className="btn btn-primary w-full flex items-center justify-center gap-2"
                >
                  <Play className="w-4 h-4" />
                  {activeSession ? 'Inventur fortsetzen' : 'Inventur starten'}
                </button>
              </div>
            )}
          </div>

          {/* Locations Needing Inventory */}
          <div className="card">
            <h2 className="text-lg font-semibold text-surface-900 mb-4 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              Inventur fällig
            </h2>

            {locationsNeedingInventory && locationsNeedingInventory.length > 0 ? (
              <div className="space-y-2">
                {locationsNeedingInventory.slice(0, 5).map((item) => (
                  <button
                    key={item.location.id}
                    onClick={() => handleLocationSelect(item.location.id)}
                    className="w-full text-left p-3 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 transition-all"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-amber-800">{item.location.name}</p>
                        <p className="text-sm text-amber-600">
                          {item.item_count} Artikel ·
                          {item.last_inventory_at
                            ? ` Letzte Inventur: ${new Date(item.last_inventory_at).toLocaleDateString('de-DE')}`
                            : ' Noch nie inventarisiert'}
                        </p>
                      </div>
                      <ChevronRight className="w-5 h-5 text-amber-500" />
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 text-surface-500">
                <CheckCircle2 className="w-12 h-12 mx-auto mb-3 text-green-500" />
                <p>Alle Standorte sind aktuell inventarisiert</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Scanning View */}
      {view === 'scanning' && sessionDetails && (
        <div className="space-y-6">
          {/* Progress Card */}
          <div className="card">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-semibold text-surface-900">
                  {sessionDetails.location?.name || 'Inventur'}
                </h2>
                <p className="text-sm text-surface-500">
                  Gestartet: {new Date(sessionDetails.started_at).toLocaleString('de-DE')}
                </p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold text-primary-600">
                  {sessionDetails.scanned_items.length}/{sessionDetails.total_items_at_location}
                </p>
                <p className="text-sm text-surface-500">Artikel gescannt</p>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="h-3 bg-surface-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-primary-500 transition-all duration-500"
                style={{
                  width: `${sessionDetails.total_items_at_location > 0
                    ? (sessionDetails.scanned_items.length / sessionDetails.total_items_at_location) * 100
                    : 0}%`,
                }}
              />
            </div>
          </div>

          {/* Scan Button */}
          <div className="card text-center py-8">
            <button
              onClick={() => setShowScanner(true)}
              className="btn btn-primary text-lg px-8 py-4 flex items-center gap-3 mx-auto"
            >
              <QrCode className="w-6 h-6" />
              Artikel scannen
            </button>

            {/* Last Scan Result */}
            {lastScanResult && (
              <div className={`mt-6 p-4 rounded-xl ${
                lastScanResult.already_scanned
                  ? 'bg-amber-50 text-amber-700'
                  : lastScanResult.wrong_location
                  ? 'bg-orange-50 text-orange-700'
                  : 'bg-green-50 text-green-700'
              }`}>
                <div className="flex items-center gap-3 justify-center">
                  {lastScanResult.already_scanned ? (
                    <RefreshCw className="w-5 h-5" />
                  ) : lastScanResult.wrong_location ? (
                    <AlertTriangle className="w-5 h-5" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5" />
                  )}
                  <div className="text-left">
                    <p className="font-medium">{lastScanResult.item.name}</p>
                    <p className="text-sm">
                      {lastScanResult.already_scanned
                        ? 'Bereits gescannt'
                        : lastScanResult.wrong_location
                        ? 'Falscher Standort!'
                        : 'Erfolgreich erfasst'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Scan Error */}
            {scanError && (
              <div className="mt-6 p-4 rounded-xl bg-red-50 text-red-700">
                <div className="flex items-center gap-3 justify-center">
                  <XCircle className="w-5 h-5" />
                  <p>{scanError}</p>
                </div>
              </div>
            )}
          </div>

          {/* Scanned Items */}
          {sessionDetails.scanned_items.length > 0 && (
            <div className="card">
              <h3 className="text-lg font-semibold text-surface-900 mb-4 flex items-center gap-2">
                <Package className="w-5 h-5 text-green-500" />
                Gescannte Artikel ({sessionDetails.scanned_items.length})
              </h3>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {sessionDetails.scanned_items.map((item) => (
                  <div
                    key={item._id}
                    className="flex items-center gap-3 p-2 bg-green-50 rounded-lg"
                  >
                    <CheckCircle2 className="w-4 h-4 text-green-500 flex-shrink-0" />
                    <span className="text-sm text-green-700">{item.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex gap-4">
            <button
              onClick={handleCancel}
              disabled={cancelSessionMutation.isPending}
              className="btn btn-outline flex-1 flex items-center justify-center gap-2"
            >
              <XCircle className="w-4 h-4" />
              Abbrechen
            </button>
            <button
              onClick={handleComplete}
              disabled={completeSessionMutation.isPending}
              className="btn btn-primary flex-1 flex items-center justify-center gap-2"
            >
              <Square className="w-4 h-4" />
              Inventur abschließen
            </button>
          </div>
        </div>
      )}

      {/* Results View */}
      {view === 'results' && sessionDetails && (
        <div className="space-y-6">
          {/* Summary Card */}
          <div className="card">
            <div className="text-center py-4">
              <div className={`w-16 h-16 mx-auto rounded-full flex items-center justify-center mb-4 ${
                sessionDetails.missing_items.length === 0
                  ? 'bg-green-100'
                  : 'bg-amber-100'
              }`}>
                {sessionDetails.missing_items.length === 0 ? (
                  <CheckCircle2 className="w-8 h-8 text-green-600" />
                ) : (
                  <AlertTriangle className="w-8 h-8 text-amber-600" />
                )}
              </div>
              <h2 className="text-xl font-bold text-surface-900">
                Inventur abgeschlossen
              </h2>
              <p className="text-surface-500 mt-1">
                {sessionDetails.location?.name} · {new Date(sessionDetails.completed_at!).toLocaleString('de-DE')}
              </p>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-4 mt-6 pt-6 border-t border-surface-200">
              <div className="text-center">
                <p className="text-2xl font-bold text-surface-900">
                  {sessionDetails.total_items_at_location}
                </p>
                <p className="text-sm text-surface-500">Gesamt</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-green-600">
                  {sessionDetails.scanned_items.length}
                </p>
                <p className="text-sm text-surface-500">Gefunden</p>
              </div>
              <div className="text-center">
                <p className={`text-2xl font-bold ${
                  sessionDetails.missing_items.length === 0 ? 'text-green-600' : 'text-red-600'
                }`}>
                  {sessionDetails.missing_items.length}
                </p>
                <p className="text-sm text-surface-500">Fehlend</p>
              </div>
            </div>
          </div>

          {/* Missing Items */}
          {sessionDetails.missing_items.length > 0 && (
            <div className="card border-red-200 bg-red-50">
              <h3 className="text-lg font-semibold text-red-800 mb-4 flex items-center gap-2">
                <XCircle className="w-5 h-5" />
                Fehlende Artikel ({sessionDetails.missing_items.length})
              </h3>
              <div className="space-y-2">
                {sessionDetails.missing_items.map((item) => (
                  <div
                    key={item._id}
                    className="flex items-center gap-3 p-3 bg-white rounded-lg border border-red-200"
                  >
                    <XCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
                    <div>
                      <p className="font-medium text-red-800">{item.name}</p>
                      {item.description && (
                        <p className="text-sm text-red-600">{item.description}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Scanned Items */}
          {sessionDetails.scanned_items.length > 0 && (
            <div className="card">
              <h3 className="text-lg font-semibold text-surface-900 mb-4 flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-green-500" />
                Gefundene Artikel ({sessionDetails.scanned_items.length})
              </h3>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {sessionDetails.scanned_items.map((item) => (
                  <div
                    key={item._id}
                    className="flex items-center gap-3 p-2 bg-green-50 rounded-lg"
                  >
                    <CheckCircle2 className="w-4 h-4 text-green-500 flex-shrink-0" />
                    <span className="text-sm text-green-700">{item.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* New Inventory Button */}
          <button
            onClick={handleNewInventory}
            className="btn btn-primary w-full flex items-center justify-center gap-2"
          >
            <ClipboardList className="w-4 h-4" />
            Neue Inventur starten
          </button>
        </div>
      )}

      {/* QR Scanner Modal */}
      {showScanner && (
        <QRScanner
          onScan={handleScan}
          onClose={() => setShowScanner(false)}
        />
      )}
    </div>
  )
}
