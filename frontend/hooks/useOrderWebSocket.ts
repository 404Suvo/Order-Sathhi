"use client";

import { useEffect, useRef, useState } from "react";
import { WS_BASE_URL } from "@/lib/api";
import type { OrderWsEvent } from "@/types";

export function useOrderWebSocket(onEvent?: (evt: OrderWsEvent) => void, pollingIntervalMs = 15000) {
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<OrderWsEvent | null>(null);
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let fallbackPollTimer: ReturnType<typeof setInterval> | null = null;
    let disposed = false;
    let needsReconnectSync = false;

    const connect = () => {
      if (disposed) return;
      try {
        ws = new WebSocket(`${WS_BASE_URL}/ws/orders`);
        ws.onopen = () => {
          if (disposed) return;
          setConnected(true);
          if (needsReconnectSync) {
            needsReconnectSync = false;
            onEventRef.current?.({
              event: "reconnected",
              timestamp: new Date().toISOString(),
              data: { status: "reconnected" },
            });
          }
          if (pingTimer) clearInterval(pingTimer);
          pingTimer = setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              ws.send("ping");
            }
          }, 25000);
        };
        ws.onmessage = (msg) => {
          try {
            const parsed = JSON.parse(msg.data) as OrderWsEvent;
            setLastEvent(parsed);
            if (parsed.event !== "connected") {
              onEventRef.current?.(parsed);
            }
          } catch {
            // ignore non-JSON frames
          }
        };
        ws.onclose = () => {
          setConnected(false);
          needsReconnectSync = true;
          if (pingTimer) clearInterval(pingTimer);
          if (!disposed) {
            reconnectTimer = setTimeout(connect, 3000);
          }
        };
        ws.onerror = () => {
          needsReconnectSync = true;
          ws?.close();
        };
      } catch {
        setConnected(false);
        needsReconnectSync = true;
        if (!disposed) {
          reconnectTimer = setTimeout(connect, 4000);
        }
      }
    };

    connect();

    // REST polling fallback whenever WebSocket is disconnected and tab is visible
    fallbackPollTimer = setInterval(() => {
      const hidden = typeof document !== "undefined" && document.visibilityState === "hidden";
      if (!hidden && (!ws || (ws.readyState !== WebSocket.OPEN && ws.readyState !== WebSocket.CONNECTING))) {
        onEventRef.current?.({
          event: "polling_refresh",
          timestamp: new Date().toISOString(),
          data: {},
        });
      }
    }, pollingIntervalMs);

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingTimer) clearInterval(pingTimer);
      if (fallbackPollTimer) clearInterval(fallbackPollTimer);
      ws?.close();
    };
  }, [pollingIntervalMs]);

  return { connected, lastEvent };
}
