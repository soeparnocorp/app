'use client'
import { useState, useEffect, useCallback } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { ArrowLeft, Bell, Brain, Camera, Chats, DotsThree, GearSix, List, LockKey, Moon, PencilSimple, Phone, SignOut, Trash, Translate, User } from '@phosphor-icons/react'
import Privacy from './settings/Privacy'
import Account from './settings/Account'
import Call from './call/CreateCall'
export type Session = { id: string; title: string }
export type SidebarProps = { mobile?: boolean; sessions: Session[]; activeId: string; onSelect?: (id: string) => void; onNewChat?: () => void; onCollapse?: () => void; onExpand?: () => void; onOpenSettings?: () => void; onCloseMobile?: () => void; onDeleteSession?: (id: string) => void; onRenameSession?: (id: string, title: string) => void; settingsOpen?: boolean; onSettingsOpenChange?: (open: boolean) => void; callOpen?: boolean; onCallOpenChange?: (open: boolean) => void }
type GuardUser = { id: string; username?: string; yourname?: string; avatar?: string | null; props?: Record<string, any> }
type AuthState = { loading: boolean; loggedIn: boolean; hasSession: boolean; code: string | null; user: GuardUser | null; lastChecked: string; source: string }
const TOKEN_KEY = 'token'
const USERS = 'authentication'
const THEME_KEY = 'theme'
const LANGUAGE_KEY = 'language'
const AUTH_URL = 'https://auth.soeparnocorp.web.id'
function getSession() {
  if (typeof window === 'undefined') return null
  return localStorage.getItem(TOKEN_KEY)
}
function broadcastLogout() {
  localStorage.removeItem(TOKEN_KEY)
  try { localStorage.setItem(THEME_KEY, 'light') } catch {}
  try { localStorage.setItem(LANGUAGE_KEY, 'en') } catch {}
  try { document.documentElement.setAttribute('data-theme', 'light') } catch {}
  try { document.documentElement.setAttribute('lang', 'en') } catch {}
  try { new BroadcastChannel(USERS).postMessage(null) } catch {}
  window.dispatchEvent(new CustomEvent('session-changed', { detail: null }))
}
function listenForSession(cb: (v: string | null) => void) {
  const ch = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(USERS) : null
  const onMsg = (e: MessageEvent) => cb(e.data)
  const onStorage = (e: StorageEvent) => { if (e.key === TOKEN_KEY) cb(e.newValue) }
  const onCustom = (e: Event) => cb((e as CustomEvent).detail)
  ch?.addEventListener('message', onMsg)
  window.addEventListener('storage', onStorage)
  window.addEventListener('session-changed', onCustom)
  return () => {
    ch?.removeEventListener('message', onMsg)
    ch?.close()
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('session-changed', onCustom)
  }
}
function parseUserFromValue(value: string | null): GuardUser | null {
  if (!value) return null
  try {
    const part = value.split('.')[1]
    if (!part) return null
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/')
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
    const payload = JSON.parse(atob(padded))
    const p = payload.properties || payload || {}
    return { id: String(p.id || payload.sub || payload.id || ''), username: p.username || p.email || '', yourname: p.yourname || p.name || p.email || p.username || '', avatar: p.avatar || p.avatar_url || null, props: p }
  } catch { return null }
}
function toAuthState(value: string | null): AuthState {
  const loggedIn = Boolean(value)
  return { loading: false, loggedIn, hasSession: loggedIn, code: value, user: parseUserFromValue(value), lastChecked: new Date().toLocaleTimeString(), source: 'localStorage: token' }
}
export function SessionItem({ session, active, onSelect, onDelete, onRename }: { session: Session; active: boolean; onSelect?: () => void; onDelete?: () => void; onRename?: (title: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(session.title)
  const [menuOpen, setMenuOpen] = useState(false)
  const displayTitle = title || 'Untitled chat'
  if (editing) {
    return (
      <input className="w-full h-10 px-2.5 rounded-xl border border-ob-border-active bg-ob-base-200 text-ob-base-300 text-sm outline-none" defaultValue={displayTitle} autoFocus onFocus={(e) => e.target.select()} onBlur={(e) => { const v = e.target.value.trim(); if (v) { setTitle(v); onRename?.(v) } setEditing(false) }} onKeyDown={(e) => { if (e.key === 'Enter') { const v = (e.target as HTMLInputElement).value.trim(); if (v) { setTitle(v); onRename?.(v) } setEditing(false) } if (e.key === 'Escape') setEditing(false) }} />
    )
  }
  return (
    <div className={`group relative flex items-center h-10 px-2.5 rounded-xl text-sm text-ob-base-300 cursor-pointer hover:bg-ob-base-300 ${active ? 'bg-ob-base-300' : ''}`} onClick={onSelect}>
      <div className="flex-1 min-w-0 overflow-hidden whitespace-nowrap text-ellipsis leading-[18px]">{displayTitle}</div>
      <div className="hidden group-hover:flex data-[active=true]:flex shrink-0 ml-1" data-active={active} onClick={(e) => e.stopPropagation()}>
        <div className="relative">
          <button className="btn btn-ghost add-size-sm square" aria-label="More" onClick={() => setMenuOpen(!menuOpen)}><DotsThree size={20} weight="bold" /></button>
          {menuOpen && (
            <div className="absolute right-0 top-8 z-50 min-w-[140px] bg-ob-base-100 text-ob-base-300 border border-ob-border rounded-xl shadow-lg p-1.5 flex flex-col">
              <button className="flex items-center gap-2 text-left px-2.5 py-2 rounded-lg text-[13px] hover:bg-ob-base-300" onClick={() => { setMenuOpen(false); setEditing(true) }}><PencilSimple size={16} /> Rename</button>
              <button className="flex items-center gap-2 text-left px-2.5 py-2 rounded-lg text-[13px] text-ob-destructive hover:bg-ob-base-300" onClick={() => { setMenuOpen(false); onDelete?.() }}><Trash size={16} /> Delete</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
export function CollapsedSidebar({ onExpand, onNewChat }: { onExpand?: () => void; onNewChat?: () => void }) {
  return (
    <div className="flex gap-2 p-3">
      <button className="btn btn-ghost add-size-base square" title="Expand" onClick={onExpand}><List size={22} /></button>
      <button className="flex items-center justify-center size-12 rounded-full cursor-pointer text-white bg-[radial-gradient(circle_at_30%_25%,#BFE9FF_0%,#00C6FF_28%,#4248C7_62%,#15166F_100%)] shadow-[0_8px_24px_rgba(0,198,255,0.45)]" title="New chat" onClick={onNewChat}><Brain size={22} weight="fill" /></button>
    </div>
  )
}
export function SidebarSettings({ auth, profile, onClose, onRecheck, onLogout, onDeleteAccount }: { auth: AuthState; profile?: { avatar?: string | null; yourname?: string; username?: string } | null; onClose?: () => void; onRecheck?: () => void; onLogout?: () => void; onDeleteAccount?: () => void }) {
  const [view, setView] = useState<'menu' | 'account' | 'privacy'>('menu')
  const user = auth.user
  const displayAvatar = profile?.avatar ?? user?.avatar ?? null
  const displayYourname = profile?.yourname || user?.yourname || ''
  const displayUsername = profile?.username || user?.username || ''
  const handleBack = () => { if (view !== 'menu') { setView('menu'); return } onClose?.() }
  if (view === 'privacy') {
    return <Privacy auth={auth} onBack={handleBack} onRecheck={onRecheck} onLogout={onLogout} onDeleteAccount={onDeleteAccount} />
  }
  if (view === 'account') {
    return <Account token={auth.code} userId={user?.id || ''} email={user?.props?.email || user?.username || ''} onBack={handleBack} onSaved={onRecheck} />
  }
  return (
    <div className="flex flex-col h-full w-full bg-ob-base-100 text-ob-base-300">
      <div className="flex items-center gap-2 px-3 py-2.5 border-b border-ob-border">
        <button className="size-9 grid place-items-center rounded-full hover:bg-ob-base-300 shrink-0 md:hidden" aria-label="Back" onClick={onClose}><ArrowLeft size={20} weight="bold" /></button>
        <div className="text-[18px] font-bold leading-none truncate">Settings</div>
      </div>
      <div className="flex-1 overflow-y-auto">
        <div className="flex items-center gap-3 px-4 py-4 border-b border-ob-border">
          {displayAvatar ? <img src={displayAvatar} alt={displayYourname || displayUsername || 'User'} className="size-14 rounded-full object-cover bg-ob-base-400 shrink-0" /> : <div className="size-14 rounded-full bg-ob-base-400 grid place-items-center shrink-0"><Camera size={22} className="text-ob-base-100" /></div>}
          <div className="min-w-0">
            <div className="text-[16px] font-bold truncate">{displayYourname || '-'}</div>
            <div className="text-[13px] text-ob-base-100 truncate">@{displayUsername || '-'}</div>
          </div>
        </div>
        <button className="w-full flex items-center gap-3 px-4 py-3 text-left border-b border-ob-border hover:bg-ob-base-300" onClick={() => setView('account')}>
          <User size={22} className="shrink-0" />
          <span className="flex-1 min-w-0"><span className="block text-[15px] font-medium">Account</span><span className="block text-[13px] text-ob-base-100">Privacy, security, change email</span></span>
        </button>
        <button className="w-full flex items-center gap-3 px-4 py-3 text-left border-b border-ob-border hover:bg-ob-base-300" onClick={() => setView('privacy')}>
          <LockKey size={22} className="shrink-0" />
          <span className="flex-1 min-w-0"><span className="block text-[15px] font-medium">Privacy</span><span className="block text-[13px] text-ob-base-100">Block contacts, disappearing messages</span></span>
        </button>
        <button className="w-full flex items-center gap-3 px-4 py-3 text-left border-b border-ob-border hover:bg-ob-base-300">
          <Moon size={22} className="shrink-0" />
          <span className="flex-1 min-w-0"><span className="block text-[15px] font-medium">Appearance</span><span className="block text-[13px] text-ob-base-100">Theme, chat wallpaper</span></span>
        </button>
        <button className="w-full flex items-center gap-3 px-4 py-3 text-left border-b border-ob-border hover:bg-ob-base-300">
          <Translate size={22} className="shrink-0" />
          <span className="flex-1 min-w-0"><span className="block text-[15px] font-medium">Language</span><span className="block text-[13px] text-ob-base-100">EN-US</span></span>
        </button>
        <button className="w-full flex items-center gap-3 px-4 py-3 text-left border-b border-ob-border hover:bg-ob-base-300">
          <Bell size={22} className="shrink-0" />
          <span className="flex-1 min-w-0"><span className="block text-[15px] font-medium">Notifications</span><span className="block text-[13px] text-ob-base-100">Message, group &amp; call tones</span></span>
        </button>
        <button className="w-full flex items-center gap-3 px-4 py-3 text-left text-ob-destructive hover:bg-ob-base-300" onClick={onLogout}>
          <SignOut size={22} className="shrink-0" />
          <span className="text-[15px] font-medium">Logout</span>
        </button>
      </div>
    </div>
  )
}
export function Sidebar({ onNewChat, settingsOpen, onSettingsOpenChange, callOpen, onCallOpenChange }: SidebarProps) {
  const router = useRouter()
  const pathname = usePathname()
  const [auth, setAuth] = useState<AuthState>(() => toAuthState(getSession()))
  const [internalSettingsOpen, setInternalSettingsOpen] = useState(false)
  const [internalCallOpen, setInternalCallOpen] = useState(false)
  const [profile, setProfile] = useState<{ avatar?: string | null; yourname?: string; username?: string } | null>(null)
  const refreshAuth = useCallback(() => { setAuth(toAuthState(getSession())) }, [])
  const handleLogout = useCallback(() => { broadcastLogout(); setAuth(toAuthState(null)) }, [])
  const handleDeleteAccount = useCallback(() => { broadcastLogout(); setAuth(toAuthState(null)) }, [])
  useEffect(() => {
    refreshAuth()
    const unsub = listenForSession((value) => { setAuth(toAuthState(value || null)) })
    return unsub
  }, [refreshAuth])
  useEffect(() => {
    if (!auth.code || !auth.user?.id) { setProfile(null); return }
    fetch(`${AUTH_URL}/users`, { headers: { Authorization: `Bearer ${auth.code}` } }).then(async (res) => { const data = await res.json() as { users?: Array<{ id: string; avatar?: string | null; yourname?: string | null; username?: string | null; email?: string | null }> }; return data.users || [] }).then((users) => { const found = users.find((u) => String(u.id) === String(auth.user?.id)) || users.find((u) => u.email === auth.user?.props?.email) || null; if (found) setProfile({ avatar: found.avatar || null, yourname: found.yourname || '', username: found.username || '' }) }).catch(() => {})
  }, [auth.code, auth.user])
  useEffect(() => {
    if (typeof window !== 'undefined') {
      ;(window as any).whoasked_auth = { token: auth.code, user: auth.user, loggedIn: auth.loggedIn }
      window.dispatchEvent(new CustomEvent('whoasked-auth-changed', { detail: { token: auth.code, user: auth.user } }))
    }
  }, [auth])
  const isSettingsOpen = settingsOpen ?? internalSettingsOpen
  const setSettingsOpen = (v: boolean) => { setInternalSettingsOpen(v); onSettingsOpenChange?.(v) }
  const handleToggleSettings = () => setSettingsOpen(!isSettingsOpen)
  const handleCloseSettings = () => setSettingsOpen(false)
  const isCallOpen = callOpen ?? internalCallOpen
  const setCallOpen = (v: boolean) => { setInternalCallOpen(v); onCallOpenChange?.(v) }
  const handleCloseCall = () => setCallOpen(false)
  const handleGoChat = () => { handleCloseSettings(); handleCloseCall(); router.push('/') }
  const handleGoCall = () => { handleCloseSettings(); setCallOpen(true) }
  const handleAvatar = () => { refreshAuth(); setSettingsOpen(!isSettingsOpen) }
  const avatarNode = auth.user?.avatar ? <img src={auth.user.avatar} alt={auth.user.yourname || auth.user.username || 'User'} className="w-full h-full object-cover" /> : <span>{auth.user?.yourname?.[0]?.toUpperCase() || auth.user?.username?.[0]?.toUpperCase() || '?'}</span>
  const isSettings = isSettingsOpen
  const isCall = isCallOpen
  const isChat = !isSettings && !isCall
  return (
    <div className="flex h-full bg-ob-base-100 text-ob-base-300 max-md:block max-md:h-auto">
      <div className="flex flex-col items-center shrink-0 w-[72px] h-full py-3 bg-ob-base-100 border-r border-ob-border max-md:hidden">
        <button className={`btn btn-ghost add-size-base square ${isChat ? 'bg-ob-base-300' : ''}`} title="Chat" aria-label="Chat" onClick={handleGoChat}><Chats size={24} /></button>
        <button className={`btn btn-ghost add-size-base square ${isCall ? 'bg-ob-base-300' : ''}`} title="Call" aria-label="Call" onClick={handleGoCall}><Phone size={24} /></button>
        <button className="flex items-center justify-center size-12 rounded-full cursor-pointer text-white bg-[radial-gradient(circle_at_30%_25%,#BFE9FF_0%,#00C6FF_28%,#4248C7_62%,#15166F_100%)] shadow-[0_8px_24px_rgba(0,198,255,0.45)]" title="New chat" aria-label="New chat" onClick={onNewChat}><Brain size={28} weight="fill" /></button>
        <div className="flex-1" />
        <button className={`btn btn-ghost add-size-base square ${isSettings ? 'bg-ob-base-300' : ''}`} title="Settings" aria-label="Settings" onClick={handleToggleSettings}><GearSix size={24} /></button>
        <button className={`size-10 rounded-full bg-ob-base-400 text-ob-base-300 flex items-center justify-center font-bold text-base mt-2 overflow-hidden shrink-0 cursor-pointer p-0`} title={auth.user?.yourname || auth.user?.username || 'Profile'} aria-label="Profile" onClick={handleAvatar}>{avatarNode}</button>
      </div>
      {isSettingsOpen && (
        <div className="shrink-0 h-full w-[30vw] min-w-[280px] max-w-[420px] bg-ob-base-100 border-r border-ob-border max-md:fixed max-md:inset-0 max-md:z-[60] max-md:w-full max-md:max-w-none max-md:border-r-0">
          <SidebarSettings auth={auth} profile={profile} onClose={handleCloseSettings} onRecheck={refreshAuth} onLogout={handleLogout} onDeleteAccount={handleDeleteAccount} />
        </div>
      )}
      {isCallOpen && (
        <div className="shrink-0 h-full w-[30vw] min-w-[280px] max-w-[420px] bg-ob-base-100 border-r border-ob-border max-md:fixed max-md:inset-0 max-md:z-[60] max-md:w-full max-md:max-w-none max-md:border-r-0">
          <Call onClose={handleCloseCall} />
        </div>
      )}
      <div className="hidden max-md:flex fixed left-0 right-0 bottom-0 z-50 items-center justify-between h-16 px-4 pb-[env(safe-area-inset-bottom)] bg-ob-base-100 border-t border-ob-border">
        <button className={`btn btn-ghost add-size-base square ${isChat ? 'bg-ob-base-300' : ''}`} aria-label="Chat" onClick={handleGoChat}><Chats size={26} /></button>
        <button className={`btn btn-ghost add-size-base square ${isCall ? 'bg-ob-base-300' : ''}`} aria-label="Call" onClick={handleGoCall}><Phone size={26} /></button>
        <button className="flex items-center justify-center size-10 rounded-full text-white bg-[radial-gradient(circle_at_30%_25%,#BFE9FF_0%,#00C6FF_28%,#4248C7_62%,#15166F_100%)] shadow-[0_8px_24px_rgba(0,198,255,0.45)]" aria-label="New chat" onClick={() => { onNewChat?.() }}><Brain size={20} weight="fill" /></button>
        <button className={`btn btn-ghost add-size-base square ${isSettings ? 'bg-ob-base-300' : ''}`} aria-label="Settings" onClick={handleToggleSettings}><GearSix size={26} /></button>
        <button className="size-10 rounded-full bg-ob-base-400 flex items-center justify-center font-bold text-sm overflow-hidden shrink-0 cursor-pointer" aria-label="Profile" onClick={handleAvatar}>{avatarNode}</button>
      </div>
    </div>
  )
}
export function MobileSidebar({ open, sessions, activeId, onSelect, onNewChat, onOpenSettings, onCloseMobile, onDeleteSession, onRenameSession }: { open: boolean; sessions: Session[]; activeId: string; onSelect?: (id: string) => void; onNewChat?: () => void; onOpenSettings?: () => void; onCloseMobile?: () => void; onDeleteSession?: (id: string) => void; onRenameSession?: (id: string, title: string) => void }) {
  if (!open) return null
  return (<Sidebar sessions={sessions} activeId={activeId} onSelect={onSelect} onNewChat={onNewChat} onOpenSettings={onOpenSettings} onCloseMobile={onCloseMobile} onDeleteSession={onDeleteSession} onRenameSession={onRenameSession} />)
}
