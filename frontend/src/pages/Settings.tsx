import { useEffect, useState, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Wifi, Tag, Info, Download, Upload, FileSpreadsheet, Archive, Loader2, CheckCircle2, XCircle, AlertTriangle, MapPin } from 'lucide-react'
import { useNFC } from '../hooks/useNFC'
import NFCReader from '../components/NFCReader'
import { auditApi, exportApi, householdsApi, type ImportResult } from '../api/client'
import { useAuth } from '../contexts/AuthContext'

export default function SettingsPage() {
  const queryClient = useQueryClient()
  const { household, membership, refresh } = useAuth()
  const { isSupported } = useNFC()
  const [showNFCTest, setShowNFCTest] = useState(false)
  const [exportLoading, setExportLoading] = useState<string | null>(null)
  const [importResult, setImportResult] = useState<ImportResult | null>(null)
  const [jsonImportResult, setJsonImportResult] = useState<ImportResult | null>(null)
  const [structureImportResult, setStructureImportResult] = useState<ImportResult | null>(null)
  const [householdName, setHouseholdName] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const itemsFileRef = useRef<HTMLInputElement>(null)
  const locationsFileRef = useRef<HTMLInputElement>(null)
  const jsonBackupFileRef = useRef<HTMLInputElement>(null)
  const structureFileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setHouseholdName(household?.name || '')
    setInviteCode(household?.invite_code || '')
  }, [household])

  const { data: members, refetch: refetchMembers } = useQuery({
    queryKey: ['household-members'],
    queryFn: householdsApi.listMembers,
    enabled: !!household,
  })

  const { data: auditLogs } = useQuery({
    queryKey: ['audit-logs'],
    queryFn: () => auditApi.list(50),
    enabled: !!household,
  })

  const updateHouseholdMutation = useMutation({
    mutationFn: (name: string) => householdsApi.updateHousehold(name),
    onSuccess: async () => {
      await refresh()
    },
  })

  const joinHouseholdMutation = useMutation({
    mutationFn: (code: string) => householdsApi.join(code),
    onSuccess: async () => {
      setJoinCode('')
      await refresh()
      refetchMembers()
    },
  })

  const updateRoleMutation = useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: 'owner' | 'admin' | 'editor' | 'viewer' }) =>
      householdsApi.updateMemberRole(memberId, role),
    onSuccess: () => {
      refetchMembers()
    },
  })

  const removeMemberMutation = useMutation({
    mutationFn: (memberId: string) => householdsApi.removeMember(memberId),
    onSuccess: () => {
      refetchMembers()
    },
  })

  const importItemsMutation = useMutation({
    mutationFn: exportApi.importItemsCsv,
    onSuccess: (result) => {
      setImportResult(result)
      queryClient.invalidateQueries({ queryKey: ['items'] })
    },
    onError: (error: Error) => {
      setImportResult({
        success: false,
        imported_count: 0,
        skipped_count: 0,
        errors: [error.message],
      })
    },
  })

  const importLocationsMutation = useMutation({
    mutationFn: exportApi.importLocationsCsv,
    onSuccess: (result) => {
      setImportResult(result)
      queryClient.invalidateQueries({ queryKey: ['locations'] })
    },
    onError: (error: Error) => {
      setImportResult({
        success: false,
        imported_count: 0,
        skipped_count: 0,
        errors: [error.message],
      })
    },
  })

  const importJsonBackupMutation = useMutation({
    mutationFn: exportApi.importFullJson,
    onSuccess: (result) => {
      setJsonImportResult(result)
      queryClient.invalidateQueries()
    },
    onError: (error: Error) => {
      setJsonImportResult({
        success: false,
        imported_count: 0,
        skipped_count: 0,
        errors: [error.message],
      })
    },
  })

  const importStructureMutation = useMutation({
    mutationFn: exportApi.importLocationsStructure,
    onSuccess: (result) => {
      setStructureImportResult(result)
      queryClient.invalidateQueries({ queryKey: ['locations'] })
      refetchMembers()
    },
    onError: (error: Error) => {
      setStructureImportResult({
        success: false,
        imported_count: 0,
        skipped_count: 0,
        errors: [error.message],
      })
    },
  })

  const handleImportItems = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setImportResult(null)
      importItemsMutation.mutate(file)
    }
    e.target.value = ''
  }

  const handleImportLocations = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setImportResult(null)
      importLocationsMutation.mutate(file)
    }
    e.target.value = ''
  }

  const handleImportJsonBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setJsonImportResult(null)
      importJsonBackupMutation.mutate(file)
    }
    e.target.value = ''
  }

  const handleImportStructure = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setStructureImportResult(null)
      importStructureMutation.mutate(file)
    }
    e.target.value = ''
  }

  const handleExport = async (type: 'items' | 'locations' | 'loans' | 'full') => {
    setExportLoading(`csv-${type}`)
    try {
      switch (type) {
        case 'items':
          await exportApi.itemsCsv()
          break
        case 'locations':
          await exportApi.locationsCsv()
          break
        case 'loans':
          await exportApi.loansCsv()
          break
        case 'full':
          await exportApi.fullZip()
          break
      }
    } catch (error) {
      console.error('Export failed:', error)
      alert('Export fehlgeschlagen. Bitte versuche es erneut.')
    } finally {
      setExportLoading(null)
    }
  }

  const handleJsonExport = async (type: 'full' | 'structure') => {
    setExportLoading(`json-${type}`)
    try {
      if (type === 'full') {
        await exportApi.fullJson()
      } else {
        await exportApi.locationsStructureJson()
      }
    } catch (error) {
      console.error('Export failed:', error)
      alert('Export fehlgeschlagen. Bitte versuche es erneut.')
    } finally {
      setExportLoading(null)
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Einstellungen</h1>

      <div className="grid gap-6">
        <div className="card">
          <h2 className="text-lg font-semibold mb-4">Haushalt</h2>
          <div className="space-y-4">
            <div>
              <label className="label">Haushaltsname</label>
              <input
                className="input"
                value={householdName}
                onChange={(e) => setHouseholdName(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => updateHouseholdMutation.mutate(householdName)}
                className="btn btn-primary"
                disabled={updateHouseholdMutation.isPending}
              >
                Name speichern
              </button>
            </div>
            <div className="p-3 bg-surface-50 rounded-xl">
              <p className="text-xs text-surface-500">Einladungscode</p>
              <p className="text-sm font-medium text-surface-900">{inviteCode || '—'}</p>
            </div>
            <div>
              <label className="label">Haushalt beitreten</label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  className="input"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  placeholder="Invite-Code"
                />
                <button
                  onClick={() => joinHouseholdMutation.mutate(joinCode)}
                  className="btn btn-secondary"
                  disabled={joinHouseholdMutation.isPending || !joinCode}
                >
                  Beitreten
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold mb-4">Mitglieder</h2>
          <div className="space-y-3">
            {(members || []).map((member) => {
              const isOwnerOrAdmin = membership?.role === 'owner' || membership?.role === 'admin'
              return (
                <div key={member.membership._id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl border border-surface-100 bg-surface-50">
                  <div>
                    <p className="text-sm font-medium">{member.user.name}</p>
                    <p className="text-xs text-surface-500">{member.user.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      className="input input-sm"
                      value={member.membership.role}
                      onChange={(e) => updateRoleMutation.mutate({ memberId: member.membership._id, role: e.target.value as any })}
                      disabled={!isOwnerOrAdmin || updateRoleMutation.isPending}
                    >
                      <option value="owner">Owner</option>
                      <option value="admin">Admin</option>
                      <option value="editor">Editor</option>
                      <option value="viewer">Viewer</option>
                    </select>
                    {isOwnerOrAdmin && member.membership.user_id !== membership?.user_id && (
                      <button
                        onClick={() => removeMemberMutation.mutate(member.membership._id)}
                        className="btn btn-ghost btn-sm"
                        disabled={removeMemberMutation.isPending}
                      >
                        Entfernen
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
            {(!members || members.length === 0) && (
              <p className="text-sm text-surface-500">Noch keine Mitglieder geladen.</p>
            )}
          </div>
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold mb-4">Aktivitätsprotokoll</h2>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {(auditLogs || []).map((log) => (
              <div key={log._id} className="text-sm text-surface-700 border-b border-surface-100 pb-2">
                <div className="font-medium">{log.action}</div>
                <div className="text-xs text-surface-500">
                  {log.user?.name ? `${log.user.name} · ` : ''}{log.message || log.entity_type}
                </div>
              </div>
            ))}
            {(!auditLogs || auditLogs.length === 0) && (
              <p className="text-sm text-surface-500">Keine Aktivitäten gefunden.</p>
            )}
          </div>
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <Tag className="w-5 h-5" />
            NFC-Unterstützung
          </h2>
          <div className="space-y-4">
            <div className={`p-4 rounded-lg ${isSupported ? 'bg-green-50' : 'bg-yellow-50'}`}>
              <div className="flex items-center gap-2">
                <div className={`w-3 h-3 rounded-full ${isSupported ? 'bg-green-500' : 'bg-yellow-500'}`}></div>
                <span className={isSupported ? 'text-green-700' : 'text-yellow-700'}>
                  {isSupported ? 'NFC wird unterstützt' : 'NFC nicht verfügbar'}
                </span>
              </div>
              {!isSupported && (
                <p className="text-sm text-yellow-600 mt-2">
                  NFC wird auf diesem Gerät oder Browser nicht unterstützt.
                  Verwende Chrome auf einem Android-Gerät für NFC-Funktionen.
                </p>
              )}
            </div>

            {isSupported && (
              <button
                onClick={() => setShowNFCTest(true)}
                className="btn btn-secondary"
              >
                NFC testen
              </button>
            )}
          </div>
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <Download className="w-5 h-5" />
            Daten-Export
          </h2>
          <p className="text-sm text-gray-600 mb-4">
            Exportiere dein Inventar als CSV-Datei für Backup oder Weiterverarbeitung in Excel.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              onClick={() => handleExport('items')}
              disabled={exportLoading !== null}
              className="btn btn-secondary flex items-center justify-center gap-2"
            >
              {exportLoading === 'csv-items' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-4 h-4" />
              )}
              Artikel exportieren
            </button>
            <button
              onClick={() => handleExport('locations')}
              disabled={exportLoading !== null}
              className="btn btn-secondary flex items-center justify-center gap-2"
            >
              {exportLoading === 'csv-locations' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-4 h-4" />
              )}
              Standorte exportieren
            </button>
            <button
              onClick={() => handleExport('loans')}
              disabled={exportLoading !== null}
              className="btn btn-secondary flex items-center justify-center gap-2"
            >
              {exportLoading === 'csv-loans' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-4 h-4" />
              )}
              Leihgaben exportieren
            </button>
            <button
              onClick={() => handleExport('full')}
              disabled={exportLoading !== null}
              className="btn btn-primary flex items-center justify-center gap-2"
            >
              {exportLoading === 'csv-full' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Archive className="w-4 h-4" />
              )}
              Alles exportieren (ZIP)
            </button>
          </div>
          <p className="text-xs text-gray-500 mt-3">
            CSV-Dateien verwenden Semikolon als Trennzeichen für optimale Excel-Kompatibilität.
          </p>
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <Upload className="w-5 h-5" />
            Daten-Import
          </h2>
          <p className="text-sm text-gray-600 mb-4">
            Importiere Artikel oder Standorte aus einer CSV-Datei. Die Datei muss das gleiche Format haben wie der Export.
          </p>

          {/* Import Result */}
          {importResult && (
            <div className={`p-4 rounded-xl mb-4 ${
              importResult.success ? 'bg-green-50' : 'bg-red-50'
            }`}>
              <div className="flex items-start gap-3">
                {importResult.success ? (
                  <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                )}
                <div>
                  <p className={`font-medium ${importResult.success ? 'text-green-800' : 'text-red-800'}`}>
                    {importResult.success ? 'Import erfolgreich' : 'Import fehlgeschlagen'}
                  </p>
                  <p className={`text-sm ${importResult.success ? 'text-green-700' : 'text-red-700'}`}>
                    {importResult.imported_count} importiert, {importResult.skipped_count} übersprungen
                  </p>
                  {importResult.errors.length > 0 && (
                    <div className="mt-2 text-sm text-red-600">
                      <p className="font-medium">Fehler:</p>
                      <ul className="list-disc list-inside">
                        {importResult.errors.map((err, i) => (
                          <li key={i}>{err}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="file"
              ref={locationsFileRef}
              onChange={handleImportLocations}
              accept=".csv"
              className="hidden"
            />
            <button
              onClick={() => locationsFileRef.current?.click()}
              disabled={importLocationsMutation.isPending || importItemsMutation.isPending}
              className="btn btn-secondary flex items-center justify-center gap-2"
            >
              {importLocationsMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              Standorte importieren
            </button>
            <input
              type="file"
              ref={itemsFileRef}
              onChange={handleImportItems}
              accept=".csv"
              className="hidden"
            />
            <button
              onClick={() => itemsFileRef.current?.click()}
              disabled={importItemsMutation.isPending || importLocationsMutation.isPending}
              className="btn btn-secondary flex items-center justify-center gap-2"
            >
              {importItemsMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              Artikel importieren
            </button>
          </div>
          <div className="mt-3 p-3 bg-amber-50 rounded-lg flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-amber-700">
              <strong>Tipp:</strong> Importiere zuerst Standorte, dann Artikel. So können Artikel automatisch den richtigen Standorten zugewiesen werden.
            </p>
          </div>
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <Archive className="w-5 h-5" />
            JSON-Backup
          </h2>
          <p className="text-sm text-gray-600 mb-4">
            Vollständiges Backup als JSON (ohne Bilddateien). Ideal für Archivierung oder Migration.
          </p>

          {jsonImportResult && (
            <div className={`p-4 rounded-xl mb-4 ${
              jsonImportResult.success ? 'bg-green-50' : 'bg-red-50'
            }`}>
              <div className="flex items-start gap-3">
                {jsonImportResult.success ? (
                  <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                )}
                <div>
                  <p className={`font-medium ${jsonImportResult.success ? 'text-green-800' : 'text-red-800'}`}>
                    {jsonImportResult.success ? 'Import erfolgreich' : 'Import fehlgeschlagen'}
                  </p>
                  <p className={`text-sm ${jsonImportResult.success ? 'text-green-700' : 'text-red-700'}`}>
                    {jsonImportResult.imported_count} importiert, {jsonImportResult.skipped_count} übersprungen
                  </p>
                  {jsonImportResult.errors.length > 0 && (
                    <div className="mt-2 text-sm text-red-600">
                      <p className="font-medium">Fehler:</p>
                      <ul className="list-disc list-inside">
                        {jsonImportResult.errors.map((err, i) => (
                          <li key={i}>{err}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={() => handleJsonExport('full')}
              disabled={exportLoading !== null}
              className="btn btn-primary flex items-center justify-center gap-2"
            >
              {exportLoading === 'json-full' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Archive className="w-4 h-4" />
              )}
              JSON-Backup herunterladen
            </button>
            <input
              type="file"
              ref={jsonBackupFileRef}
              onChange={handleImportJsonBackup}
              accept=".json"
              className="hidden"
            />
            <button
              onClick={() => jsonBackupFileRef.current?.click()}
              disabled={importJsonBackupMutation.isPending}
              className="btn btn-secondary flex items-center justify-center gap-2"
            >
              {importJsonBackupMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              JSON-Backup importieren
            </button>
          </div>
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <MapPin className="w-5 h-5" />
            Standort-Struktur teilen
          </h2>
          <p className="text-sm text-gray-600 mb-4">
            Exportiere oder importiere die Standort-Hierarchie, um sie mit anderen Haushalten zu teilen.
          </p>

          {structureImportResult && (
            <div className={`p-4 rounded-xl mb-4 ${
              structureImportResult.success ? 'bg-green-50' : 'bg-red-50'
            }`}>
              <div className="flex items-start gap-3">
                {structureImportResult.success ? (
                  <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                )}
                <div>
                  <p className={`font-medium ${structureImportResult.success ? 'text-green-800' : 'text-red-800'}`}>
                    {structureImportResult.success ? 'Import erfolgreich' : 'Import fehlgeschlagen'}
                  </p>
                  <p className={`text-sm ${structureImportResult.success ? 'text-green-700' : 'text-red-700'}`}>
                    {structureImportResult.imported_count} importiert, {structureImportResult.skipped_count} übersprungen
                  </p>
                  {structureImportResult.errors.length > 0 && (
                    <div className="mt-2 text-sm text-red-600">
                      <p className="font-medium">Fehler:</p>
                      <ul className="list-disc list-inside">
                        {structureImportResult.errors.map((err, i) => (
                          <li key={i}>{err}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={() => handleJsonExport('structure')}
              disabled={exportLoading !== null}
              className="btn btn-secondary flex items-center justify-center gap-2"
            >
              {exportLoading === 'json-structure' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              Struktur exportieren
            </button>
            <input
              type="file"
              ref={structureFileRef}
              onChange={handleImportStructure}
              accept=".json"
              className="hidden"
            />
            <button
              onClick={() => structureFileRef.current?.click()}
              disabled={importStructureMutation.isPending}
              className="btn btn-secondary flex items-center justify-center gap-2"
            >
              {importStructureMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              Struktur importieren
            </button>
          </div>
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <Wifi className="w-5 h-5" />
            API-Status
          </h2>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span>Backend-URL</span>
              <code className="text-sm bg-gray-100 px-2 py-1 rounded">
                {import.meta.env.VITE_API_URL || 'http://localhost:8000'}
              </code>
            </div>
          </div>
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <Info className="w-5 h-5" />
            Über
          </h2>
          <div className="space-y-2 text-sm text-gray-600">
            <p><strong>Home Inventory</strong></p>
            <p>Version 1.0.0</p>
            <p className="text-gray-400">
              Ein System zur Digitalisierung und Verwaltung von Haushaltsgegenständen.
            </p>
          </div>
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold mb-4">Tipps</h2>
          <ul className="space-y-3 text-sm text-gray-600">
            <li className="flex items-start gap-2">
              <span className="w-5 h-5 bg-primary-100 text-primary-700 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold">1</span>
              <span>Erstelle zuerst Standorte (Räume, Bereiche, Lagerorte), um Artikel zu organisieren.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="w-5 h-5 bg-primary-100 text-primary-700 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold">2</span>
              <span>Nutze die Sprachsteuerung, um schnell Artikel zu erstellen oder zu suchen.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="w-5 h-5 bg-primary-100 text-primary-700 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold">3</span>
              <span>Drucke QR-Codes aus und klebe sie auf Gegenstände für schnelles Scannen.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="w-5 h-5 bg-primary-100 text-primary-700 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold">4</span>
              <span>Verwende NFC-Tags für häufig verwendete Gegenstände zum schnellen Ein-/Auschecken.</span>
            </li>
          </ul>
        </div>
      </div>

      {showNFCTest && (
        <NFCReader
          onClose={() => setShowNFCTest(false)}
          onRead={(tagId, item) => {
            if (item) {
              alert(`Gefunden: ${item.name}`)
            } else {
              alert(`NFC-Tag gelesen: ${tagId}\nKein Artikel zugewiesen.`)
            }
          }}
        />
      )}
    </div>
  )
}
