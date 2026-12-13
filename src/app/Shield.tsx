"use client"

import { Suspense, useEffect, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { ChatText, Phone, Heart, Globe, LockKey } from '@phosphor-icons/react/dist/ssr'
import { REGIONS } from '@/context/Regional'

const AUTH_URL = 'https://auth.soeparnocorp.web.id'
const APP_URL = 'https://app.soeparnocorp.web.id/'
const MAIN_URL = 'https://soeparnocorp.web.id/'
const TOKEN_KEY = 'token'
const USERS = 'authentication'
const THEME_KEY = 'theme'
const LANGUAGE_KEY = 'language'

function getSession() {
  if (typeof window === 'undefined') return null
  return localStorage.getItem(TOKEN_KEY)
}
function broadcastSession(token: string) {
  localStorage.setItem(TOKEN_KEY, token)
  try { new BroadcastChannel(USERS).postMessage(token) } catch {}
  window.dispatchEvent(new CustomEvent('session-changed', { detail: token }))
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
export type UserProfile = {
  username: string | null
  yourname: string | null
  date_of_birth: string | null
  avatar: string | null
  header: string | null
  headline: string | null
  about: string | null
  socials: string | null
  location: string | null
}
function ShieldInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null)
  const [isVisible, setIsVisible] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [isProfileLoading, setIsProfileLoading] = useState(false)
  const [formUsername, setFormUsername] = useState('')
  const [formYourname, setFormYourname] = useState('')
  const [formDob, setFormDob] = useState('')
  const [formLocation, setFormLocation] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [isStandalone, setIsStandalone] = useState<boolean | null>(null)
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null)
  const [isInstalling, setIsInstalling] = useState(false)
  const [isInstalled, setIsInstalled] = useState(false)
  const [showLogo, setShowLogo] = useState(true)
  useEffect(() => {
    const interval = setInterval(() => setShowLogo(prev => !prev), 2500)
    return () => clearInterval(interval)
  }, [])
  useEffect(() => {
    const cleanup = listenForSession((value) => {
      setIsLoggedIn(!!value)
      setIsVisible(true)
    })
    return cleanup
  }, [])
  useEffect(() => {
    if (pathname.startsWith('/@') || pathname.startsWith('/u/') || pathname === '/callback') {
      setIsVisible(false)
      return
    }
    const checkStandalone = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as unknown as { standalone?: boolean }).standalone === true
    setIsStandalone(checkStandalone)
    const notifLink = searchParams.get('source') === 'pwa' || searchParams.get('installed') === '1' || searchParams.get('from') === 'notification'
    const launchedFromPwa = notifLink
    if (launchedFromPwa || checkStandalone) {
      setIsInstalled(true)
      localStorage.setItem('whoasked-installed', '1')
    }
    const valueInUrl = searchParams.get('token')
    if (valueInUrl) {
      broadcastSession(valueInUrl)
      const url = new URL(window.location.href)
      url.searchParams.delete('token')
      window.history.replaceState({}, '', url.toString())
    }
    const session = getSession()
    if (valueInUrl || session) { setIsLoggedIn(true); setIsVisible(true); return }
    setIsLoggedIn(false)
    setIsVisible(true)
    const handleBeforeInstallPrompt = (e: Event) => { e.preventDefault(); if (localStorage.getItem('whoasked-installed') === '1') return; setDeferredPrompt(e) }
    const handleAppInstalled = () => {
      setDeferredPrompt(null)
    }
    const handleDisplayModeChange = () => {
      const standalone = window.matchMedia('(display-mode: standalone)').matches
      if (standalone) {
        setIsInstalled(true)
        setIsInstalling(false)
        setIsStandalone(true)
        localStorage.setItem('whoasked-installed', '1')
      }
    }
    const media = window.matchMedia('(display-mode: standalone)')
    media.addEventListener('change', handleDisplayModeChange)
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)
    return () => {
      media.removeEventListener('change', handleDisplayModeChange)
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [pathname, searchParams])
  useEffect(() => {
    if (!isInstalling) return
    const notifLink = searchParams.get('source') === 'pwa' || searchParams.get('installed') === '1' || searchParams.get('from') === 'notification'
    if (notifLink) {
      setIsInstalled(true)
      setIsInstalling(false)
      localStorage.setItem('whoasked-installed', '1')
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'whoasked-installed' && e.newValue === '1') {
        setIsInstalled(true)
        setIsInstalling(false)
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [isInstalling, searchParams])
  useEffect(() => {
    if (!isLoggedIn) return
    const session = getSession()
    if (!session) return
    setIsProfileLoading(true)
    fetch(`${AUTH_URL}/settings`, { headers: { Authorization: `Bearer ${session}` } })
      .then(async (res) => {
        if (res.status === 401) { broadcastLogout(); setIsLoggedIn(false); return null }
        return (await res.json()) as { success: boolean; user?: UserProfile }
      })
      .then((data) => {
        if (data?.success && data.user) {
          setProfile(data.user)
          setFormUsername(data.user.username || '')
          setFormYourname(data.user.yourname || '')
          setFormDob(data.user.date_of_birth || '')
          setFormLocation(data.user.location || '')
        }
      })
      .catch(() => {})
      .finally(() => setIsProfileLoading(false))
  }, [isLoggedIn])
  const handleInstallClick = async () => {
    if (isInstalled) { window.open(APP_URL, '_blank', 'noopener'); return }
    if (!deferredPrompt || isInstalling) return
    setIsInstalling(true)
    deferredPrompt.prompt()
    const { outcome } = await deferredPrompt.userChoice
    if (outcome === 'accepted') { setDeferredPrompt(null) }
    else setIsInstalling(false)
  }
  const handleLoginClick = () => { setIsLoading(true); setTimeout(() => { window.location.href = '/api/auth/login' }, 800) }
  const handleSaveProfile = async () => {
    if (!formUsername.trim() || !formYourname.trim() || !formDob || !formLocation.trim()) return
    const session = getSession()
    if (!session) return
    setIsSaving(true)
    try {
      const res = await fetch(`${AUTH_URL}/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session}` },
        body: JSON.stringify({ username: formUsername, yourname: formYourname, date_of_birth: formDob, avatar: profile?.avatar || null, header: profile?.header || null, headline: profile?.headline || null, about: profile?.about || null, socials: profile?.socials || null, location: formLocation }),
      })
      if (res.ok) window.location.reload()
      else alert('Failed to save profile.')
    } catch { alert('Error saving profile.') }
    finally { setIsSaving(false) }
  }
  if (!isVisible || isLoggedIn === null || isStandalone === null) return null
  if (isLoading || (isLoggedIn && isProfileLoading)) {
    return (
      <div className="fixed inset-0 z-[900] flex items-center justify-center bg-ob-base-100 text-ob-base-300">
        <svg className="animate-refresh" width="40" height="40" viewBox="0 0 24 24" fill="none"><circle opacity="0.25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path opacity="0.75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" /></svg>
      </div>
    )
  }
  if (isLoggedIn) {
    if (!profile || (!profile.username || !profile.yourname || !profile.date_of_birth || !profile.location)) {
      return (
        <div className="fixed inset-0 bg-ob-base-100 flex items-center justify-center z-[900]">
          <div className="bg-ob-base-100 text-ob-base-300 w-full max-w-[400px] p-[18px] box-border">
            <h3 className="m-0 mb-2 text-xl leading-[26px] font-bold text-center">Complete Your Profile</h3>
            <p className="text-xs leading-[18px] text-ob-base-100 m-0 mb-4 text-center">Please fill in your details to continue.</p>
            <div className="mb-3"><label className="block text-xs font-medium text-ob-base-100 mb-1">Username</label><input type="text" value={formUsername} onChange={(e) => setFormUsername(e.target.value)} placeholder="e.g. johndoe" className="add-focus add-size-base w-full rounded-xl border border-ob-border bg-ob-base-200 text-ob-base-300 outline-none px-3" /></div>
            <div className="mb-3"><label className="block text-xs font-medium text-ob-base-100 mb-1">Your Name</label><input type="text" value={formYourname} onChange={(e) => setFormYourname(e.target.value)} placeholder="e.g. John Doe" className="add-focus add-size-base w-full rounded-xl border border-ob-border bg-ob-base-200 text-ob-base-300 outline-none px-3" /></div>
            <div className="mb-3"><label className="block text-xs font-medium text-ob-base-100 mb-1">Date of Birth</label><input type="date" value={formDob} onChange={(e) => setFormDob(e.target.value)} className="add-focus add-size-base w-full rounded-xl border border-ob-border bg-ob-base-200 text-ob-base-300 outline-none px-3" /></div>
            <div className="mb-3"><label className="block text-xs font-medium text-ob-base-100 mb-1">Location</label><select value={formLocation} onChange={(e) => setFormLocation(e.target.value)} className="add-focus add-size-base w-full rounded-xl border border-ob-border bg-ob-base-200 text-ob-base-300 outline-none px-3 appearance-none"><option value="">Select Location</option>{REGIONS.map((r) => (<option key={r.code} value={r.code}>{r.nativeName} - {r.label}</option>))}</select></div>
            <button onClick={handleSaveProfile} disabled={isSaving || !formUsername.trim() || !formYourname.trim() || !formDob || !formLocation.trim()} className="btn btn-primary add-size-base w-full mt-1">{isSaving ? 'Saving...' : 'Continue'}</button>
          </div>
        </div>
      )
    }
    return <>{children}</>
  }
  if (!isStandalone) {
    return (
      <div className="fixed inset-0 bg-ob-base-100 flex items-center justify-center z-[900]">
        <div className="bg-ob-base-100 text-ob-base-300 w-full max-w-[400px] p-[18px] box-border text-center">
          <div className="flex justify-center items-center gap-4 mb-4">
            <svg width="72" height="72" viewBox="0 0 24 24" fill="currentColor"><path d="M17.523 15.3414c-.5511 0-.9993-.4486-.9993-.9997s.4482-.9993.9993-.9993c.5511 0 .9993.4482.9993.9993.0004.5511-.4482.9997-.9993.9997m-11.046 0c-.5511 0-.9993-.4486-.9993-.9997s.4482-.9993.9993-.9993c.5511 0 .9993.4482.9993.9993 0 .5511-.4482.9997-.9993.9997m11.4045-6.02l1.9973-3.4592a.416.416 0 00-.1521-.5676.416.416 0 00-.5676.1521l-2.0223 3.503C15.5902 8.2439 13.8533 7.8508 12 7.8508s-3.5902.3931-5.1367 1.0493L4.841 5.3978a.416.416 0 00-.5677-.1521.416.416 0 00-.1521.5676l1.9973 3.4592C2.6889 11.1867.3432 14.6589 0 18.761h24c-.3435-4.1021-2.6891-7.5743-6.1185-9.4396" /></svg>
            <svg width="72" height="72" viewBox="0 0 24 24" fill="currentColor"><path d="M17.05 20.28c-.98.95-2.05.86-3.08.4-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.4C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.74 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.53 4.14l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" /></svg>
          </div>
          <button onClick={handleInstallClick} disabled={isInstalling || (!deferredPrompt && !isInstalled)} className="btn btn-primary add-size-base w-full">{isInstalled ? 'OPEN' : isInstalling ? 'INSTALLING...' : 'INSTALL'}</button>
          <p className="text-xs leading-[18px] text-ob-base-100 m-0 mt-2 text-center">Progressive Web App</p>
        </div>
      </div>
    )
  }
  return (
    <div className="fixed inset-0 bg-ob-base-100 flex items-center justify-center z-[900]">
      <div className="bg-ob-base-100 text-ob-base-300 w-full max-w-[400px] p-[18px] box-border text-center">
        <div className="relative w-40 h-40 flex items-center justify-center mb-2 mx-auto">
          <img src="/android-chrome-192x192.png" alt="WhoAsked Logo" className={`w-24 h-24 rounded-3xl shadow-xl absolute z-10 bg-white transition-all duration-500 ${showLogo ? 'opacity-100 scale-100' : 'opacity-0 scale-75'}`} />
          <div className={`absolute w-full h-full transition-all duration-500 ${!showLogo ? 'opacity-100 scale-100' : 'opacity-0 scale-75'}`}>
            <ChatText size={120} weight="fill" className="absolute top-6 left-2 text-neutral-200 rotate-[-8deg]" />
            <Phone size={28} weight="fill" className="absolute top-2 left-4 text-neutral-400 rotate-[-15deg]" />
            <Heart size={26} weight="fill" className="absolute bottom-10 left-0 text-neutral-400" />
            <Globe size={50} weight="fill" className="absolute top-0 right-0 text-neutral-300" />
            <LockKey size={36} weight="fill" className="absolute bottom-2 right-4 text-neutral-400" />
          </div>
        </div>
        <h3 className="m-0 mb-2 text-xl leading-[26px] font-bold text-center">Welcome to WhoAsked</h3>
        <p className="text-xs leading-[18px] text-ob-base-100 m-0 mb-4 text-center">By continuing, you agree to our <a href={MAIN_URL} target="_blank" rel="noopener noreferrer" className="text-ob-base-300 underline">Terms &amp; Conditions</a></p>
        <button onClick={handleLoginClick} disabled={isLoading} className="btn btn-primary add-size-base w-full">Agree and continue</button>
      </div>
    </div>
  )
}
export default function Shield({ children }: { children: React.ReactNode }) {
  return (<Suspense fallback={null}><ShieldInner>{children}</ShieldInner></Suspense>)
}
