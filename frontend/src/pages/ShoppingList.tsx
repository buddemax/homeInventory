import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ShoppingCart, Package, Download, Check, CheckSquare, Square, FileText } from 'lucide-react'
import { Link } from 'react-router-dom'
import { itemsApi } from '../api/client'

export default function ShoppingList() {
  const [checkedItems, setCheckedItems] = useState<Set<string>>(new Set())

  const { data: shoppingList, isLoading } = useQuery({
    queryKey: ['shopping-list'],
    queryFn: itemsApi.getShoppingList,
  })

  const toggleItem = (itemId: string) => {
    setCheckedItems((prev) => {
      const next = new Set(prev)
      if (next.has(itemId)) {
        next.delete(itemId)
      } else {
        next.add(itemId)
      }
      return next
    })
  }

  const toggleAll = () => {
    if (!shoppingList) return
    if (checkedItems.size === shoppingList.length) {
      setCheckedItems(new Set())
    } else {
      setCheckedItems(new Set(shoppingList.map((item) => item.item_id)))
    }
  }

  const exportAsText = () => {
    if (!shoppingList) return
    const uncheckedItems = shoppingList.filter((item) => !checkedItems.has(item.item_id))
    const text = uncheckedItems
      .map((item) => `- ${item.name}: ${item.needed_quantity} ${item.unit || 'Stk.'}`)
      .join('\n')

    const blob = new Blob([`Einkaufsliste\n${'='.repeat(40)}\n\n${text}`], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'einkaufsliste.txt'
    a.click()
    URL.revokeObjectURL(url)
  }

  const exportAsCsv = () => {
    if (!shoppingList) return
    const uncheckedItems = shoppingList.filter((item) => !checkedItems.has(item.item_id))
    const csv = [
      ['Artikel', 'Benötigte Menge', 'Einheit', 'Aktueller Bestand', 'Mindestmenge'].join(';'),
      ...uncheckedItems.map((item) =>
        [item.name, item.needed_quantity, item.unit || 'Stk.', item.current_quantity, item.min_quantity].join(';')
      ),
    ].join('\n')

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'einkaufsliste.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="spinner w-8 h-8"></div>
      </div>
    )
  }

  const uncheckedCount = shoppingList ? shoppingList.filter((item) => !checkedItems.has(item.item_id)).length : 0

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-surface-900">Einkaufsliste</h1>
          <p className="text-surface-500 mt-1">
            {shoppingList?.length || 0} Artikel mit niedrigem Bestand
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={exportAsText} className="btn btn-secondary" disabled={!shoppingList?.length}>
            <FileText className="w-4 h-4 mr-2" />
            Text
          </button>
          <button onClick={exportAsCsv} className="btn btn-secondary" disabled={!shoppingList?.length}>
            <Download className="w-4 h-4 mr-2" />
            CSV
          </button>
        </div>
      </div>

      {/* List */}
      {shoppingList && shoppingList.length > 0 ? (
        <div className="card">
          {/* Header Row */}
          <div className="flex items-center justify-between p-3 border-b border-surface-100">
            <button
              onClick={toggleAll}
              className="flex items-center gap-2 text-sm text-surface-600 hover:text-surface-900"
            >
              {checkedItems.size === shoppingList.length ? (
                <CheckSquare className="w-5 h-5 text-primary-600" />
              ) : (
                <Square className="w-5 h-5" />
              )}
              {checkedItems.size === shoppingList.length ? 'Alle abwählen' : 'Alle auswählen'}
            </button>
            {checkedItems.size > 0 && (
              <span className="text-sm text-surface-500">
                {checkedItems.size} von {shoppingList.length} abgehakt
              </span>
            )}
          </div>

          {/* Items */}
          <ul className="divide-y divide-surface-100">
            {shoppingList.map((item) => {
              const isChecked = checkedItems.has(item.item_id)
              return (
                <li
                  key={item.item_id}
                  className={`flex items-center gap-4 p-4 transition-colors ${
                    isChecked ? 'bg-surface-50' : 'hover:bg-surface-50'
                  }`}
                >
                  <button
                    onClick={() => toggleItem(item.item_id)}
                    className="flex-shrink-0"
                  >
                    {isChecked ? (
                      <div className="w-6 h-6 rounded-full bg-success-500 flex items-center justify-center">
                        <Check className="w-4 h-4 text-white" />
                      </div>
                    ) : (
                      <div className="w-6 h-6 rounded-full border-2 border-surface-300" />
                    )}
                  </button>
                  <div className="flex-1 min-w-0">
                    <Link
                      to={`/items/${item.item_id}`}
                      className={`font-medium hover:text-primary-600 ${
                        isChecked ? 'text-surface-400 line-through' : 'text-surface-900'
                      }`}
                    >
                      {item.name}
                    </Link>
                    <p className={`text-sm ${isChecked ? 'text-surface-300' : 'text-surface-500'}`}>
                      Bestand: {item.current_quantity} / Minimum: {item.min_quantity} {item.unit || 'Stk.'}
                    </p>
                  </div>
                  <div className={`text-right ${isChecked ? 'text-surface-300' : ''}`}>
                    <p className={`text-lg font-bold ${isChecked ? 'text-surface-400' : 'text-primary-600'}`}>
                      {item.needed_quantity}
                    </p>
                    <p className="text-xs text-surface-400">{item.unit || 'Stk.'}</p>
                  </div>
                </li>
              )
            })}
          </ul>

          {/* Summary */}
          <div className="p-4 bg-surface-50 border-t border-surface-100">
            <div className="flex items-center justify-between">
              <span className="text-surface-600">
                {uncheckedCount > 0 ? (
                  <>Noch <strong>{uncheckedCount}</strong> Artikel zu besorgen</>
                ) : (
                  <span className="text-success-600 font-medium">Alle Artikel abgehakt!</span>
                )}
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="empty-state">
          <ShoppingCart className="empty-state-icon" />
          <p className="empty-state-title">Alles auf Lager</p>
          <p className="empty-state-description">
            Alle Verbrauchsartikel sind über ihrer Mindestmenge.
          </p>
          <Link to="/items" className="btn btn-primary mt-4">
            <Package className="w-4 h-4 mr-2" />
            Artikel anzeigen
          </Link>
        </div>
      )}
    </div>
  )
}
