import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle, Clock, User, Package, Edit, X, Trash2 } from 'lucide-react'
import { format, isPast } from 'date-fns'
import { de } from 'date-fns/locale'
import { loansApi, itemsApi } from '../api/client'
import type { Loan, Item } from '../types'

function LoanCard({
  loan,
  item,
  onReturn,
  onEdit,
  onDelete,
}: {
  loan: Loan
  item?: Item
  onReturn: (id: string) => void
  onEdit: (loan: Loan) => void
  onDelete: (id: string) => void
}) {
  const isOverdue = loan.expected_return_at && isPast(new Date(loan.expected_return_at)) && !loan.returned_at
  const isReturned = !!loan.returned_at

  return (
    <div className={`card border-l-4 ${
      isReturned ? 'border-success-500' : isOverdue ? 'border-danger-500' : 'border-warning-500'
    }`}>
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-3 flex-1">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-surface-400" />
            {item ? (
              <Link to={`/items/${item._id}`} className="font-semibold text-surface-900 hover:text-primary-600 transition-colors">
                {item.name}
              </Link>
            ) : (
              <span className="font-semibold text-surface-500">Unbekannter Artikel</span>
            )}
          </div>
          <div className="flex items-center gap-2 text-sm text-surface-600">
            <User className="w-4 h-4 text-surface-400" />
            <span className="font-medium">{loan.borrower_name}</span>
            {loan.borrower_contact && (
              <span className="text-surface-400">({loan.borrower_contact})</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm text-surface-500">
            <span>Verliehen am: {format(new Date(loan.loaned_at), 'dd.MM.yyyy', { locale: de })}</span>
            {loan.expected_return_at && (
              <span className={isOverdue && !isReturned ? 'text-danger-600 font-medium' : ''}>
                Rückgabe: {format(new Date(loan.expected_return_at), 'dd.MM.yyyy', { locale: de })}
              </span>
            )}
          </div>
          {loan.notes && (
            <p className="text-sm text-surface-500 italic">{loan.notes}</p>
          )}
        </div>

        <div className="flex flex-col items-end gap-3">
          {/* Status Badge */}
          {isReturned ? (
            <span className="badge badge-success">
              <CheckCircle className="w-3.5 h-3.5" />
              Zurückgegeben
            </span>
          ) : isOverdue ? (
            <span className="badge badge-danger">
              <AlertTriangle className="w-3.5 h-3.5" />
              Überfällig
            </span>
          ) : (
            <span className="badge badge-warning">
              <Clock className="w-3.5 h-3.5" />
              Verliehen
            </span>
          )}

          {/* Actions */}
          <div className="flex items-center gap-2">
            {!isReturned && (
              <button
                onClick={() => onEdit(loan)}
                className="btn btn-ghost btn-icon-sm"
                title="Bearbeiten"
              >
                <Edit className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={() => {
                if (confirm('Leihgabe wirklich löschen?')) {
                  onDelete(loan._id)
                }
              }}
              className="btn btn-ghost btn-icon-sm text-danger-600 hover:bg-danger-50"
              title="Löschen"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            {!isReturned && (
              <button
                onClick={() => onReturn(loan._id)}
                className={`btn btn-sm ${isOverdue ? 'btn-primary' : 'btn-secondary'}`}
              >
                Rückgabe
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function Loans() {
  const queryClient = useQueryClient()
  const [filter, setFilter] = useState<'all' | 'active' | 'overdue' | 'returned'>('active')
  const [editingLoan, setEditingLoan] = useState<Loan | null>(null)
  const [editData, setEditData] = useState({
    borrower_name: '',
    borrower_contact: '',
    expected_return_at: '',
    notes: '',
  })

  const { data: loans, isLoading } = useQuery({
    queryKey: ['loans'],
    queryFn: () => loansApi.list(),
  })

  const { data: overdueLoans } = useQuery({
    queryKey: ['loans-overdue'],
    queryFn: loansApi.getOverdue,
  })

  const { data: items } = useQuery({
    queryKey: ['items-for-loans'],
    queryFn: () => itemsApi.list(),
  })

  const returnMutation = useMutation({
    mutationFn: (id: string) => loansApi.markReturned(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['loans'] })
      queryClient.invalidateQueries({ queryKey: ['loans-overdue'] })
    },
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: typeof editData }) =>
      loansApi.update(id, {
        borrower_name: data.borrower_name,
        borrower_contact: data.borrower_contact || undefined,
        expected_return_at: data.expected_return_at
          ? new Date(data.expected_return_at).getTime()
          : undefined,
        notes: data.notes || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['loans'] })
      queryClient.invalidateQueries({ queryKey: ['loans-overdue'] })
      setEditingLoan(null)
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => loansApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['loans'] })
      queryClient.invalidateQueries({ queryKey: ['loans-overdue'] })
    },
  })

  const handleEdit = (loan: Loan) => {
    setEditData({
      borrower_name: loan.borrower_name,
      borrower_contact: loan.borrower_contact || '',
      expected_return_at: loan.expected_return_at
        ? new Date(loan.expected_return_at).toISOString().split('T')[0]
        : '',
      notes: loan.notes || '',
    })
    setEditingLoan(loan)
  }

  const getItemById = (id: string) => items?.find((item) => item._id === id)

  const filteredLoans = loans?.filter((loan) => {
    switch (filter) {
      case 'active':
        return !loan.returned_at
      case 'overdue':
        return !loan.returned_at && loan.expected_return_at && isPast(new Date(loan.expected_return_at))
      case 'returned':
        return !!loan.returned_at
      default:
        return true
    }
  })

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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Verleih</h1>
          <p className="text-surface-500 mt-1">Verwalte ausgeliehene Artikel</p>
        </div>
        {overdueLoans && overdueLoans.length > 0 && (
          <div className="alert alert-danger py-2 px-4">
            <AlertTriangle className="w-5 h-5 text-danger-600" />
            <span className="font-medium text-danger-800">
              {overdueLoans.length} überfällig{overdueLoans.length !== 1 ? 'e' : ''} Leihgabe{overdueLoans.length !== 1 ? 'n' : ''}
            </span>
          </div>
        )}
      </div>

      {/* Filter Pills */}
      <div className="flex gap-2 flex-wrap">
        {(['all', 'active', 'overdue', 'returned'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`filter-pill ${filter === f ? 'filter-pill-active' : 'filter-pill-inactive'}`}
          >
            {f === 'all' && 'Alle'}
            {f === 'active' && 'Aktiv'}
            {f === 'overdue' && 'Überfällig'}
            {f === 'returned' && 'Zurückgegeben'}
          </button>
        ))}
      </div>

      {/* Loans List */}
      {filteredLoans && filteredLoans.length > 0 ? (
        <div className="space-y-4">
          {filteredLoans.map((loan) => (
            <LoanCard
              key={loan._id}
              loan={loan}
              item={getItemById(loan.item_id)}
              onReturn={(id) => returnMutation.mutate(id)}
              onEdit={handleEdit}
              onDelete={(id) => deleteMutation.mutate(id)}
            />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <Package className="empty-state-icon" />
          <p className="empty-state-title">
            {filter === 'active' && 'Keine aktiven Leihgaben'}
            {filter === 'overdue' && 'Keine überfälligen Leihgaben'}
            {filter === 'returned' && 'Keine zurückgegebenen Leihgaben'}
            {filter === 'all' && 'Keine Leihgaben vorhanden'}
          </p>
          <p className="empty-state-description">
            Artikel können über die Artikeldetailseite verliehen werden.
          </p>
        </div>
      )}

      {/* Edit Modal */}
      {editingLoan && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2 className="text-lg font-semibold text-surface-900">Leihgabe bearbeiten</h2>
              <button
                onClick={() => setEditingLoan(null)}
                className="btn btn-ghost btn-icon-sm"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                updateMutation.mutate({ id: editingLoan._id, data: editData })
              }}
            >
              <div className="modal-body space-y-4">
                <div>
                  <label className="label">Name des Ausleihers *</label>
                  <input
                    type="text"
                    value={editData.borrower_name}
                    onChange={(e) => setEditData({ ...editData, borrower_name: e.target.value })}
                    className="input"
                    required
                  />
                </div>
                <div>
                  <label className="label">Kontakt</label>
                  <input
                    type="text"
                    value={editData.borrower_contact}
                    onChange={(e) => setEditData({ ...editData, borrower_contact: e.target.value })}
                    className="input"
                    placeholder="Telefon, E-Mail, etc."
                  />
                </div>
                <div>
                  <label className="label">Rückgabe erwartet bis</label>
                  <input
                    type="date"
                    value={editData.expected_return_at}
                    onChange={(e) => setEditData({ ...editData, expected_return_at: e.target.value })}
                    className="input"
                  />
                </div>
                <div>
                  <label className="label">Notizen</label>
                  <textarea
                    value={editData.notes}
                    onChange={(e) => setEditData({ ...editData, notes: e.target.value })}
                    className="input"
                    rows={2}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  onClick={() => setEditingLoan(null)}
                  className="btn btn-secondary"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={updateMutation.isPending}
                >
                  {updateMutation.isPending ? 'Speichern...' : 'Speichern'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
