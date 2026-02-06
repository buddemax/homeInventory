import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { authApi, authStorage } from '../api/client'
import type { AuthResponse, Household, Membership, User } from '../types'

interface AuthContextValue {
  user: User | null
  household: Household | null
  membership: Membership | null
  loading: boolean
  isAuthenticated: boolean
  login: (email: string, password: string) => Promise<void>
  register: (payload: { email: string; name: string; password: string; household_name?: string }) => Promise<void>
  logout: () => void
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

function applyAuthResponse(setter: (data: AuthResponse) => void, data: AuthResponse) {
  authStorage.setToken(data.access_token)
  setter(data)
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [household, setHousehold] = useState<Household | null>(null)
  const [membership, setMembership] = useState<Membership | null>(null)
  const [loading, setLoading] = useState(true)

  const applyAuth = (data: AuthResponse) => {
    setUser(data.user)
    setHousehold(data.household)
    setMembership(data.membership)
  }

  const refresh = async () => {
    const token = authStorage.getToken()
    if (!token) {
      setUser(null)
      setHousehold(null)
      setMembership(null)
      setLoading(false)
      return
    }

    try {
      const data = await authApi.me()
      applyAuthResponse(applyAuth, data)
    } catch {
      authStorage.clearToken()
      setUser(null)
      setHousehold(null)
      setMembership(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const login = async (email: string, password: string) => {
    const data = await authApi.login({ email, password })
    applyAuthResponse(applyAuth, data)
  }

  const register = async (payload: { email: string; name: string; password: string; household_name?: string }) => {
    const data = await authApi.register(payload)
    applyAuthResponse(applyAuth, data)
  }

  const logout = () => {
    authStorage.clearToken()
    setUser(null)
    setHousehold(null)
    setMembership(null)
  }

  const value = useMemo(
    () => ({
      user,
      household,
      membership,
      loading,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
      refresh,
    }),
    [user, household, membership, loading]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return ctx
}
