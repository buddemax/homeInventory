import { Routes, Route, Link, useLocation } from 'react-router-dom'
import {
  Home,
  Package,
  MapPin,
  HandHeart,
  Settings,
  Menu,
  X,
  ShoppingCart,
  ClipboardList,
} from 'lucide-react'
import { useState } from 'react'
import Dashboard from './pages/Dashboard'
import Items from './pages/Items'
import ItemDetail from './pages/ItemDetail'
import Locations from './pages/Locations'
import Loans from './pages/Loans'
import ShoppingList from './pages/ShoppingList'
import Inventory from './pages/Inventory'
import SettingsPage from './pages/Settings'
import AuthPage from './pages/Auth'
import { useAuth } from './contexts/AuthContext'

const navItems = [
  { path: '/', label: 'Dashboard', icon: Home },
  { path: '/items', label: 'Artikel', icon: Package },
  { path: '/locations', label: 'Standorte', icon: MapPin },
  { path: '/loans', label: 'Verleih', icon: HandHeart },
  { path: '/shopping-list', label: 'Einkaufsliste', icon: ShoppingCart },
  { path: '/inventory', label: 'Inventur', icon: ClipboardList },
  { path: '/settings', label: 'Einstellungen', icon: Settings },
]

function App() {
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const { isAuthenticated, loading, user, household, logout } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="spinner w-8 h-8" />
      </div>
    )
  }

  if (!isAuthenticated) {
    return <AuthPage />
  }

  return (
    <div className="min-h-screen flex bg-surface-50">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col w-72 bg-white border-r border-surface-100 shadow-soft">
        {/* Logo Area */}
        <div className="p-6 bg-gradient-to-br from-primary-50 to-white border-b border-surface-100">
          <h1 className="text-xl font-bold text-primary-600">Home Inventory</h1>
          <p className="text-sm text-surface-500 mt-0.5">Hausinventar-Verwaltung</p>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-4">
          <ul className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon
              const isActive = location.pathname === item.path ||
                (item.path !== '/' && location.pathname.startsWith(item.path))
              return (
                <li key={item.path}>
                  <Link
                    to={item.path}
                    className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 ${
                      isActive
                        ? 'bg-primary-50 text-primary-700 border-l-4 border-primary-600 -ml-1 pl-5 font-medium'
                        : 'text-surface-600 hover:bg-surface-50 hover:text-surface-900'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${isActive ? 'text-primary-600' : ''}`} />
                    {item.label}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>

        {/* Footer */}
        <div className="p-4 border-t border-surface-100">
          <div className="px-4 py-3 bg-surface-50 rounded-xl space-y-2">
            <div>
              <p className="text-xs text-surface-500 font-medium">{household?.name}</p>
              <p className="text-xs text-surface-400">{user?.name}</p>
            </div>
            <button onClick={logout} className="btn btn-ghost btn-sm w-full">Abmelden</button>
            <p className="text-xs text-surface-400">Version 1.0.0</p>
          </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-sm border-b border-surface-100 px-4 py-3 flex items-center justify-between shadow-soft">
        <div>
          <h1 className="text-lg font-bold text-primary-600">Home Inventory</h1>
          {household?.name && <p className="text-xs text-surface-500">{household.name}</p>}
        </div>
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="p-2 text-surface-600 hover:bg-surface-100 rounded-xl transition-colors"
        >
          {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-surface-900/50 backdrop-blur-sm"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Mobile Drawer */}
      <div
        className={`md:hidden fixed top-0 left-0 bottom-0 z-50 w-72 bg-white shadow-soft-xl transform transition-transform duration-300 ease-out ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Mobile Logo */}
        <div className="p-6 bg-gradient-to-br from-primary-50 to-white border-b border-surface-100">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold text-primary-600">Home Inventory</h1>
              <p className="text-sm text-surface-500 mt-0.5">Hausinventar</p>
            </div>
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="p-2 text-surface-400 hover:text-surface-600 hover:bg-surface-100 rounded-xl transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Mobile Navigation */}
        <nav className="flex-1 p-4">
          <ul className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon
              const isActive = location.pathname === item.path ||
                (item.path !== '/' && location.pathname.startsWith(item.path))
              return (
                <li key={item.path}>
                  <Link
                    to={item.path}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 px-4 py-3.5 rounded-xl transition-all duration-200 ${
                      isActive
                        ? 'bg-primary-50 text-primary-700 border-l-4 border-primary-600 -ml-1 pl-5 font-medium'
                        : 'text-surface-600 hover:bg-surface-50'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${isActive ? 'text-primary-600' : ''}`} />
                    {item.label}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>

        {/* Mobile Footer */}
        <div className="p-4 border-t border-surface-100">
          <div className="px-4 py-3 bg-surface-50 rounded-xl space-y-2">
            <div>
              <p className="text-xs text-surface-500 font-medium">{household?.name}</p>
              <p className="text-xs text-surface-400">{user?.name}</p>
            </div>
            <button onClick={() => { logout(); setMobileMenuOpen(false) }} className="btn btn-ghost btn-sm w-full">Abmelden</button>
            <p className="text-xs text-surface-400">Version 1.0.0</p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 md:pt-0 pt-16 min-h-screen">
        <div className="p-4 md:p-8 max-w-7xl mx-auto">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/items" element={<Items />} />
            <Route path="/items/:id" element={<ItemDetail />} />
            <Route path="/locations" element={<Locations />} />
            <Route path="/loans" element={<Loans />} />
            <Route path="/shopping-list" element={<ShoppingList />} />
            <Route path="/inventory" element={<Inventory />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </div>
      </main>
    </div>
  )
}

export default App
