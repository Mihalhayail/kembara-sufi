"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { getDashboardSalesStats, verifyDashboardAdminPassword } from "@/app/actions/admin";
import { egp, idr } from "@/lib/format";
import type { OrderType } from "@/lib/types";
import { useLive } from "./useLive";

type Period = "today" | "yesterday" | "date" | "week" | "month" | "all";
type Totals = {
  total_orders: number;
  pending: number;
  processing: number;
  completed: number;
  sales_egp: number;
  sales_idr: number;
};
type CategoryStats = Totals & { type: OrderType };
type DeliveryDestination = Totals & {
  key: string;
  name: string;
  is_current: boolean;
  is_active: boolean | null;
  fee_egp: number | null;
  fee_idr: number | null;
  sales_cash_egp: number;
  sales_cash_idr: number;
  sales_transfer_egp: number;
  sales_transfer_idr: number;
};
type StatsData = Totals & { by_type: CategoryStats[]; delivery_destinations: DeliveryDestination[] };

const periods: Record<Period, string> = {
  today: "Hari ini",
  yesterday: "Kemarin",
  date: "Tanggal tertentu",
  week: "Minggu ini",
  month: "Bulan ini",
  all: "Semua hari",
};
const categories: Record<OrderType, string> = {
  dine_in: "Dine-in",
  takeaway: "Take Away",
  delivery: "Delivery",
};
const emptyTotals: Totals = {
  total_orders: 0,
  pending: 0,
  processing: 0,
  completed: 0,
  sales_egp: 0,
  sales_idr: 0,
};

function cairoToday() {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  if (!year || !month || !day) throw new Error("Tidak dapat menentukan tanggal Kairo.");
  return `${year}-${month}-${day}`;
}

export default function Stats() {
  const [unlocked, setUnlocked] = useState(false);
  const [unlockEmail, setUnlockEmail] = useState("");
  const [unlockPassword, setUnlockPassword] = useState("");
  const [unlockError, setUnlockError] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [period, setPeriod] = useState<Period>("today");
  const [date, setDate] = useState(cairoToday);
  const [type, setType] = useState<OrderType | "all">("all");
  const [deliverySelection, setDeliverySelection] = useState<string[]>([]);
  const [stats, setStats] = useState<StatsData | null>(null);
  const [error, setError] = useState(false);
  const firstFilterEffect = useRef(true);
  const request = useRef(0);
  const unlockTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (unlockTimer.current) clearTimeout(unlockTimer.current);
  }, []);

  const load = useCallback(async () => {
    if (!unlocked) return;
    const requestId = ++request.current;
    if (period === "date" && !date) {
      setStats(null);
      return;
    }
    const result = await getDashboardSalesStats(period, period === "date" ? date : null);
    if (requestId !== request.current) return;
    if ("locked" in result) {
      request.current += 1;
      setStats(null);
      setUnlocked(false);
      setUnlockError("Sesi verifikasi berakhir. Masukkan kembali password akun admin.");
      return;
    }
    if (result.error || !result.data || !Array.isArray((result.data as StatsData).delivery_destinations)) {
      setError(true);
      setStats(null);
      return;
    }
    setError(false);
    setStats(result.data as StatsData);
  }, [period, date, unlocked]);

  useLive(load);
  useEffect(() => {
    if (firstFilterEffect.current) {
      firstFilterEffect.current = false;
      return;
    }
    if (unlocked) void load();
  }, [load, unlocked]);

  const deliverySummary = stats?.delivery_destinations
    .filter((destination) => deliverySelection.length === 0 || deliverySelection.includes(destination.key))
    .reduce<Totals>((total, destination) => ({
      total_orders: total.total_orders + destination.total_orders,
      pending: total.pending + destination.pending,
      processing: total.processing + destination.processing,
      completed: total.completed + destination.completed,
      sales_egp: total.sales_egp + destination.sales_egp,
      sales_idr: total.sales_idr + destination.sales_idr,
    }), { ...emptyTotals }) ?? null;
  const deliveryPaymentSummary = stats?.delivery_destinations
    .filter((destination) => deliverySelection.length === 0 || deliverySelection.includes(destination.key))
    .reduce((total, destination) => ({
      cash_egp: total.cash_egp + destination.sales_cash_egp,
      cash_idr: total.cash_idr + destination.sales_cash_idr,
      transfer_egp: total.transfer_egp + destination.sales_transfer_egp,
      transfer_idr: total.transfer_idr + destination.sales_transfer_idr,
    }), { cash_egp: 0, cash_idr: 0, transfer_egp: 0, transfer_idr: 0 }) ?? null;
  const summary: Totals | null = stats
    ? type === "all" ? stats
      : type === "delivery" ? deliverySummary
      : stats.by_type.find((category) => category.type === type) ?? emptyTotals
    : null;
  const summaryCards = [
    ["Total pesanan", summary?.total_orders],
    ["Pesanan baru", summary?.pending],
    ["Sedang diproses", summary?.processing],
    ["Pesanan selesai", summary?.completed],
  ] as const;
  const categoryTypes: OrderType[] = ["dine_in", "takeaway", "delivery"];
  const periodTitle = period === "date" && date ? `Tanggal ${date}` : periods[period];

  return (
    <div className="relative">
      <div aria-hidden={!unlocked} inert={!unlocked} className={unlocked ? "" : "pointer-events-none select-none blur-md"}>
      <h1 className="mb-4 font-display text-2xl">Dashboard Pesanan & Penjualan</h1>
      <div className="card mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-sm">Periode
          <select className="field mt-1 !text-sm" aria-label="Pilih periode" value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
            {Object.entries(periods).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {period === "date" && (
          <label className="text-sm">Tanggal
            <input className="field mt-1 !text-sm" aria-label="Pilih tanggal" type="date" value={date} max={cairoToday()} onChange={(e) => setDate(e.target.value)} />
          </label>
        )}
        <label className="text-sm">Kategori pesanan
          <select className="field mt-1 !text-sm" aria-label="Filter kategori pesanan" value={type} onChange={(e) => setType(e.target.value as OrderType | "all")}>
            <option value="all">Semua kategori</option>
            {categoryTypes.map((category) => <option key={category} value={category}>{categories[category]}</option>)}
          </select>
        </label>
      </div>
      {type === "delivery" && (
        <details className="card mb-4">
          <summary className="cursor-pointer text-sm font-semibold">
            Tujuan delivery: {deliverySelection.length ? `${deliverySelection.length} dipilih` : "Semua tujuan"}
          </summary>
          <div className="mt-3 space-y-2">
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="radio" name="delivery-destination-filter" checked={deliverySelection.length === 0} onChange={() => setDeliverySelection([])} />
              Semua tujuan
            </label>
            {stats?.delivery_destinations.map((destination) => (
              <label key={destination.key} className="flex cursor-pointer flex-wrap items-center gap-2 border-t border-neutral-100 pt-2 text-sm">
                <input
                  type="checkbox"
                  checked={deliverySelection.includes(destination.key)}
                  onChange={(e) => setDeliverySelection((selected) => e.target.checked
                    ? selected.includes(destination.key) ? selected : [...selected, destination.key]
                    : selected.filter((key) => key !== destination.key))}
                />
                <span className="font-medium">
                  {destination.name}{destination.is_current ? destination.is_active ? "" : " (nonaktif)" : " (riwayat)"}
                </span>
                <span className="text-xs text-neutral-500">
                  {destination.is_current
                    ? destination.fee_egp !== null && destination.fee_idr !== null
                      ? `Tarif saat ini: ${egp(destination.fee_egp)} / ${idr(destination.fee_idr)}`
                      : "Tarif ditentukan per pesanan"
                    : "Tujuan tidak cocok dengan pengaturan saat ini"}
                </span>
              </label>
            ))}
            {!stats && <p className="text-sm text-neutral-500">Memuat tujuan delivery…</p>}
            {stats && !stats.delivery_destinations.length && <p className="text-sm text-neutral-500">Belum ada tujuan delivery di pengaturan atau riwayat.</p>}
          </div>
        </details>
      )}
      <p className="mb-3 text-xs text-neutral-500">Jumlah pesanan mencakup semua status; penjualan hanya menghitung pesanan selesai.</p>
      {error && <p role="alert" className="mb-3 text-sm text-red-700">Gagal memuat data. Mencoba lagi otomatis…</p>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {summaryCards.map(([label, value]) => (
          <div key={label} className="card">
            <p className="text-xs text-neutral-500">{label}</p>
            <p data-testid={`stat-${label}`} className="mt-2 text-3xl font-semibold">{value ?? "–"}</p>
          </div>
        ))}
        <div className="card col-span-2 !border-gold/30 !bg-gold-soft md:col-span-4">
          <p className="text-xs text-gold-dark">Total penjualan {type === "delivery" ? "Delivery " : ""}{periodTitle} (pesanan selesai)</p>
          <p className="mt-2 text-3xl font-semibold">{summary ? egp(summary.sales_egp) : "–"}</p>
          <p className="text-sm text-neutral-600">{summary ? idr(summary.sales_idr) : ""}</p>
          {type === "delivery" && deliveryPaymentSummary && (
            <div className="mt-3 grid gap-2 border-t border-gold/20 pt-3 text-sm sm:grid-cols-2">
              <div>
                <p className="font-medium">Cash</p>
                <p>{egp(deliveryPaymentSummary.cash_egp)} · {idr(deliveryPaymentSummary.cash_idr)}</p>
              </div>
              <div>
                <p className="font-medium">Transfer</p>
                <p>{egp(deliveryPaymentSummary.transfer_egp)} · {idr(deliveryPaymentSummary.transfer_idr)}</p>
              </div>
              <p className="text-xs text-neutral-500 sm:col-span-2">Pesanan lama sebelum metode pembayaran dicatat tidak masuk ke rincian Cash/Transfer.</p>
            </div>
          )}
        </div>
      </div>
      <section className="mt-6">
        <h2 className="mb-3 font-display text-xl">Rincian kategori — {periodTitle}</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {categoryTypes.map((category) => {
            const result = stats?.by_type.find((item) => item.type === category) ?? { ...emptyTotals, type: category };
            return (
              <article key={category} className={`card ${type === category ? "!border-gold" : ""}`}>
                <h3 className="font-semibold">{categories[category]}</h3>
                <p className="mt-2 text-sm">Total pesanan: <b>{stats ? result.total_orders : "–"}</b></p>
                <p className="text-sm">Selesai: <b>{stats ? result.completed : "–"}</b></p>
                <p className="mt-2 font-semibold">{stats ? egp(result.sales_egp) : "–"}</p>
                <p className="text-sm text-neutral-600">{stats ? idr(result.sales_idr) : ""}</p>
              </article>
            );
          })}
        </div>
      </section>
      {type === "delivery" && (
        <section className="mt-6">
          <h2 className="mb-3 font-display text-xl">Rincian tujuan delivery — {periodTitle}</h2>
          <p className="mb-3 text-xs text-neutral-500">Tarif ditampilkan dari pengaturan saat ini. Penjualan memakai nilai yang tersimpan pada transaksi, sehingga perubahan tarif tidak mengubah riwayat.</p>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {stats?.delivery_destinations.map((destination) => (
              <article key={destination.key} className={`card ${deliverySelection.length === 0 || deliverySelection.includes(destination.key) ? "!border-gold" : ""}`}>
                <h3 className="font-semibold">
                  {destination.name}{destination.is_current ? destination.is_active ? "" : " (nonaktif)" : " (riwayat)"}
                </h3>
                {destination.is_current
                  ? <p className="mt-1 text-xs text-neutral-500">
                    {destination.fee_egp !== null && destination.fee_idr !== null
                      ? `Tarif saat ini: ${egp(destination.fee_egp)} / ${idr(destination.fee_idr)}`
                      : "Tarif ditentukan per pesanan"}
                  </p>
                  : <p className="mt-1 text-xs text-neutral-500">Nama tujuan lama atau tidak tersedia di pengaturan saat ini.</p>}
                <p className="mt-3 text-sm">Total pesanan: <b>{destination.total_orders}</b></p>
                <p className="text-sm">Selesai: <b>{destination.completed}</b></p>
                <p className="mt-2 font-semibold">{egp(destination.sales_egp)}</p>
                <p className="text-sm text-neutral-600">{idr(destination.sales_idr)}</p>
                <div className="mt-2 border-t border-neutral-100 pt-2 text-xs text-neutral-600">
                  <p>Cash: {egp(destination.sales_cash_egp)} · {idr(destination.sales_cash_idr)}</p>
                  <p>Transfer: {egp(destination.sales_transfer_egp)} · {idr(destination.sales_transfer_idr)}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
      </div>
      {!unlocked && (
        <div className="absolute inset-0 z-10 flex min-h-full items-start justify-center bg-neutral-50/80 px-4 py-10 backdrop-blur-sm">
          <section role="dialog" aria-modal="true" aria-labelledby="dashboard-unlock-title" className="card sticky top-8 w-full max-w-md shadow-xl">
            <h2 id="dashboard-unlock-title" className="font-display text-xl">Verifikasi akses dashboard</h2>
            <p className="mt-2 text-sm text-neutral-600">Masukkan email dan password akun admin untuk melihat ringkasan pesanan dan penjualan.</p>
            <form className="mt-4 space-y-3" onSubmit={async (event) => {
              event.preventDefault();
              setVerifying(true);
              setUnlockError("");
              try {
                const result = await verifyDashboardAdminPassword(unlockEmail, unlockPassword);
                if ("error" in result) {
                  setUnlockError(result.error);
                  return;
                }
                if (unlockTimer.current) clearTimeout(unlockTimer.current);
                unlockTimer.current = setTimeout(() => {
                  request.current += 1;
                  setStats(null);
                  setUnlocked(false);
                  setUnlockError("Sesi verifikasi berakhir. Masukkan kembali password akun admin.");
                }, Math.max(0, result.expiresAt - Date.now()));
                setUnlockPassword("");
                setError(false);
                setUnlocked(true);
              } catch {
                setUnlockError("Verifikasi tidak dapat dilakukan. Periksa koneksi lalu coba lagi.");
              } finally {
                setVerifying(false);
              }
            }}>
              <label className="block text-sm">Email akun admin
                <input className="field mt-1 !text-sm" type="email" autoComplete="username" required maxLength={254}
                  value={unlockEmail} onChange={(event) => setUnlockEmail(event.target.value)} />
              </label>
              <label className="block text-sm">Password admin
                <input className="field mt-1 !text-sm" type="password" autoComplete="current-password" required maxLength={256}
                  value={unlockPassword} onChange={(event) => setUnlockPassword(event.target.value)} />
              </label>
              {unlockError && <p role="alert" className="text-sm text-red-700">{unlockError}</p>}
              <button className="btn-dark w-full" type="submit" disabled={verifying}>
                {verifying ? "Memverifikasi…" : "Buka dashboard"}
              </button>
            </form>
            <p className="mt-3 text-xs text-neutral-500">Akses terbuka maksimal 30 menit dan terikat pada sesi pengguna ini.</p>
          </section>
        </div>
      )}
    </div>
  );
}
