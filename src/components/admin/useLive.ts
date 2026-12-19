"use client";
import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Memanggil `reload` setiap ada perubahan di tabel orders (Supabase Realtime),
 * plus polling tiap 20 detik sebagai cadangan kalau koneksi WebSocket putus.
 */
export function useLive(reload: () => void, onNew?: () => void) {
  const cb = useRef({ reload, onNew });
  cb.current = { reload, onNew };
  useEffect(() => {
    const db = createClient();
    let channel: ReturnType<typeof db.channel> | null = null;
    let stopped = false;
    db.auth.getSession().then(async ({ data }) => {
      if (stopped) return;
      if (data.session) await db.realtime.setAuth(data.session.access_token);
      if (stopped) return;
      channel = db.channel(`orders-${Math.random().toString(36).slice(2)}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, (e) => {
          if (e.eventType === "INSERT") cb.current.onNew?.();
          cb.current.reload();
        })
        .subscribe((s) => { if (s === "SUBSCRIBED") cb.current.reload(); });
    });
    cb.current.reload();
    const t = setInterval(() => cb.current.reload(), 20000);
    return () => {
      stopped = true;
      clearInterval(t);
      if (channel) db.removeChannel(channel);
    };
  }, []);
}
