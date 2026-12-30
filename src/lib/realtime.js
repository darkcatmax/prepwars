import { useEffect, useRef, useState } from 'react'
import { getToken, socketUrl } from './api'

/**
 * Maintains an authenticated WebSocket connection with automatic reconnect.
 * Subscribes to either a roomId or matchId (or both) and invokes onMessage
 * whenever the server pushes a state update.
 */
export function useRealtime({ roomId = null, matchId = null, onRoom, onMatch }) {
  const [status, setStatus] = useState('connecting')
  const handlers = useRef({ onRoom, onMatch })
  const watchRef = useRef({ roomId, matchId })
  const wsRef = useRef(null)

  useEffect(() => {
    handlers.current = { onRoom, onMatch }
  }, [onRoom, onMatch])

  useEffect(() => {
    watchRef.current = { roomId, matchId }
    const ws = wsRef.current
    if (ws && ws.readyState === WebSocket.OPEN && (roomId || matchId)) {
      ws.send(JSON.stringify({ op: 'watch', roomId, matchId }))
    }
  }, [roomId, matchId])

  useEffect(() => {
    let closed = false
    let retryTimer = null
    let attempt = 0

    function connect() {
      if (closed) return
      const token = getToken()
      if (!token) {
        setStatus('offline')
        return
      }
      setStatus(attempt === 0 ? 'connecting' : 'reconnecting')
      const url = `${socketUrl()}?token=${encodeURIComponent(token)}`
      let ws
      try {
        ws = new WebSocket(url)
      } catch {
        scheduleReconnect()
        return
      }
      wsRef.current = ws

      ws.onopen = () => {
        if (closed) {
          ws.close()
          return
        }
        attempt = 0
        setStatus('connected')
        const { roomId: r, matchId: m } = watchRef.current
        if (r || m) {
          ws.send(JSON.stringify({ op: 'watch', roomId: r, matchId: m }))
        }
      }

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data)
          if (msg.type === 'room' && handlers.current.onRoom) {
            handlers.current.onRoom(msg.room)
          }
          if (msg.type === 'match' && handlers.current.onMatch) {
            handlers.current.onMatch(msg.match, msg.rematch || null)
          }
        } catch {
          /* ignore malformed frames */
        }
      }

      ws.onerror = () => {
        try {
          ws.close()
        } catch {
          /* noop */
        }
      }

      ws.onclose = () => {
        if (closed) return
        wsRef.current = null
        setStatus('reconnecting')
        scheduleReconnect()
      }
    }

    function scheduleReconnect() {
      if (closed) return
      attempt += 1
      const delay = Math.min(5000, 400 * Math.pow(1.6, attempt))
      retryTimer = setTimeout(connect, delay)
    }

    connect()

    return () => {
      closed = true
      clearTimeout(retryTimer)
      const ws = wsRef.current
      wsRef.current = null
      if (ws) {
        ws.onclose = null
        ws.close()
      }
    }
  }, [])

  return status
}
