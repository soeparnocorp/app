//
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, MagnifyingGlass, Microphone, MicrophoneSlash, Phone, PhoneDisconnect, VideoCamera, VideoCameraSlash } from '@phosphor-icons/react'
import { useWS } from '@/app/provider/WSProvider'
type Contact = { id: string; username?: string | null; yourname?: string | null; avatar?: string | null }
type CallState = 'list' | 'ringing-out' | 'ringing-in' | 'in-call'
type CallKind = 'audio' | 'video'
const AUTH_URL = 'https://auth.soeparnocorp.web.id'
const STUN = [{ urls: 'stun:stun.l.google.com:19302' }]
function getToken() {
  if (typeof window === 'undefined') return null
  return localStorage.getItem('token')
}
export default function Call({ onClose }: { onClose: () => void }) {
  const { userId, send, isConnected } = useWS()
  const [contacts, setContacts] = useState<Contact[]>([])
  const [search, setSearch] = useState('')
  const [callState, setCallState] = useState<CallState>('list')
  const [kind, setKind] = useState<CallKind>('audio')
  const [peer, setPeer] = useState<Contact | null>(null)
  const [callId, setCallId] = useState('')
  const [muted, setMuted] = useState(false)
  const [cameraOff, setCameraOff] = useState(false)
  const [status, setStatus] = useState('')
  const localRef = useRef<HTMLVideoElement | null>(null)
  const remoteRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const pcRef = useRef<RTCPeerConnection | null>(null)
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([])
  const peerRef = useRef<Contact | null>(null)
  peerRef.current = peer
  const callStateRef = useRef<CallState>('list')
  callStateRef.current = callState
  useEffect(() => {
    const token = getToken()
    if (!token) return
    fetch(`${AUTH_URL}/users`, { headers: { Authorization: `Bearer ${token}` } }).then(async (res) => {
      const data = await res.json() as { users?: Contact[] }
      setContacts((data.users || []).filter((u) => String(u.id) !== String(userId)))
    }).catch(() => {})
  }, [userId])
  const cleanupMedia = useCallback(() => {
    try { streamRef.current?.getTracks().forEach((t) => t.stop()) } catch {}
    streamRef.current = null
    try { pcRef.current?.close() } catch {}
    pcRef.current = null
    pendingIceRef.current = []
  }, [])
  const endCall = useCallback((notify = true) => {
    const target = peerRef.current
    const id = callId
    if (notify && target && id) send({ type: 'CALL_END', to: String(target.id), from: userId, callId: id })
    cleanupMedia()
    setCallState('list')
    setPeer(null)
    setCallId('')
    setStatus('')
    setMuted(false)
    setCameraOff(false)
  }, [callId, cleanupMedia, send, userId])
  const createPeer = useCallback(async (targetId: string, id: string, nextKind: CallKind) => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: nextKind === 'video' })
    streamRef.current = stream
    if (localRef.current) localRef.current.srcObject = stream
    const pc = new RTCPeerConnection({ iceServers: STUN })
    pcRef.current = pc
    stream.getTracks().forEach((track) => pc.addTrack(track, stream))
    pc.ontrack = (e) => { if (remoteRef.current) remoteRef.current.srcObject = e.streams[0] }
    pc.onicecandidate = (e) => { if (e.candidate) send({ type: 'CALL_ICE', to: targetId, from: userId, callId: id, candidate: e.candidate.toJSON() }) }
    return pc
  }, [send, userId])
  const startCall = useCallback(async (target: Contact, nextKind: CallKind) => {
    if (!target) return
    const id = `call_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    setPeer(target)
    setKind(nextKind)
    setCallId(id)
    setCallState('ringing-out')
    setStatus('Calling...')
    send({ type: 'CALL_INVITE', to: String(target.id), from: userId, callId: id, kind: nextKind, callerName: '' })
  }, [send, userId])
  const acceptCall = useCallback(async () => {
    const target = peerRef.current
    if (!target || !callId) return
    try {
      const pc = await createPeer(String(target.id), callId, kind)
      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)
      send({ type: 'CALL_OFFER', to: String(target.id), from: userId, callId, offer })
      setCallState('in-call')
      setStatus('In call')
    } catch { setStatus('Failed to start media') }
  }, [callId, createPeer, kind, send, userId])
  const declineCall = useCallback(() => {
    const target = peerRef.current
    if (target && callId) send({ type: 'CALL_DECLINE', to: String(target.id), from: userId, callId })
    cleanupMedia()
    setCallState('list')
    setPeer(null)
    setCallId('')
    setStatus('')
  }, [callId, cleanupMedia, send, userId])
  useEffect(() => {
    const onCall = async (e: Event) => {
      const data = (e as CustomEvent).detail as { type: string; from?: string; callId?: string; kind?: CallKind; offer?: RTCSessionDescriptionInit; answer?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }
      if (!data || !data.type.startsWith('CALL_')) return
      if (data.type === 'CALL_INVITE') {
        if (callStateRef.current !== 'list') { send({ type: 'CALL_DECLINE', to: String(data.from), from: userId, callId: data.callId || '' }); return }
        const found = contacts.find((c) => String(c.id) === String(data.from))
        setPeer(found || { id: String(data.from || '') })
        setKind(data.kind || 'audio')
        setCallId(data.callId || '')
        setCallState('ringing-in')
        setStatus('Incoming call')
        return
      }
      if (data.callId && data.callId !== callId) return
      if (data.type === 'CALL_ACCEPT') {
        try {
          const target = peerRef.current
          if (!target) return
          const pc = await createPeer(String(target.id), data.callId || '', kind)
          const offer = await pc.createOffer()
          await pc.setLocalDescription(offer)
          send({ type: 'CALL_OFFER', to: String(target.id), from: userId, callId: data.callId || '', offer })
          setCallState('in-call')
          setStatus('In call')
        } catch { setStatus('Failed to start media') }
        return
      }
      if (data.type === 'CALL_DECLINE' || data.type === 'CALL_END') { cleanupMedia(); setCallState('list'); setPeer(null); setCallId(''); setStatus(data.type === 'CALL_DECLINE' ? 'Declined' : 'Call ended'); return }
      if (data.type === 'CALL_OFFER' && data.offer) {
        try {
          const target = peerRef.current
          if (!target) return
          const pc = await createPeer(String(target.id), data.callId || '', kind)
          await pc.setRemoteDescription(new RTCSessionDescription(data.offer))
          for (const c of pendingIceRef.current) { try { await pc.addIceCandidate(new RTCIceCandidate(c)) } catch {} }
          pendingIceRef.current = []
          const answer = await pc.createAnswer()
          await pc.setLocalDescription(answer)
          send({ type: 'CALL_ANSWER', to: String(target.id), from: userId, callId: data.callId || '', answer })
          setCallState('in-call')
          setStatus('In call')
        } catch { setStatus('Failed to answer') }
        return
      }
      if (data.type === 'CALL_ANSWER' && data.answer) {
        try { await pcRef.current?.setRemoteDescription(new RTCSessionDescription(data.answer)) } catch {}
        return
      }
      if (data.type === 'CALL_ICE' && data.candidate) {
        if (pcRef.current?.remoteDescription) { try { await pcRef.current.addIceCandidate(new RTCIceCandidate(data.candidate)) } catch {} } else pendingIceRef.current.push(data.candidate)
        return
      }
    }
    window.addEventListener('whoasked-call', onCall)
    return () => window.removeEventListener('whoasked-call', onCall)
  }, [callId, contacts, createPeer, kind, send, userId, cleanupMedia])
  useEffect(() => {
    if (!streamRef.current) return
    streamRef.current.getAudioTracks().forEach((t) => { t.enabled = !muted })
    streamRef.current.getVideoTracks().forEach((t) => { t.enabled = !cameraOff })
  }, [muted, cameraOff])
  const filtered = contacts.filter((c) => `${c.yourname || ''} ${c.username || ''}`.toLowerCase().includes(search.toLowerCase()))
  if (callState === 'in-call' && peer) {
    return (
      <div className="flex flex-col h-full bg-ob-base-100 text-ob-base-300">
        <div className="flex items-center gap-3 px-3 py-2.5 border-b border-ob-border">
          <button className="btn btn-ghost add-size-base square" aria-label="Back" onClick={() => endCall(false)}><ArrowLeft size={20} /></button>
          <div className="flex-1 min-w-0"><div className="font-bold truncate">{peer.yourname || peer.username || 'Call'}</div><div className="text-xs text-ob-base-100">{kind === 'video' ? 'Video call' : 'Audio call'} • {status}</div></div>
        </div>
        <div className="flex-1 min-h-0 relative bg-black">
          <video ref={remoteRef} autoPlay playsInline className="absolute inset-0 w-full h-full object-cover" />
          {kind === 'video' && <video ref={localRef} autoPlay playsInline muted className="absolute right-3 bottom-3 w-24 h-32 object-cover rounded-xl border border-white/40 bg-zinc-900" />}
          {kind === 'audio' && <div className="absolute inset-0 grid place-items-center"><div className="size-24 rounded-full bg-ob-base-400 grid place-items-center font-bold text-3xl">{(peer.yourname || peer.username || '?')[0]?.toUpperCase()}</div></div>}
        </div>
        <div className="flex items-center justify-center gap-3 py-4 border-t border-ob-border">
          <button className="size-12 rounded-full bg-ob-base-300 grid place-items-center" aria-label="Mute" onClick={() => setMuted((v) => !v)}>{muted ? <MicrophoneSlash size={22} /> : <Microphone size={22} />}</button>
          {kind === 'video' && <button className="size-12 rounded-full bg-ob-base-300 grid place-items-center" aria-label="Camera" onClick={() => setCameraOff((v) => !v)}>{cameraOff ? <VideoCameraSlash size={22} /> : <VideoCamera size={22} />}</button>}
          <button className="size-14 rounded-full bg-red-600 text-white grid place-items-center" aria-label="End call" onClick={() => endCall(true)}><PhoneDisconnect size={26} /></button>
        </div>
      </div>
    )
  }
  if ((callState === 'ringing-in' || callState === 'ringing-out') && peer) {
    const incoming = callState === 'ringing-in'
    return (
      <div className="flex flex-col h-full bg-ob-base-100 text-ob-base-300">
        <div className="flex items-center gap-3 px-3 py-2.5 border-b border-ob-border">
          <button className="btn btn-ghost add-size-base square" aria-label="Back" onClick={() => { if (incoming) declineCall(); else endCall(true) }}><ArrowLeft size={20} /></button>
          <div className="font-bold">Call</div>
        </div>
        <div className="flex-1 grid place-items-center px-6 text-center">
          <div>
            <div className="size-24 mx-auto rounded-full bg-ob-base-400 grid place-items-center font-bold text-3xl overflow-hidden">{peer.avatar ? <img src={peer.avatar} alt="" className="w-full h-full object-cover" /> : (peer.yourname || peer.username || '?')[0]?.toUpperCase()}</div>
            <div className="mt-4 font-bold text-lg">{peer.yourname || peer.username || 'Unknown'}</div>
            <div className="text-sm text-ob-base-100 mt-1">{incoming ? `Incoming ${kind} call...` : `${kind === 'video' ? 'Video' : 'Audio'} calling...`}</div>
            {!isConnected && <div className="text-xs text-red-500 mt-2">Not connected</div>}
          </div>
        </div>
        <div className="flex items-center justify-center gap-6 pb-8">
          {incoming ? (<><button className="size-14 rounded-full bg-red-600 text-white grid place-items-center" aria-label="Decline" onClick={declineCall}><PhoneDisconnect size={26} /></button><button className="size-14 rounded-full bg-green-600 text-white grid place-items-center" aria-label="Accept" onClick={acceptCall}><Phone size={26} /></button></>) : (<button className="size-14 rounded-full bg-red-600 text-white grid place-items-center" aria-label="Cancel call" onClick={() => endCall(true)}><PhoneDisconnect size={26} /></button>)}
        </div>
      </div>
    )
  }
  return (
    <div className="flex flex-col h-full bg-ob-base-100 text-ob-base-300">
      <div className="flex items-center gap-3 px-3 py-2.5 border-b border-ob-border">
        <button className="btn btn-ghost add-size-base square" aria-label="Back" onClick={onClose}><ArrowLeft size={20} /></button>
        <div className="flex-1 min-w-0"><div className="font-bold">Calls</div><div className="text-xs text-ob-base-100">{isConnected ? 'Available' : 'Connecting...'}</div></div>
      </div>
      <div className="px-3 py-2 border-b border-ob-border">
        <div className="flex items-center gap-2 bg-ob-base-200 rounded-lg px-3 py-2"><MagnifyingGlass size={17} className="shrink-0" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or @username" className="flex-1 bg-transparent outline-none text-sm min-w-0" /></div>
      </div>
      <div className="flex-1 overflow-y-auto">
        {filtered.length === 0 && <div className="p-4 text-center text-xs text-ob-base-100">No contacts found.</div>}
        {filtered.map((c) => (
          <div key={c.id} className="w-full flex items-center gap-3 px-3 py-2.5 text-left border-b border-ob-border/50">
            <span className="size-11 shrink-0 rounded-full bg-ob-base-400 grid place-items-center font-bold overflow-hidden">{c.avatar ? <img src={c.avatar} alt="" className="w-full h-full object-cover" /> : (c.yourname || c.username || '?')[0]?.toUpperCase()}</span>
            <span className="flex-1 min-w-0"><span className="block text-sm font-medium truncate">{c.yourname || c.username || 'Unknown'}</span><span className="block text-xs text-ob-base-100 truncate">@{c.username || ''}</span></span>
            <button className="size-9 grid place-items-center rounded-full hover:bg-ob-base-300" title="Audio call" aria-label="Audio call" onClick={() => startCall(c, 'audio')}><Phone size={19} /></button>
            <button className="size-9 grid place-items-center rounded-full hover:bg-ob-base-300" title="Video call" aria-label="Video call" onClick={() => startCall(c, 'video')}><VideoCamera size={19} /></button>
          </div>
        ))}
      </div>
      {status && <div className="px-3 py-2 border-t border-ob-border text-xs text-ob-base-100">{status}</div>}
    </div>
  )
}
