'use client';
import { useEffect, useRef } from 'react';
import { getAccessToken, refreshAccessToken } from '@/lib/authClient';

export interface RealtimeMessage {
  type: string;
  messageId?: string;
  [key: string]: unknown;
}

export type RealtimeStatus = 'connecting' | 'connected' | 'degraded';

// Module-level status emitter so ConnectionStatus can listen across hook instances
const statusListeners = new Set<(status: RealtimeStatus) => void>();

export function addRealtimeStatusListener(fn: (status: RealtimeStatus) => void): () => void {
  statusListeners.add(fn);
  return () => statusListeners.delete(fn);
}

function emitStatus(status: RealtimeStatus): void {
  statusListeners.forEach((fn) => fn(status));
}

const MAX_RECONNECT_ATTEMPTS = 10;
const MAX_RECONNECT_DELAY_MS = 30_000;

/**
 * Connect to the WebSocket API and subscribe to the given channels.
 * Handles:
 * - JWT token from in-memory authClient
 * - Auto-reconnect with exponential backoff + jitter
 * - Replay on reconnect via sessionStorage
 * - Degraded mode banner after MAX_RECONNECT_ATTEMPTS
 * - Ping every 30s to keep connection alive
 */
export function useRealtime(
  channels: string | string[],
  handler: (msg: RealtimeMessage) => void,
): void {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  // channels as stable string for dep array
  const channelKey = Array.isArray(channels) ? channels.join(',') : channels;

  useEffect(() => {
    const channelList = Array.isArray(channels) ? channels : [channels];
    let ws: WebSocket | null = null;
    let reconnectAttempt = 0;
    let pingInterval: ReturnType<typeof setInterval> | null = null;
    let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;
    let lastPongTime = Date.now();

    const connect = async () => {
      if (disposed) return;

      let token = getAccessToken();
      if (!token) {
        token = await refreshAccessToken();
      }
      if (!token || disposed) return;

      const wsUrl = process.env.NEXT_PUBLIC_WS_URL;
      if (!wsUrl) return; // WS not configured (e.g. local dev without WS stack)

      const lastSeenAt = sessionStorage.getItem('ws:lastSeenAt');
      // Do NOT pass token as query param (it leaks into logs/proxy headers).
      // Send it as the first message after connection opens.
      const url = wsUrl;

      emitStatus('connecting');

      ws = new WebSocket(url);

      ws.onopen = () => {
        reconnectAttempt = 0;

        // Authenticate by sending token as the first message
        ws?.send(JSON.stringify({ type: 'auth', token }));

        emitStatus('connected');

        // Subscribe to requested channels
        ws?.send(JSON.stringify({ type: 'subscribe', channels: channelList }));

        // Replay missed messages since last seen
        if (lastSeenAt) {
          ws?.send(JSON.stringify({ type: 'replay', since: lastSeenAt }));
        }

        // Keep-alive ping every 30s
        pingInterval = setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) {
            // Check if pong was received within the last 60 seconds
            if (Date.now() - lastPongTime > 60000) {
              // No pong received — connection is stale
              ws.close();
              return;
            }
            const currentToken = getAccessToken();
            ws.send(JSON.stringify({ type: 'ping', token: currentToken }));
          }
        }, 30_000);
      };

      ws.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data as string) as RealtimeMessage;
          if (msg.type === 'pong') {
            lastPongTime = Date.now();
            return;
          }
          sessionStorage.setItem('ws:lastSeenAt', new Date().toISOString());
          handlerRef.current(msg);
        } catch {
          // Malformed message — ignore
        }
      };

      ws.onerror = () => {
        // onclose fires after onerror; reconnect logic is there
      };

      ws.onclose = () => {
        if (pingInterval) {
          clearInterval(pingInterval);
          pingInterval = null;
        }
        if (disposed) return;

        if (reconnectAttempt >= MAX_RECONNECT_ATTEMPTS) {
          if (reconnectAttempt === MAX_RECONNECT_ATTEMPTS) {
            emitStatus('degraded');
          }
          // Periodic retry even in degraded mode — try every 5 minutes
          reconnectTimeout = setTimeout(connect, 5 * 60 * 1000);
          return;
        }

        const delay =
          Math.min(1000 * Math.pow(2, reconnectAttempt), MAX_RECONNECT_DELAY_MS) +
          Math.random() * 1000;
        reconnectAttempt++;
        emitStatus('connecting');
        reconnectTimeout = setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      disposed = true;
      if (pingInterval) clearInterval(pingInterval);
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      ws?.close(1000, 'Component unmounted');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelKey]);
}
