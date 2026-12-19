"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { egp, idr } from "@/lib/format";
import { useLive } from "./useLive";

type S = { today: number; pending: number; processing: number; completed: number; sales_egp: number; sales_idr: number };

export default function Stats() {
  const [s, setS] = useState<S | null>(null);
  const [error, setError] = useState(false);
  useLive(async () => {
    const { data, error } = await createClient().rpc("dashboard_stats");
    setError(!!error);
    if (!error) setS(data as S);
  });
  const cards = [
    ["Pesanan hari ini", s?.today], ["Pesanan baru", s?.pending],
    ["Sedang diproses", s?.processing], ["Selesai hari ini", s?.completed],
  ];
  return (
    <>
      <h1 className="mb-4 font-display text-2xl">Dashboard</h1>
      {error && <p className="mb-3 text-sm text-red-700">Gagal memuat data. Mencoba lagi otomatis…</p>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map(([label, v]) => (
          <div key={label} className="card">
            <p className="text-xs text-neutral-500">{label}</p>
            <p data-testid={`stat-${label}`} className="mt-2 text-3xl font-semibold">{v ?? "–"}</p>
          </div>
        ))}
        <div className="card col-span-2 !border-gold/30 !bg-gold-soft md:col-span-4">
          <p className="text-xs text-gold-dark">Total penjualan hari ini (pesanan Completed, waktu Kairo)</p>
          <p className="mt-2 text-3xl font-semibold">{s ? egp(s.sales_egp) : "–"}</p>
          <p className="text-sm text-neutral-600">{s ? idr(s.sales_idr) : ""}</p>
        </div>
      </div>
    </>
  );
}
