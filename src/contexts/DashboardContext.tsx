'use client'

// Shared auth/client context for the dashboard.
//
// Root cause of the multi-second dashboard load times (July 2026 perf
// investigation): every dashboard page independently called
// supabase.auth.getUser() (a real network round-trip) and independently
// re-fetched the `clients` table, even though dashboard/layout.tsx already
// fetched both. On a small Supabase compute tier (max_connections=60), those
// redundant concurrent requests queue for DB connections — that's what was
// actually costing multiple seconds per page load, not query execution
// (confirmed fast via pg_stat_statements) and not missing indexes (already
// fixed separately).
//
// This context fetches user + advisor + clients ONCE in the layout and
// exposes them to every child page. Pages that need client-specific data
// (fact_finding, family_members, etc.) still fetch that themselves — only
// the redundant auth/clients calls are centralized here.

import { createContext, useContext, useEffect, useState, useCallback, Dispatch, SetStateAction } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'

export interface Advisor {
  id: string
  name: string | null
  firm: string | null
  email: string | null
  status: string | null
  [key: string]: any
}

export interface ClientRow {
  id: string
  advisor_id: string
  name: string
  dob: string | null
  gender: string | null
  age: number | null
  start_year: number | null
  notes: string | null
  client_folder_url: string | null
  created_at: string
  updated_at: string
  [key: string]: any
}

interface DashboardContextValue {
  user: any | null
  advisor: Advisor | null
  clients: ClientRow[]
  activeClient: ClientRow | null
  activeClientId: string | null
  spouseNames: Record<string, string>
  // True until the initial auth/advisor/clients fetch resolves (or redirects
  // to /auth). Child pages should hold their own loading state until this
  // clears before firing client-specific fetches.
  authLoading: boolean
  setActiveClient: Dispatch<SetStateAction<ClientRow | null>>
  setClients: Dispatch<SetStateAction<ClientRow[]>>
  setAdvisor: Dispatch<SetStateAction<Advisor | null>>
  setSpouseNames: Dispatch<SetStateAction<Record<string, string>>>
  // Patches fields on the active client both in `activeClient` and in the
  // matching row of `clients`, so the sidebar and any page reading either
  // stay in sync after an update (e.g. renaming a client on the Executive
  // Summary page now updates the sidebar label too).
  updateActiveClientFields: (fields: Partial<ClientRow>) => void
}

const DashboardContext = createContext<DashboardContextValue | null>(null)

// Selected client, remembered for this browser tab only (sessionStorage): it
// survives a refresh, but a new tab or a new login starts with none selected.
const TAB_CLIENT_KEY = 'activeClientId'
function readTabClient(): string | null {
  try { return sessionStorage.getItem(TAB_CLIENT_KEY) } catch { return null }
}
function saveTabClient(id: string | null) {
  try {
    if (id) sessionStorage.setItem(TAB_CLIENT_KEY, id)
    else sessionStorage.removeItem(TAB_CLIENT_KEY)
  } catch {}
}

export function useDashboard(): DashboardContextValue {
  const ctx = useContext(DashboardContext)
  if (!ctx) throw new Error('useDashboard must be used within a DashboardProvider')
  return ctx
}

export function DashboardProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any>(null)
  const [advisor, setAdvisor] = useState<Advisor | null>(null)
  const [clients, setClients] = useState<ClientRow[]>([])
  const [activeClient, setActiveClient] = useState<ClientRow | null>(null)
  const [spouseNames, setSpouseNames] = useState<Record<string, string>>({})
  const [authLoading, setAuthLoading] = useState(true)
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => { checkAuth() }, [])

  // Forget the selection on any sign-out (button or idle timeout).
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT') saveTabClient(null)
    })
    return () => subscription.unsubscribe()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Only after loading, so the initial empty state can't wipe the saved id.
  useEffect(() => {
    if (!authLoading) saveTabClient(activeClient?.id ?? null)
  }, [activeClient?.id, authLoading])

  async function checkAuth() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { saveTabClient(null); router.push('/auth'); return }
    // advisors and clients both depend only on the authenticated user (RLS
    // scopes clients to the requesting advisor), not on each other — fire
    // them together instead of waiting for the approval check to resolve
    // first. If the advisor turns out not to be approved we just discard
    // the clients result below; the query itself is harmless.
    const [{ data: adv }, { data: cls }] = await Promise.all([
      supabase.from('advisors').select('*').eq('id', user.id).maybeSingle(),
      supabase.from('clients').select('*').order('name', { ascending: true }),
    ])
    // Re-check approval status on every load, not just at login — otherwise a
    // suspended advisor with an existing session keeps full access until it
    // expires. This also covers advisors who never got approved in the first place.
    if (!adv || adv.status !== 'approved') {
      await supabase.auth.signOut()
      router.push('/auth')
      return
    }
    // Firm and phone are mandatory profile fields (no DB-level constraint —
    // the handle_new_user() signup trigger only sets id/name/email, so a
    // NOT NULL constraint on firm would break every new signup). Enforced
    // here instead: any advisor missing either field is sent to onboarding
    // to complete their profile before they can use the dashboard.
    if (!adv.firm || !adv.phone) {
      router.push('/onboarding')
      return
    }
    setUser(user)
    setAdvisor(adv)
    // Ping last_active_at at most once per 24h — cheap "is this advisor
    // actually using the app" signal for the Admin Hub, distinct from
    // auth.users.last_sign_in_at (which only reflects login, not usage).
    // Fire-and-forget: never block dashboard rendering on this.
    const lastActive = adv.last_active_at ? new Date(adv.last_active_at).getTime() : 0
    if (Date.now() - lastActive > 24 * 60 * 60 * 1000) {
      fetch('/api/update-last-active', { method: 'POST' }).catch(() => {})
    }
    if (cls) {
      setClients(cls)
      // No auto-select on a new session: the advisor picks a client from the
      // sidebar. A refresh of the same tab brings back the one they were on,
      // provided it is still in their client list.
      const clientIds = cls.map((c: any) => c.id)
      if (clientIds.length > 0) {
        const { data: spouses } = await supabase.from('family_members').select('client_id, name').eq('relationship', 'Spouse').in('client_id', clientIds)
        if (spouses) {
          const map: Record<string, string> = {}
          spouses.forEach((s: any) => { if (s.name) map[s.client_id] = s.name })
          setSpouseNames(map)
        }
      }
      const savedId = readTabClient()
      const saved = savedId ? cls.find((c: any) => c.id === savedId) : null
      if (saved) setActiveClient(saved)
    }
    setAuthLoading(false)
  }

  const updateActiveClientFields = useCallback((fields: Partial<ClientRow>) => {
    setActiveClient(prev => (prev ? { ...prev, ...fields } : prev))
    setClients(prev => prev.map(c => (activeClient && c.id === activeClient.id ? { ...c, ...fields } : c)))
  }, [activeClient])

  const value: DashboardContextValue = {
    user,
    advisor,
    clients,
    activeClient,
    activeClientId: activeClient?.id ?? null,
    spouseNames,
    authLoading,
    setActiveClient,
    setClients,
    setAdvisor,
    setSpouseNames,
    updateActiveClientFields,
  }

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>
}