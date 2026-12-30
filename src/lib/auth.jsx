import { createContext, useContext, useEffect, useState } from 'react'
import { api, setToken, getToken } from './api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [ready, setReady] = useState(false)

  async function refresh() {
    const data = await api.me()
    setSession(data)
    return data
  }

  useEffect(() => {
    if (!getToken()) {
      setReady(true)
      return
    }
    refresh()
      .catch(() => setToken(''))
      .finally(() => setReady(true))
  }, [])

  async function enter(result) {
    setToken(result.token)
    const data = await refresh()
    return data
  }

  function logout() {
    setToken('')
    setSession(null)
  }

  return (
    <AuthContext.Provider value={{ session, profile: session?.profile, ready, enter, refresh, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
