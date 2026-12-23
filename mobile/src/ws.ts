import { useEffect, useRef, useState } from "react";
import { WS_URL } from "./config";
import type { WsMessage } from "./types";

export function useRealtime(onMessage: (msg: WsMessage) => void) {
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const cbRef = useRef(onMessage);
  cbRef.current = onMessage;

  useEffect(() => {
    let cancelled = false;
    let retry: any;

    function connect() {
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;
      ws.onopen = () => setConnected(true);
      ws.onclose = () => {
        setConnected(false);
        if (!cancelled) retry = setTimeout(connect, 2000);
      };
      ws.onmessage = (ev) => {
        try {
          cbRef.current(JSON.parse(ev.data));
        } catch {
          /* ignore */
        }
      };
    }
    connect();
    return () => {
      cancelled = true;
      clearTimeout(retry);
      wsRef.current?.close();
    };
  }, []);

  return { connected };
}
