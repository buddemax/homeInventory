import { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Edit,
  Trash2,
  QrCode,
  MapPin,
  LogIn,
  LogOut,
  History,
  Upload,
  X,
  Tag,
  Barcode,
  Copy,
  Package,
  Plus,
  Minus,
  AlertTriangle,
  Wrench,
  CheckCircle,
  Euro,
  Calendar,
  Info,
  Nfc,
  Save,
  Shield,
  TrendingDown,
  Link2,
  Search,
} from 'lucide-react'
import { format } from 'date-fns'
import { de } from 'date-fns/locale'
import { itemsApi, locationsApi, checkInOutApi, loansApi, nfcApi } from '../api/client'
import ImageUpload from '../components/ImageUpload'
import NFCReader from '../components/NFCReader'
import LocationBreadcrumb from '../components/LocationBreadcrumb'
import WarrantyBadge from '../components/WarrantyBadge'
import LifetimeProgress from '../components/LifetimeProgress'

export default function ItemDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [showEditModal, setShowEditModal] = useState(false)
  const [showQRCode, setShowQRCode] = useState(false)
  const [showBarcode, setShowBarcode] = useState(false)
  const [showLoanModal, setShowLoanModal] = useState(false)
  const [showNFCModal, setShowNFCModal] = useState(false)
  const [showDuplicateModal, setShowDuplicateModal] = useState(false)
  const [editData, setEditData] = useState({
    name: '',
    description: '',
    location_id: '',
    tags: '',
    price: '',
    purchase_date: '',
    is_consumable: false,
    quantity: '',
    unit: '',
    min_quantity: '',
    maintenance_interval_days: '',
    maintenance_notes: '',
    warranty_end_date: '',
    expected_lifetime_years: '',
    depreciation_method: 'none' as 'linear' | 'none',
  })
  const [showRelatedModal, setShowRelatedModal] = useState(false)
  const [relatedSearchTerm, setRelatedSearchTerm] = useState('')
  const [loanData, setLoanData] = useState({ borrower_name: '', borrower_contact: '', notes: '', expected_return_at: '' })
  const [duplicateData, setDuplicateData] = useState({ name: '', location_id: '' })

  const { data: item, isLoading } = useQuery({
    queryKey: ['item', id],
    queryFn: () => itemsApi.get(id!),
    enabled: !!id,
  })

  const { data: locations } = useQuery({
    queryKey: ['locations'],
    queryFn: locationsApi.list,
  })

  const { data: status } = useQuery({
    queryKey: ['item-status', id],
    queryFn: () => checkInOutApi.getStatus(id!),
    enabled: !!id,
  })

  const { data: history } = useQuery({
    queryKey: ['item-history', id],
    queryFn: () => checkInOutApi.getHistory(id!),
    enabled: !!id,
  })

  const { data: activeLoan } = useQuery({
    queryKey: ['item-loan', id],
    queryFn: () => loansApi.getActiveForItem(id!),
    enabled: !!id,
  })

  const { data: qrCode } = useQuery({
    queryKey: ['item-qr', id],
    queryFn: () => itemsApi.getQrCode(id!, 300),
    enabled: !!id && showQRCode,
  })

  const { data: barcodeData, isError: barcodeError } = useQuery({
    queryKey: ['item-barcode', id],
    queryFn: () => itemsApi.getBarcode(id!),
    enabled: !!id && showBarcode && !!item?.barcode,
    retry: false,
  })

  const { data: valuation } = useQuery({
    queryKey: ['item-valuation', id],
    queryFn: () => itemsApi.getValuation(id!),
    enabled: !!id && !!item?.price && !!item?.purchase_date,
  })

  const { data: relatedItems, refetch: refetchRelated } = useQuery({
    queryKey: ['item-related', id],
    queryFn: () => itemsApi.getRelatedItems(id!),
    enabled: !!id,
  })

  const { data: allItems } = useQuery({
    queryKey: ['items-for-related'],
    queryFn: () => itemsApi.list(),
    enabled: showRelatedModal,
  })

  const updateMutation = useMutation({
    mutationFn: (data: typeof editData) => itemsApi.update(id!, {
      name: data.name,
      description: data.description || undefined,
      location_id: data.location_id || undefined,
      tags: data.tags ? data.tags.split(',').map(t => t.trim()).filter(Boolean) : [],
      price: data.price ? parseFloat(data.price) : undefined,
      purchase_date: data.purchase_date ? new Date(data.purchase_date).getTime() : undefined,
      is_consumable: data.is_consumable,
      quantity: data.quantity ? parseFloat(data.quantity) : undefined,
      unit: data.unit || undefined,
      min_quantity: data.min_quantity ? parseFloat(data.min_quantity) : undefined,
      warranty_end_date: data.warranty_end_date ? new Date(data.warranty_end_date).getTime() : undefined,
      expected_lifetime_years: data.expected_lifetime_years ? parseFloat(data.expected_lifetime_years) : undefined,
      depreciation_method: data.depreciation_method || undefined,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['item', id] })
      queryClient.invalidateQueries({ queryKey: ['item-valuation', id] })
      setShowEditModal(false)
    },
  })

  const deleteMutation = useMutation({
    mutationFn: () => itemsApi.delete(id!),
    onSuccess: () => {
      navigate('/items')
    },
  })

  const checkOutMutation = useMutation({
    mutationFn: () => checkInOutApi.checkOut(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['item-status', id] })
      queryClient.invalidateQueries({ queryKey: ['item-history', id] })
    },
  })

  const checkInMutation = useMutation({
    mutationFn: () => checkInOutApi.checkIn(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['item-status', id] })
      queryClient.invalidateQueries({ queryKey: ['item-history', id] })
    },
  })

  const createLoanMutation = useMutation({
    mutationFn: () => loansApi.create({
      item_id: id!,
      borrower_name: loanData.borrower_name,
      borrower_contact: loanData.borrower_contact || undefined,
      expected_return_at: loanData.expected_return_at
        ? new Date(loanData.expected_return_at).getTime()
        : undefined,
      notes: loanData.notes || undefined,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['item-loan', id] })
      setShowLoanModal(false)
      setLoanData({ borrower_name: '', borrower_contact: '', notes: '', expected_return_at: '' })
    },
  })

  const returnLoanMutation = useMutation({
    mutationFn: () => loansApi.markReturned(activeLoan!._id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['item-loan', id] })
    },
  })

  const assignNfcMutation = useMutation({
    mutationFn: (tagId: string) => nfcApi.assign(id!, tagId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['item', id] })
      setShowNFCModal(false)
    },
  })

  const removeNfcMutation = useMutation({
    mutationFn: () => nfcApi.removeTag(item!.nfc_tag_id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['item', id] })
    },
  })

  const duplicateMutation = useMutation({
    mutationFn: () => itemsApi.duplicate(
      id!,
      duplicateData.name || undefined,
      duplicateData.location_id || undefined
    ),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['items'] })
      setShowDuplicateModal(false)
      setDuplicateData({ name: '', location_id: '' })
      navigate(`/items/${result.id}`)
    },
  })

  const adjustQuantityMutation = useMutation({
    mutationFn: (amount: number) => itemsApi.adjustQuantity(id!, amount),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['item', id] })
    },
  })

  const setMaintenanceMutation = useMutation({
    mutationFn: (data: { intervalDays?: number; notes?: string }) =>
      itemsApi.setMaintenance(id!, data.intervalDays, data.notes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['item', id] })
    },
  })

  const recordMaintenanceMutation = useMutation({
    mutationFn: (notes?: string) => itemsApi.recordMaintenance(id!, notes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['item', id] })
    },
  })

  const addRelatedMutation = useMutation({
    mutationFn: (relatedId: string) => itemsApi.addRelatedItem(id!, relatedId),
    onSuccess: () => {
      refetchRelated()
      setShowRelatedModal(false)
      setRelatedSearchTerm('')
    },
  })

  const removeRelatedMutation = useMutation({
    mutationFn: (relatedId: string) => itemsApi.removeRelatedItem(id!, relatedId),
    onSuccess: () => {
      refetchRelated()
    },
  })

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="spinner w-8 h-8"></div>
      </div>
    )
  }

  if (!item) {
    return (
      <div className="empty-state">
        <Package className="empty-state-icon" />
        <p className="empty-state-title">Artikel nicht gefunden</p>
        <Link to="/items" className="btn btn-primary mt-4">
          Zurück zur Übersicht
        </Link>
      </div>
    )
  }

  const isCheckedOut = status?.status === 'checked_out'
  const needsMaintenance = item.maintenance_interval_days && item.next_maintenance_at && item.next_maintenance_at <= Date.now()
  const isLowStock = item.is_consumable && item.min_quantity !== undefined && item.quantity !== undefined && item.quantity <= item.min_quantity
  const warrantyExpiring = item.warranty_end_date && item.warranty_end_date <= Date.now() + 30 * 24 * 60 * 60 * 1000
  const warrantyExpired = item.warranty_end_date && item.warranty_end_date <= Date.now()

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <button onClick={() => navigate(-1)} className="btn btn-ghost btn-icon">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-surface-900">{item.name}</h1>
          {item.description && (
            <p className="text-surface-500 mt-1">{item.description}</p>
          )}
        </div>
        <button
          onClick={() => {
            setDuplicateData({
              name: `${item.name} (Kopie)`,
              location_id: item.location_id || '',
            })
            setShowDuplicateModal(true)
          }}
          className="btn btn-secondary"
          title="Artikel duplizieren"
        >
          <Copy className="w-4 h-4" />
        </button>
        <button
          onClick={() => {
            setEditData({
              name: item.name,
              description: item.description || '',
              location_id: item.location_id || '',
              tags: item.tags?.join(', ') || '',
              price: item.price?.toString() || '',
              purchase_date: item.purchase_date ? new Date(item.purchase_date).toISOString().split('T')[0] : '',
              is_consumable: item.is_consumable || false,
              quantity: item.quantity?.toString() || '',
              unit: item.unit || '',
              min_quantity: item.min_quantity?.toString() || '',
              maintenance_interval_days: item.maintenance_interval_days?.toString() || '',
              maintenance_notes: item.maintenance_notes || '',
              warranty_end_date: item.warranty_end_date ? new Date(item.warranty_end_date).toISOString().split('T')[0] : '',
              expected_lifetime_years: item.expected_lifetime_years?.toString() || '',
              depreciation_method: item.depreciation_method || 'none',
            })
            setShowEditModal(true)
          }}
          className="btn btn-secondary"
        >
          <Edit className="w-4 h-4" />
          <span className="hidden sm:inline ml-2">Bearbeiten</span>
        </button>
        <button
          onClick={() => {
            if (confirm('Artikel wirklich löschen?')) {
              deleteMutation.mutate()
            }
          }}
          className="btn btn-ghost text-danger-600 hover:bg-danger-50"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {/* Alerts */}
      {needsMaintenance && (
        <div className="alert alert-warning">
          <Wrench className="w-5 h-5 text-warning-600" />
          <div>
            <p className="font-medium text-warning-800">Wartung fällig</p>
            <p className="text-sm text-warning-700">
              Letzte Wartung: {item.last_maintenance_at
                ? format(new Date(item.last_maintenance_at), 'dd.MM.yyyy', { locale: de })
                : 'Nie'}
            </p>
          </div>
        </div>
      )}

      {isLowStock && (
        <div className="alert alert-danger">
          <AlertTriangle className="w-5 h-5 text-danger-600" />
          <div>
            <p className="font-medium text-danger-800">Niedriger Bestand</p>
            <p className="text-sm text-danger-700">
              Nur noch {item.quantity} {item.unit || 'Stk.'} vorhanden (Minimum: {item.min_quantity})
            </p>
          </div>
        </div>
      )}

      {warrantyExpired && (
        <div className="alert alert-danger">
          <Shield className="w-5 h-5 text-danger-600" />
          <div>
            <p className="font-medium text-danger-800">Garantie abgelaufen</p>
            <p className="text-sm text-danger-700">
              Die Garantie ist am {format(new Date(item.warranty_end_date!), 'dd.MM.yyyy', { locale: de })} abgelaufen.
            </p>
          </div>
        </div>
      )}

      {warrantyExpiring && !warrantyExpired && (
        <div className="alert alert-warning">
          <Shield className="w-5 h-5 text-warning-600" />
          <div>
            <p className="font-medium text-warning-800">Garantie läuft bald ab</p>
            <p className="text-sm text-warning-700">
              Die Garantie endet am {format(new Date(item.warranty_end_date!), 'dd.MM.yyyy', { locale: de })}.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          <div className="card">
            <h2 className="section-header mb-4">
              <Info className="w-5 h-5 text-primary-600" />
              Details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex items-center gap-3 p-3 bg-surface-50 rounded-xl">
                <MapPin className="w-5 h-5 text-surface-400" />
                <div>
                  <p className="text-xs text-surface-400">Standort</p>
                  {item.location_id ? (
                    <LocationBreadcrumb locationId={item.location_id} />
                  ) : (
                    <p className="text-surface-500">Nicht zugewiesen</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-3 p-3 bg-surface-50 rounded-xl">
                <History className="w-5 h-5 text-surface-400" />
                <div>
                  <p className="text-xs text-surface-400">Verwendungen</p>
                  <p className="font-medium text-surface-800">{item.usage_count}x</p>
                </div>
              </div>
              {item.last_used_at && (
                <div className="flex items-center gap-3 p-3 bg-surface-50 rounded-xl">
                  <Calendar className="w-5 h-5 text-surface-400" />
                  <div>
                    <p className="text-xs text-surface-400">Zuletzt verwendet</p>
                    <p className="font-medium text-surface-800">
                      {format(new Date(item.last_used_at), 'dd.MM.yyyy HH:mm', { locale: de })}
                    </p>
                  </div>
                </div>
              )}
              {item.barcode && (
                <div className="flex items-center gap-3 p-3 bg-surface-50 rounded-xl">
                  <Barcode className="w-5 h-5 text-surface-400" />
                  <div>
                    <p className="text-xs text-surface-400">Barcode</p>
                    <p className="font-medium text-surface-800 font-mono text-sm">{item.barcode}</p>
                  </div>
                </div>
              )}
              {item.price !== undefined && item.price !== null && (
                <div className="flex items-center gap-3 p-3 bg-surface-50 rounded-xl">
                  <Euro className="w-5 h-5 text-surface-400" />
                  <div>
                    <p className="text-xs text-surface-400">Preis</p>
                    <p className="font-medium text-surface-800">{item.price.toFixed(2)} €</p>
                  </div>
                </div>
              )}
              {item.purchase_date && (
                <div className="flex items-center gap-3 p-3 bg-surface-50 rounded-xl">
                  <Calendar className="w-5 h-5 text-surface-400" />
                  <div>
                    <p className="text-xs text-surface-400">Kaufdatum</p>
                    <p className="font-medium text-surface-800">
                      {format(new Date(item.purchase_date), 'dd.MM.yyyy', { locale: de })}
                    </p>
                  </div>
                </div>
              )}
              {item.nfc_tag_id && (
                <div className="flex items-center gap-3 p-3 bg-surface-50 rounded-xl">
                  <Nfc className="w-5 h-5 text-surface-400" />
                  <div>
                    <p className="text-xs text-surface-400">NFC-Tag</p>
                    <p className="font-medium text-surface-800 font-mono text-xs">{item.nfc_tag_id}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Tags */}
            {item.tags && item.tags.length > 0 && (
              <div className="mt-4 pt-4 border-t border-surface-100">
                <div className="flex items-center gap-2 flex-wrap">
                  <Tag className="w-4 h-4 text-surface-400" />
                  {item.tags.map((tag) => (
                    <span key={tag} className="badge badge-primary">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* History */}
          <div className="card">
            <h2 className="section-header mb-4">
              <History className="w-5 h-5 text-primary-600" />
              Verlauf
            </h2>
            {history && history.length > 0 ? (
              <ul className="space-y-1">
                {history.slice(0, 10).map((record) => (
                  <li key={record._id} className="flex items-center justify-between py-3 px-3 rounded-xl hover:bg-surface-50 transition-colors">
                    <div className="flex items-center gap-3">
                      <span className={`status-dot ${record.action === 'check_out' ? 'status-dot-checked-out' : 'status-dot-available'}`}></span>
                      <span className="text-surface-700">{record.action === 'check_out' ? 'Ausgecheckt' : 'Eingecheckt'}</span>
                      {record.note && <span className="text-sm text-surface-400">- {record.note}</span>}
                    </div>
                    <span className="text-xs text-surface-400">
                      {format(new Date(record.timestamp), 'dd.MM.yyyy HH:mm', { locale: de })}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-surface-400 text-center py-4">Keine Aktivitäten</p>
            )}
          </div>

          {/* Images */}
          <div className="card">
            <h2 className="section-header mb-4">
              <Upload className="w-5 h-5 text-primary-600" />
              Bilder
            </h2>
            <ImageUpload itemId={id!} images={item.images} />
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Status */}
          <div className="card">
            <h2 className="section-header mb-4">Status</h2>
            <div className={`p-4 rounded-xl mb-4 ${
              isCheckedOut ? 'bg-warning-50' : 'bg-success-50'
            }`}>
              <div className="flex items-center gap-2">
                <span className={`status-dot ${isCheckedOut ? 'status-dot-checked-out' : 'status-dot-available'}`}></span>
                <span className={`font-medium ${isCheckedOut ? 'text-warning-700' : 'text-success-700'}`}>
                  {isCheckedOut ? 'Ausgecheckt' : 'Verfügbar'}
                </span>
              </div>
            </div>
            <div className="flex gap-2">
              {isCheckedOut ? (
                <button
                  onClick={() => checkInMutation.mutate()}
                  className="btn btn-success flex-1"
                  disabled={checkInMutation.isPending}
                >
                  <LogIn className="w-4 h-4 mr-2" />
                  Einchecken
                </button>
              ) : (
                <button
                  onClick={() => checkOutMutation.mutate()}
                  className="btn btn-secondary flex-1"
                  disabled={checkOutMutation.isPending}
                >
                  <LogOut className="w-4 h-4 mr-2" />
                  Auschecken
                </button>
              )}
            </div>
          </div>

          {/* Consumable Stock */}
          {item.is_consumable && (
            <div className="card">
              <h2 className="section-header mb-4">
                <Package className="w-5 h-5 text-primary-600" />
                Bestand
              </h2>
              {isLowStock && (
                <div className="p-3 bg-danger-50 rounded-xl mb-4 flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-danger-600" />
                  <p className="text-sm font-medium text-danger-700">Niedriger Bestand!</p>
                </div>
              )}
              <div className="text-center mb-4">
                <p className="text-4xl font-bold text-surface-900">
                  {item.quantity ?? 0}
                  {item.unit && <span className="text-lg text-surface-500 ml-1">{item.unit}</span>}
                </p>
                {item.min_quantity !== undefined && (
                  <p className="text-sm text-surface-400 mt-1">
                    Mindestmenge: {item.min_quantity} {item.unit}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => adjustQuantityMutation.mutate(-1)}
                  className="btn btn-secondary flex-1"
                  disabled={adjustQuantityMutation.isPending || (item.quantity ?? 0) <= 0}
                >
                  <Minus className="w-4 h-4 mr-2" />
                  Entnehmen
                </button>
                <button
                  onClick={() => adjustQuantityMutation.mutate(1)}
                  className="btn btn-primary flex-1"
                  disabled={adjustQuantityMutation.isPending}
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Auffüllen
                </button>
              </div>
            </div>
          )}

          {/* Maintenance */}
          <div className="card">
            <h2 className="section-header mb-4">
              <Wrench className="w-5 h-5 text-primary-600" />
              Wartung
            </h2>
            {item.maintenance_interval_days && item.maintenance_interval_days > 0 ? (
              <div className="space-y-4">
                {needsMaintenance && (
                  <div className="p-3 bg-warning-50 rounded-xl flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-warning-600" />
                    <p className="text-sm font-medium text-warning-700">Wartung fällig!</p>
                  </div>
                )}
                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-between p-2 bg-surface-50 rounded-lg">
                    <span className="text-surface-500">Intervall</span>
                    <span className="font-medium text-surface-800">{item.maintenance_interval_days} Tage</span>
                  </div>
                  {item.last_maintenance_at && (
                    <div className="flex items-center justify-between p-2 bg-surface-50 rounded-lg">
                      <span className="text-surface-500">Letzte Wartung</span>
                      <span className="text-surface-800">{format(new Date(item.last_maintenance_at), 'dd.MM.yyyy', { locale: de })}</span>
                    </div>
                  )}
                  {item.next_maintenance_at && (
                    <div className={`flex items-center justify-between p-2 rounded-lg ${needsMaintenance ? 'bg-warning-50' : 'bg-surface-50'}`}>
                      <span className="text-surface-500">Nächste Wartung</span>
                      <span className={needsMaintenance ? 'text-warning-700 font-medium' : 'text-surface-800'}>
                        {format(new Date(item.next_maintenance_at), 'dd.MM.yyyy', { locale: de })}
                      </span>
                    </div>
                  )}
                  {item.maintenance_notes && (
                    <div className="pt-2 border-t border-surface-100">
                      <span className="text-surface-500 text-xs block mb-1">Hinweise</span>
                      <p className="text-surface-700">{item.maintenance_notes}</p>
                    </div>
                  )}
                </div>
                <button
                  onClick={() => {
                    if (confirm('Wartung als durchgeführt markieren?')) {
                      recordMaintenanceMutation.mutate(undefined)
                    }
                  }}
                  className="btn btn-primary w-full"
                  disabled={recordMaintenanceMutation.isPending}
                >
                  <CheckCircle className="w-4 h-4 mr-2" />
                  Wartung durchgeführt
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-surface-500">Keine Wartung konfiguriert</p>
                <p className="text-xs text-surface-400">
                  Bearbeite den Artikel, um ein Wartungsintervall festzulegen.
                </p>
              </div>
            )}
          </div>

          {/* Loan */}
          <div className="card">
            <h2 className="section-header mb-4">Verleih</h2>
            {activeLoan ? (
              <div className="space-y-3">
                <div className={`p-4 rounded-xl ${
                  activeLoan.expected_return_at && new Date(activeLoan.expected_return_at) < new Date()
                    ? 'bg-danger-50'
                    : 'bg-warning-50'
                }`}>
                  <p className={`font-medium mb-1 ${
                    activeLoan.expected_return_at && new Date(activeLoan.expected_return_at) < new Date()
                      ? 'text-danger-700'
                      : 'text-warning-700'
                  }`}>
                    {activeLoan.expected_return_at && new Date(activeLoan.expected_return_at) < new Date()
                      ? 'Überfällig!'
                      : 'Verliehen an'}
                  </p>
                  <p className="text-surface-800 font-medium">{activeLoan.borrower_name}</p>
                  {activeLoan.borrower_contact && (
                    <p className="text-sm text-surface-500">{activeLoan.borrower_contact}</p>
                  )}
                </div>
                <div className="text-sm text-surface-500 space-y-1">
                  <p>Seit {format(new Date(activeLoan.loaned_at), 'dd.MM.yyyy', { locale: de })}</p>
                  {activeLoan.expected_return_at && (
                    <p className={
                      new Date(activeLoan.expected_return_at) < new Date()
                        ? 'text-danger-600 font-medium'
                        : ''
                    }>
                      Rückgabe bis: {format(new Date(activeLoan.expected_return_at), 'dd.MM.yyyy', { locale: de })}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => returnLoanMutation.mutate()}
                  className="btn btn-primary w-full"
                  disabled={returnLoanMutation.isPending}
                >
                  Als zurückgegeben markieren
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowLoanModal(true)}
                className="btn btn-secondary w-full"
              >
                Verleihen
              </button>
            )}
          </div>

          {/* QR Code */}
          <div className="card">
            <h2 className="section-header mb-4">
              <QrCode className="w-5 h-5 text-primary-600" />
              QR-Code
            </h2>
            {showQRCode && qrCode ? (
              <div className="text-center">
                <img src={qrCode.image_base64} alt="QR Code" className="mx-auto mb-2 rounded-xl" />
                <p className="text-xs text-surface-400 font-mono break-all">{qrCode.qr_code}</p>
              </div>
            ) : (
              <button
                onClick={() => setShowQRCode(true)}
                className="btn btn-secondary w-full"
              >
                QR-Code anzeigen
              </button>
            )}
          </div>

          {/* Barcode */}
          {item.barcode && (
            <div className="card">
              <h2 className="section-header mb-4">
                <Barcode className="w-5 h-5 text-primary-600" />
                Barcode
              </h2>
              {showBarcode && barcodeData ? (
                <div className="text-center">
                  <img src={barcodeData.image_base64} alt="Barcode" className="mx-auto mb-2 max-w-full rounded" />
                  <p className="text-xs text-surface-400 font-mono">{barcodeData.barcode}</p>
                  <p className="text-xs text-surface-300">Typ: {barcodeData.barcode_type}</p>
                </div>
              ) : showBarcode && barcodeError ? (
                <p className="text-sm text-danger-500">Barcode konnte nicht generiert werden</p>
              ) : (
                <button
                  onClick={() => setShowBarcode(true)}
                  className="btn btn-secondary w-full"
                >
                  Barcode anzeigen
                </button>
              )}
            </div>
          )}

          {/* NFC */}
          <div className="card">
            <h2 className="section-header mb-4">
              <Nfc className="w-5 h-5 text-primary-600" />
              NFC-Tag
            </h2>
            {item.nfc_tag_id ? (
              <div className="space-y-3">
                <div className="p-3 bg-success-50 rounded-xl">
                  <p className="text-sm font-medium text-success-700">Tag zugewiesen</p>
                  <p className="text-xs text-success-600 font-mono mt-1 break-all">{item.nfc_tag_id}</p>
                </div>
                <button
                  onClick={() => {
                    if (confirm('NFC-Tag wirklich entfernen?')) {
                      removeNfcMutation.mutate()
                    }
                  }}
                  disabled={removeNfcMutation.isPending}
                  className="btn btn-danger w-full"
                >
                  Tag entfernen
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-surface-500">Kein NFC-Tag zugewiesen</p>
                <button
                  onClick={() => setShowNFCModal(true)}
                  className="btn btn-secondary w-full"
                >
                  NFC-Tag zuweisen
                </button>
              </div>
            )}
          </div>

          {/* Garantie */}
          {item.warranty_end_date && (
            <div className="card">
              <h2 className="section-header mb-4">
                <Shield className="w-5 h-5 text-primary-600" />
                Garantie
              </h2>
              <WarrantyBadge warrantyEndDate={item.warranty_end_date} />
            </div>
          )}

          {/* Wert / Abschreibung / Lebensdauer */}
          {(valuation || (item.expected_lifetime_years && item.purchase_date)) && (
            <div className="card">
              <h2 className="section-header mb-4">
                <TrendingDown className="w-5 h-5 text-primary-600" />
                Wert & Lebensdauer
              </h2>

              {/* Lebensdauer-Fortschritt */}
              {item.expected_lifetime_years && item.purchase_date && (
                <div className="mb-4">
                  <LifetimeProgress
                    purchaseDate={item.purchase_date}
                    expectedLifetimeYears={item.expected_lifetime_years}
                  />
                </div>
              )}

              {/* Wert-Informationen */}
              {valuation && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-2 bg-surface-50 rounded-lg">
                    <span className="text-surface-500 text-sm">Kaufpreis</span>
                    <span className="font-medium text-surface-800">{valuation.original_price.toFixed(2)} €</span>
                  </div>
                  <div className="flex items-center justify-between p-2 bg-primary-50 rounded-lg">
                    <span className="text-primary-600 text-sm">Aktueller Wert</span>
                    <span className="font-bold text-primary-700">{valuation.current_value.toFixed(2)} €</span>
                  </div>
                  {valuation.depreciated_amount > 0 && (
                    <>
                      <div className="flex items-center justify-between p-2 bg-surface-50 rounded-lg">
                        <span className="text-surface-500 text-sm">Abschreibung</span>
                        <span className="text-danger-600">-{valuation.depreciated_amount.toFixed(2)} €</span>
                      </div>
                      <div className="flex items-center justify-between p-2 bg-surface-50 rounded-lg">
                        <span className="text-surface-500 text-sm">Alter</span>
                        <span className="text-surface-800">{valuation.age_years.toFixed(1)} Jahre</span>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Verknüpfte Artikel */}
          <div className="card">
            <h2 className="section-header mb-4">
              <Link2 className="w-5 h-5 text-primary-600" />
              Verknüpfte Artikel
            </h2>
            {relatedItems && relatedItems.length > 0 ? (
              <div className="space-y-2">
                {relatedItems.map((related) => (
                  <div key={related._id} className="flex items-center justify-between p-2 bg-surface-50 rounded-lg">
                    <Link to={`/items/${related._id}`} className="text-sm text-primary-600 hover:underline truncate flex-1">
                      {related.name}
                    </Link>
                    <button
                      onClick={() => {
                        if (confirm(`Verknüpfung zu "${related.name}" entfernen?`)) {
                          removeRelatedMutation.mutate(related._id)
                        }
                      }}
                      className="text-surface-400 hover:text-danger-600 p-1"
                      disabled={removeRelatedMutation.isPending}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-surface-500 mb-3">Keine verknüpften Artikel</p>
            )}
            <button
              onClick={() => setShowRelatedModal(true)}
              className="btn btn-secondary w-full mt-3"
            >
              <Plus className="w-4 h-4 mr-2" />
              Artikel verknüpfen
            </button>
          </div>
        </div>
      </div>

      {/* Edit Modal */}
      {showEditModal && (
        <div className="modal-overlay">
          <div className="modal-content max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="modal-header">
              <h2 className="text-lg font-semibold text-surface-900">Artikel bearbeiten</h2>
              <button onClick={() => setShowEditModal(false)} className="btn btn-ghost btn-icon-sm">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                await updateMutation.mutateAsync(editData)
                const intervalDays = editData.maintenance_interval_days
                  ? parseInt(editData.maintenance_interval_days)
                  : undefined
                if (intervalDays !== item?.maintenance_interval_days || editData.maintenance_notes !== item?.maintenance_notes) {
                  await setMaintenanceMutation.mutateAsync({
                    intervalDays,
                    notes: editData.maintenance_notes || undefined,
                  })
                }
              }}
            >
              <div className="modal-body space-y-4">
                <div>
                  <label className="label">Name</label>
                  <input
                    type="text"
                    value={editData.name}
                    onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                    className="input"
                    required
                  />
                </div>
                <div>
                  <label className="label">Beschreibung</label>
                  <textarea
                    value={editData.description}
                    onChange={(e) => setEditData({ ...editData, description: e.target.value })}
                    className="input"
                    rows={3}
                  />
                </div>
                <div>
                  <label className="label">Standort</label>
                  <select
                    value={editData.location_id}
                    onChange={(e) => setEditData({ ...editData, location_id: e.target.value })}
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
                  <label className="label flex items-center gap-1">
                    <Tag className="w-4 h-4" />
                    Tags
                  </label>
                  <input
                    type="text"
                    value={editData.tags}
                    onChange={(e) => setEditData({ ...editData, tags: e.target.value })}
                    className="input"
                    placeholder="Werkzeug, Elektro, Küche (kommagetrennt)"
                  />
                  <p className="text-xs text-surface-400 mt-1">Mehrere Tags mit Komma trennen</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="label flex items-center gap-1">
                      <Euro className="w-4 h-4" />
                      Preis (€)
                    </label>
                    <input
                      type="number"
                      value={editData.price}
                      onChange={(e) => setEditData({ ...editData, price: e.target.value })}
                      className="input"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                    />
                  </div>
                  <div>
                    <label className="label flex items-center gap-1">
                      <Calendar className="w-4 h-4" />
                      Kaufdatum
                    </label>
                    <input
                      type="date"
                      value={editData.purchase_date}
                      onChange={(e) => setEditData({ ...editData, purchase_date: e.target.value })}
                      className="input"
                    />
                  </div>
                </div>

                <div className="divider"></div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="is_consumable"
                    checked={editData.is_consumable}
                    onChange={(e) => setEditData({ ...editData, is_consumable: e.target.checked })}
                    className="w-4 h-4 rounded border-surface-300 text-primary-600 focus:ring-primary-500"
                  />
                  <label htmlFor="is_consumable" className="text-sm font-medium text-surface-700">
                    Verbrauchsartikel mit Mengentracking
                  </label>
                </div>
                {editData.is_consumable && (
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <label className="label text-sm">Menge</label>
                      <input
                        type="number"
                        value={editData.quantity}
                        onChange={(e) => setEditData({ ...editData, quantity: e.target.value })}
                        className="input"
                        min="0"
                        step="0.1"
                      />
                    </div>
                    <div>
                      <label className="label text-sm">Einheit</label>
                      <input
                        type="text"
                        value={editData.unit}
                        onChange={(e) => setEditData({ ...editData, unit: e.target.value })}
                        className="input"
                        placeholder="Stk, ml, kg"
                      />
                    </div>
                    <div>
                      <label className="label text-sm">Mindestmenge</label>
                      <input
                        type="number"
                        value={editData.min_quantity}
                        onChange={(e) => setEditData({ ...editData, min_quantity: e.target.value })}
                        className="input"
                        min="0"
                        step="0.1"
                      />
                    </div>
                  </div>
                )}

                <div className="divider"></div>

                <h3 className="text-sm font-medium flex items-center gap-2 text-surface-700">
                  <Wrench className="w-4 h-4" />
                  Wartungsintervall
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="label text-sm">Intervall (Tage)</label>
                    <input
                      type="number"
                      value={editData.maintenance_interval_days}
                      onChange={(e) => setEditData({ ...editData, maintenance_interval_days: e.target.value })}
                      className="input"
                      min="0"
                      placeholder="z.B. 30, 90, 365"
                    />
                  </div>
                  <div>
                    <label className="label text-sm">Hinweise</label>
                    <input
                      type="text"
                      value={editData.maintenance_notes}
                      onChange={(e) => setEditData({ ...editData, maintenance_notes: e.target.value })}
                      className="input"
                      placeholder="z.B. Öl wechseln"
                    />
                  </div>
                </div>
                <p className="text-xs text-surface-400">
                  Bei Änderung des Intervalls wird der nächste Wartungstermin neu berechnet.
                </p>

                <div className="divider"></div>

                <h3 className="text-sm font-medium flex items-center gap-2 text-surface-700">
                  <Shield className="w-4 h-4" />
                  Garantie & Lebensdauer
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="label text-sm">Garantie bis</label>
                    <input
                      type="date"
                      value={editData.warranty_end_date}
                      onChange={(e) => setEditData({ ...editData, warranty_end_date: e.target.value })}
                      className="input"
                    />
                  </div>
                  <div>
                    <label className="label text-sm">Lebensdauer (Jahre)</label>
                    <input
                      type="number"
                      value={editData.expected_lifetime_years}
                      onChange={(e) => setEditData({ ...editData, expected_lifetime_years: e.target.value })}
                      className="input"
                      min="0"
                      step="0.5"
                      placeholder="z.B. 5, 10"
                    />
                  </div>
                </div>
                <div>
                  <label className="label text-sm">Abschreibungsmethode</label>
                  <select
                    value={editData.depreciation_method}
                    onChange={(e) => setEditData({ ...editData, depreciation_method: e.target.value as 'linear' | 'none' })}
                    className="input"
                  >
                    <option value="none">Keine Abschreibung</option>
                    <option value="linear">Linear</option>
                  </select>
                  <p className="text-xs text-surface-400 mt-1">
                    Bei linearer Abschreibung wird der Wert gleichmäßig über die Lebensdauer verringert.
                  </p>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="btn btn-secondary"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={updateMutation.isPending}
                >
                  <Save className="w-4 h-4 mr-2" />
                  {updateMutation.isPending ? 'Speichern...' : 'Speichern'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Loan Modal */}
      {showLoanModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2 className="text-lg font-semibold text-surface-900">Artikel verleihen</h2>
              <button onClick={() => setShowLoanModal(false)} className="btn btn-ghost btn-icon-sm">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                createLoanMutation.mutate()
              }}
            >
              <div className="modal-body space-y-4">
                <div>
                  <label className="label">Name des Ausleihers *</label>
                  <input
                    type="text"
                    value={loanData.borrower_name}
                    onChange={(e) => setLoanData({ ...loanData, borrower_name: e.target.value })}
                    className="input"
                    required
                  />
                </div>
                <div>
                  <label className="label">Kontakt</label>
                  <input
                    type="text"
                    value={loanData.borrower_contact}
                    onChange={(e) => setLoanData({ ...loanData, borrower_contact: e.target.value })}
                    className="input"
                    placeholder="Telefon, E-Mail, etc."
                  />
                </div>
                <div>
                  <label className="label">Rückgabe erwartet bis</label>
                  <input
                    type="date"
                    value={loanData.expected_return_at}
                    onChange={(e) => setLoanData({ ...loanData, expected_return_at: e.target.value })}
                    className="input"
                    min={new Date().toISOString().split('T')[0]}
                  />
                </div>
                <div>
                  <label className="label">Notizen</label>
                  <textarea
                    value={loanData.notes}
                    onChange={(e) => setLoanData({ ...loanData, notes: e.target.value })}
                    className="input"
                    rows={2}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  onClick={() => setShowLoanModal(false)}
                  className="btn btn-secondary"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={createLoanMutation.isPending}
                >
                  {createLoanMutation.isPending ? 'Speichern...' : 'Verleihen'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* NFC Modal */}
      {showNFCModal && (
        <NFCReader
          onRead={(tagId) => {
            assignNfcMutation.mutate(tagId)
          }}
          onClose={() => setShowNFCModal(false)}
        />
      )}

      {/* Duplicate Modal */}
      {showDuplicateModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2 className="text-lg font-semibold text-surface-900">Artikel duplizieren</h2>
              <button onClick={() => setShowDuplicateModal(false)} className="btn btn-ghost btn-icon-sm">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                duplicateMutation.mutate()
              }}
            >
              <div className="modal-body space-y-4">
                <p className="text-sm text-surface-500">
                  Erstellt eine Kopie von "{item.name}" mit neuem QR-Code. Bilder, Barcode und NFC-Tag werden nicht übernommen.
                </p>
                <div>
                  <label className="label">Name der Kopie</label>
                  <input
                    type="text"
                    value={duplicateData.name}
                    onChange={(e) => setDuplicateData({ ...duplicateData, name: e.target.value })}
                    className="input"
                    placeholder={`${item.name} (Kopie)`}
                  />
                </div>
                <div>
                  <label className="label">Standort</label>
                  <select
                    value={duplicateData.location_id}
                    onChange={(e) => setDuplicateData({ ...duplicateData, location_id: e.target.value })}
                    className="input"
                  >
                    <option value="">Gleicher Standort</option>
                    {locations?.map((loc) => (
                      <option key={loc._id} value={loc._id}>
                        {loc.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  onClick={() => setShowDuplicateModal(false)}
                  className="btn btn-secondary"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={duplicateMutation.isPending}
                >
                  <Copy className="w-4 h-4 mr-2" />
                  {duplicateMutation.isPending ? 'Wird erstellt...' : 'Duplizieren'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Related Items Modal */}
      {showRelatedModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2 className="text-lg font-semibold text-surface-900">Artikel verknüpfen</h2>
              <button onClick={() => { setShowRelatedModal(false); setRelatedSearchTerm('') }} className="btn btn-ghost btn-icon-sm">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="modal-body space-y-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400" />
                <input
                  type="text"
                  value={relatedSearchTerm}
                  onChange={(e) => setRelatedSearchTerm(e.target.value)}
                  className="input pl-10"
                  placeholder="Artikel suchen..."
                  autoFocus
                />
              </div>
              <div className="max-h-64 overflow-y-auto space-y-1">
                {allItems
                  ?.filter((i) =>
                    i._id !== id &&
                    !item.related_item_ids?.includes(i._id) &&
                    (relatedSearchTerm === '' || i.name.toLowerCase().includes(relatedSearchTerm.toLowerCase()))
                  )
                  .slice(0, 20)
                  .map((i) => (
                    <button
                      key={i._id}
                      onClick={() => addRelatedMutation.mutate(i._id)}
                      className="w-full text-left p-3 rounded-lg hover:bg-surface-50 transition-colors flex items-center justify-between"
                      disabled={addRelatedMutation.isPending}
                    >
                      <span className="text-surface-700">{i.name}</span>
                      <Plus className="w-4 h-4 text-primary-600" />
                    </button>
                  ))}
                {allItems?.filter((i) =>
                  i._id !== id &&
                  !item.related_item_ids?.includes(i._id) &&
                  (relatedSearchTerm === '' || i.name.toLowerCase().includes(relatedSearchTerm.toLowerCase()))
                ).length === 0 && (
                  <p className="text-center text-surface-400 py-4">Keine Artikel gefunden</p>
                )}
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                onClick={() => { setShowRelatedModal(false); setRelatedSearchTerm('') }}
                className="btn btn-secondary"
              >
                Schließen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
