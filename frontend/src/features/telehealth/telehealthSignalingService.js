/**
 * WebSocket signaling & real-time chat client for /ws/consultations/{appointmentId}.
 * Uses browser-compatible subprotocol ["healthmate", token] and capped exponential backoff.
 */
import { getAuthToken, getWebSocketUrl, isRemoteEnabled } from '../../services/apiClient';

const BACKOFF_MS = [1000, 2000, 4000, 8000];

export function createConsultationSignalingClient(appointmentId) {
  let ws = null;
  let closedByUser = false;
  let attempt = 0;
  let reconnectTimer = null;
  let pingTimer = null;
  let connectionState = 'idle'; // 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'offline'

  const listeners = new Map();

  const emit = (event, data) => {
    const subs = listeners.get(event);
    if (subs) {
      subs.forEach((fn) => {
        try {
          fn(data);
        } catch {
          // Isolate listener errors
        }
      });
    }
    const wildcard = listeners.get('*');
    if (wildcard) {
      wildcard.forEach((fn) => {
        try {
          fn({ event, data });
        } catch {
          // Isolate listener errors
        }
      });
    }
  };

  const setState = (next) => {
    if (connectionState === next) return;
    connectionState = next;
    emit('connection.state', { state: next });
  };

  const clearTimers = () => {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (pingTimer) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
  };

  const connect = () => {
    if (closedByUser || !appointmentId) return;
    const token = getAuthToken();
    if (!isRemoteEnabled() || !token || typeof WebSocket === 'undefined') {
      setState('offline');
      return;
    }

    setState(attempt > 0 ? 'reconnecting' : 'connecting');
    const url = getWebSocketUrl(`/ws/consultations/${encodeURIComponent(appointmentId)}`);

    try {
      ws = new WebSocket(url, ['healthmate', token]);
    } catch {
      scheduleReconnect();
      return;
    }

    ws.onopen = () => {
      attempt = 0;
      setState('connected');
      pingTimer = setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send('ping');
          } catch {
            // ignore
          }
        }
      }, 25000);
    };

    ws.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(String(evt.data || '{}'));
        if (parsed?.event && parsed.event !== 'pong') {
          emit(parsed.event, parsed.data || {});
        }
      } catch {
        // ignore malformed frame
      }
    };

    ws.onerror = () => {
      // onclose handles backoff reconnect cleanly
    };

    ws.onclose = (evt) => {
      if (pingTimer) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
      ws = null;
      if (closedByUser || evt?.code === 4403) {
        setState('offline');
        if (evt?.code === 4403) {
          emit('auth.forbidden', { code: 4403 });
        }
        return;
      }
      scheduleReconnect();
    };
  };

  const scheduleReconnect = () => {
    if (closedByUser) return;
    const delay = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)];
    attempt += 1;
    setState('reconnecting');
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  };

  const send = (event, data = {}) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(JSON.stringify({ event, data }));
      return true;
    } catch {
      return false;
    }
  };

  const on = (event, handler) => {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(handler);
    return () => {
      const set = listeners.get(event);
      if (set) set.delete(handler);
    };
  };

  const disconnect = () => {
    closedByUser = true;
    clearTimers();
    if (ws) {
      try {
        ws.close(1000, 'client_closed');
      } catch {
        // ignore
      }
      ws = null;
    }
    setState('offline');
  };

  return {
    connect,
    disconnect,
    send,
    on,
    getState: () => connectionState,
    isConnected: () => Boolean(ws && ws.readyState === WebSocket.OPEN),
  };
}
