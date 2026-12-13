'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
type WSMessage = { type: string; userId?: string; chatId?: string; message?: unknown }
type WSContextValue = { isConnected: boolean; onlineUsers: string[]; userId: string | null; lastMessage: WSMessage | null; send: (msg: unknown) => void }
const WSContext = createContext<WSContextValue>({ isConnected: false, onlineUsers: [], userId: null, lastMessage: null, send: () => {} })
const TOKEN_KEY = 'token'
const WS_URL = 'wss://auth.soeparnocorp.web.id/ws'
function getToken() {
  if (typeof window === 'undefined') return null
  return localStorage.getItem(TOKEN_KEY)
}
function getUserIdFromToken(value: string | null) {
  if (!value) return null
  try {
    const part = value.split('.')[1]
    if (!part) return null
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/')
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
    const payload = JSON.parse(atob(padded))
    const id = payload.properties?.id || payload.sub || payload.id || ''
    return id ? String(id) : null
  } catch {
    return null
  }
}
export function WSProvider({ children }: { children: React.ReactNode }) {
  const [isConnected, setIsConnected] = useState(false)
  const [onlineUsers, setOnlineUsers] = useState<string[]>([])
  const [userId, setUserId] = useState<string | null>(() => getUserIdFromToken(getToken()))
  const [lastMessage, setLastMessage] = useState<WSMessage | null>(null)
  const socketRef = useRef<WebSocket | null>(null)
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const attemptRef = useRef(0)
  const userIdRef = useRef<string | null>(userId)
  userIdRef.current = userId
  const clearReconnect = useCallback(() => {
    if (reconnectRef.current) {
      clearTimeout(reconnectRef.current)
      reconnectRef.current = null
    }
  }, [])
  const send = useCallback((msg: unknown) => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      try { socketRef.current.send(JSON.stringify(msg)) } catch {}
    }
  }, [])
  const disconnect = useCallback(() => {
    clearReconnect()
    if (socketRef.current) {
      socketRef.current.onopen = null
      socketRef.current.onmessage = null
      socketRef.current.onclose = null
      socketRef.current.onerror = null
      try {
        socketRef.current.close()
      } catch {}
      socketRef.current = null
    }
    setIsConnected(false)
  }, [clearReconnect])
  const connect = useCallback(() => {
    const token = getToken()
    const nextUserId = getUserIdFromToken(token)
    setUserId(nextUserId)
    if (!token || !nextUserId) {
      disconnect()
      setOnlineUsers([])
      return
    }
    if (socketRef.current && (socketRef.current.readyState === WebSocket.OPEN || socketRef.current.readyState === WebSocket.CONNECTING)) return
    clearReconnect()
    const socket = new WebSocket(`${WS_URL}?token=${encodeURIComponent(token)}`)
    socketRef.current = socket
    socket.onopen = async () => {
      attemptRef.current = 0
      setIsConnected(true)
      try {
        const res = await fetch('https://auth.soeparnocorp.web.id/users/online')
        const data = await res.json() as { onlineUsers?: string[] }
        if (Array.isArray(data.onlineUsers)) setOnlineUsers(data.onlineUsers)
      } catch {}
    }
    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data as string) as WSMessage
        if (data.type === 'USER_CONNECTED' && data.userId) {
          setOnlineUsers((prev) => (prev.includes(data.userId as string) ? prev : [...prev, data.userId as string]))
          return
        }
        if (data.type === 'USER_DISCONNECTED' && data.userId) {
          setOnlineUsers((prev) => prev.filter((id) => id !== data.userId))
          return
        }
        if (data.type === 'NEW_MESSAGE') {
          setLastMessage(data)
          window.dispatchEvent(new CustomEvent('whoasked-new-message', { detail: data }))
        }
        if (data.type.startsWith('CALL_')) {
          setLastMessage(data)
          window.dispatchEvent(new CustomEvent('whoasked-call', { detail: data }))
        }
      } catch {}
    }
    socket.onclose = () => {
      setIsConnected(false)
      socketRef.current = null
      if (!getToken()) return
      const delay = Math.min(1000 * 2 ** attemptRef.current, 10000)
      attemptRef.current += 1
      reconnectRef.current = setTimeout(() => connect(), delay)
    }
    socket.onerror = () => {
      try {
        socket.close()
      } catch {}
    }
  }, [clearReconnect, disconnect])
  useEffect(() => {
    connect()
    const onSession = () => connect()
    const onStorage = (e: StorageEvent) => {
      if (e.key === TOKEN_KEY) connect()
    }
    window.addEventListener('session-changed', onSession)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('session-changed', onSession)
      window.removeEventListener('storage', onStorage)
      clearReconnect()
      if (socketRef.current) {
        try {
          socketRef.current.close()
        } catch {}
        socketRef.current = null
      }
    }
  }, [connect, clearReconnect])
  return <WSContext.Provider value={{ isConnected, onlineUsers, userId, lastMessage, send }}>{children}</WSContext.Provider>
}
export function useWS() {
  return useContext(WSContext)
}
