import { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { Lock, Mail, User, Home } from 'lucide-react'

export default function AuthPage() {
  const { login, register } = useAuth()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState({
    email: '',
    password: '',
    name: '',
    household: '',
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)

    try {
      if (mode === 'login') {
        await login(form.email, form.password)
      } else {
        await register({
          email: form.email,
          password: form.password,
          name: form.name,
          household_name: form.household || undefined,
        })
      }
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Anmeldung fehlgeschlagen')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-surface-50 via-white to-primary-50 px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-surface-900">Home Inventory</h1>
          <p className="text-surface-500 mt-2">Melde dich an, um dein Inventar zu verwalten</p>
        </div>

        <div className="card">
          <div className="flex items-center justify-between mb-6">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`flex-1 py-2 rounded-xl text-sm font-medium ${mode === 'login' ? 'bg-primary-600 text-white' : 'text-surface-600 hover:bg-surface-100'}`}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`flex-1 py-2 rounded-xl text-sm font-medium ${mode === 'register' ? 'bg-primary-600 text-white' : 'text-surface-600 hover:bg-surface-100'}`}
            >
              Registrieren
            </button>
          </div>

          {error && (
            <div className="alert alert-danger mb-4">
              <div className="text-sm text-danger-700">{error}</div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="label">Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-surface-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    className="input pl-9"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Max Mustermann"
                    required
                  />
                </div>
              </div>
            )}

            <div>
              <label className="label">E-Mail</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-surface-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  className="input pl-9"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="name@example.com"
                  required
                />
              </div>
            </div>

            <div>
              <label className="label">Passwort</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-surface-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  className="input pl-9"
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="••••••••"
                  required
                />
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label className="label">Haushalt (optional)</label>
                <div className="relative">
                  <Home className="w-4 h-4 text-surface-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    className="input pl-9"
                    value={form.household}
                    onChange={(e) => setForm({ ...form, household: e.target.value })}
                    placeholder="Mein Haushalt"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary w-full"
              disabled={submitting}
            >
              {submitting ? 'Bitte warten...' : mode === 'login' ? 'Anmelden' : 'Account erstellen'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
