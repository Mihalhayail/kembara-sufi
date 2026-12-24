"use client";
import { useEffect, useRef, useState } from "react";
import { Bell, BellOff, Printer, Trash2 } from "lucide-react";
import { deleteOrder, setDeliveryFee, setOrderStatus } from "@/app/actions/admin";
import { createClient } from "@/lib/supabase/client";
import { dateTime, egp, idr, statusLabel, typeLabel } from "@/lib/format";
import type { Order, OrderStatus, OrderType, StaffRole } from "@/lib/types";
import { useLive } from "./useLive";

const roleLabel: Record<StaffRole, string> = { admin: "Admin / Owner", cashier: "Kasir", driver: "Driver" };
const next: Partial<Record<OrderStatus, OrderStatus>> = {
  pending: "accepted", accepted: "preparing", preparing: "ready", ready: "completed",
};
function statusBadgeClass(status: OrderStatus) {
  switch (status.toLowerCase()) {
    case "cancelled": return "bg-red-100 text-red-800";
    case "pending": return "bg-red-100 text-red-800";
    case "accepted": return "bg-orange-100 text-orange-800";
    case "preparing": return "bg-blue-100 text-blue-800";
    case "ready": return "bg-purple-100 text-purple-800";
    case "completed": return "bg-green-100 text-green-800";
    default: return "bg-gold-soft text-gold-dark";
  }
}
const soundPreferenceKey = "kembara-sufi-orders-sound";
const audioErrorMessage = "Browser memblokir suara otomatis. Klik tombol Suara untuk mengizinkan audio.";
const operationalTimeZone = "Africa/Cairo";
const operationalDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: operationalTimeZone, year: "numeric", month: "2-digit", day: "2-digit",
});
let audio: AudioContext | null = null;
type DateMode = "all" | "today" | "yesterday" | "specific";
type Filters = {
  status: OrderStatus | "active" | "all";
  type: OrderType | "all";
  table: string;
  destination: string;
  dateMode: DateMode;
  selectedDate: string;
};

function dateInOperationalTimeZone(timestamp: number) {
  const parts = operationalDateFormatter.formatToParts(timestamp);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function shiftDate(date: string, days: number) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function operationalDayStart(date: string) {
  const target = Date.parse(`${date}T00:00:00Z`);
  let low = target - 36 * 60 * 60 * 1000;
  let high = target + 36 * 60 * 60 * 1000;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (dateInOperationalTimeZone(middle) >= date) high = middle;
    else low = middle;
  }
  return new Date(high).toISOString();
}

function beep(onAudioError: () => void) {
  if (!audio || audio.state === "closed") audio = new AudioContext();
  const context = audio;
  const play = () => {
    if (context.state === "closed") return;
    const now = context.currentTime;
    for (let ring = 0; ring < 2; ring++) {
      for (let pulse = 0; pulse < 4; pulse++) {
        const start = now + ring * 2.1 + pulse * 0.5;
        for (const frequency of [440, 480]) {
          const oscillator = context.createOscillator();
          const gain = context.createGain();
          oscillator.frequency.value = frequency;
          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.linearRampToValueAtTime(0.35, start + 0.025);
          gain.gain.setValueAtTime(0.35, start + 0.375);
          gain.gain.linearRampToValueAtTime(0.0001, start + 0.4);
          oscillator.connect(gain);
          gain.connect(context.destination);
          oscillator.start(start);
          oscillator.stop(start + 0.4);
        }
      }
    }
  };
  if (context.state === "suspended") {
    void context.resume().then(play).catch(onAudioError);
  } else {
    play();
  }
}

export default function OrdersBoard({ rate, role }: { rate: number; role: StaffRole }) {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [status, setStatus] = useState<OrderStatus | "active" | "all">("active");
  const [type, setType] = useState<OrderType | "all">("all");
  const [table, setTable] = useState("all");
  const [destination, setDestination] = useState("all");
  const [dateMode, setDateMode] = useState<DateMode>("all");
  const [selectedDate, setSelectedDate] = useState("");
  const [tables, setTables] = useState<string[]>([]);
  const [destinations, setDestinations] = useState<string[]>([]);
  const [sound, setSound] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setSound(window.localStorage.getItem(soundPreferenceKey) !== "false");
  }, []);

  async function load() {
    const db = createClient();
    let q = db.from("orders").select("*, order_items(*)").order("created_at", { ascending: false }).limit(200);
    const f = current.current;
    if (role === "driver") q = q.eq("type", "delivery");
    if (f.status === "active") q = q.in("status", ["pending", "accepted", "preparing", "ready"]);
    else if (f.status !== "all") q = q.eq("status", f.status);
    if (f.type !== "all") q = q.eq("type", f.type);
    if (f.table !== "all") q = q.eq("table_label", f.table);
    if (f.destination !== "all") q = q.eq("delivery_zone", f.destination);
    const today = dateInOperationalTimeZone(Date.now());
    const date = f.dateMode === "today" ? today
      : f.dateMode === "yesterday" ? shiftDate(today, -1)
        : f.dateMode === "specific" ? f.selectedDate : "";
    if (date) {
      q = q.gte("created_at", operationalDayStart(date))
        .lt("created_at", operationalDayStart(shiftDate(date, 1)));
    }
    const [o, t, d] = await Promise.all([
      q,
      db.from("restaurant_tables").select("label").order("label"),
      db.from("orders").select("delivery_zone").not("delivery_zone", "is", null)
        .order("created_at", { ascending: false }).limit(1000),
    ]);
    if (o.error || d.error) { setError("Gagal memuat pesanan atau tujuan pengiriman. Periksa koneksi."); return; }
    if (f !== current.current) return;
    setError((e) => (e.startsWith("Gagal memuat") ? "" : e));
    setOrders(o.data as Order[]);
    if (t.data) setTables(t.data.map((x) => x.label as string));
    setDestinations([...new Set(d.data.map((x) => x.delivery_zone).filter((zone): zone is string => Boolean(zone?.trim())))].sort());
  }
  const current = useRef<Filters>({ status, type, table, destination, dateMode, selectedDate });
  function filter(patch: Partial<Filters>) {
    current.current = { ...current.current, ...patch };
    setStatus(current.current.status);
    setType(current.current.type);
    setTable(current.current.table);
    setDestination(current.current.destination);
    setDateMode(current.current.dateMode);
    setSelectedDate(current.current.selectedDate);
    load();
  }
  useLive(load, () => { if (sound) beep(() => setError(audioErrorMessage)); });

  async function change(o: Order, s: OrderStatus) {
    if (s === "cancelled" && !confirm(`Batalkan pesanan ${o.order_number}?`)) return;
    setError("");
    const r = await setOrderStatus(o.id, s);
    if (r.error) setError(r.error);
    load();
  }

  async function remove(o: Order) {
    if (!confirm(`Hapus riwayat pesanan ${o.order_number}? Detail pesanan dan log cetak juga akan dihapus, statistik penjualan dapat berubah, dan tindakan ini tidak dapat dibatalkan.`)) return;
    setError("");
    const r = await deleteOrder(o.id);
    if (r.error) setError(r.error);
    else load();
  }

  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="font-display text-2xl">Pesanan</h1>
        <button className="btn-line" onClick={() => {
          const enabled = !sound;
          window.localStorage.setItem(soundPreferenceKey, String(enabled));
          if (enabled) { audio = new AudioContext(); beep(() => setError(audioErrorMessage)); }
          else { audio?.close(); audio = null; }
          setSound(enabled);
        }}>{sound ? <Bell size={16} /> : <BellOff size={16} />} Suara {sound ? "aktif" : "mati"}</button>
      </div>
      <div className={`mb-4 grid gap-2 ${role === "driver" ? "grid-cols-2" : "grid-cols-2 md:grid-cols-4"}`}>
        <select className="field !text-sm" aria-label="Filter status" value={status} onChange={(e) => filter({ status: e.target.value as Filters["status"] })}>
          <option value="active">Aktif</option><option value="all">Semua status</option>
          {Object.entries(statusLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        {role !== "driver" && (
          <>
            <select className="field !text-sm" aria-label="Filter jenis" value={type} onChange={(e) => filter({ type: e.target.value as Filters["type"] })}>
              <option value="all">Semua jenis</option>
              {Object.entries(typeLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select className="field !text-sm" aria-label="Filter meja" value={table} onChange={(e) => filter({ table: e.target.value })}>
              <option value="all">Semua meja</option>
              {[...new Set([...tables, "Booking"])].map((t) => <option key={t}>{t}</option>)}
            </select>
          </>
        )}
        <select className="field !text-sm" aria-label="Filter tujuan pengiriman" value={destination}
          onChange={(e) => filter({ destination: e.target.value })}>
          <option value="all">Semua tujuan</option>
          {destinations.map((zone) => <option key={zone} value={zone}>{zone}</option>)}
        </select>
      </div>
      <div className="mb-4 space-y-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter tanggal pesanan">
          {([
            ["all", "Semua tanggal"],
            ["today", "Hari ini"],
            ["yesterday", "Kemarin"],
          ] as const).map(([mode, label]) => (
            <button key={mode} type="button" className={`btn-line !text-sm ${dateMode === mode ? "!border-gold !bg-gold-soft" : ""}`}
              aria-pressed={dateMode === mode}
              onClick={() => filter({ dateMode: mode, selectedDate: "" })}>{label}</button>
          ))}
        </div>
        <label className="block text-sm text-neutral-600">
          Tanggal tertentu
          <input className="field mt-1 !text-sm" type="date" aria-label="Pilih tanggal pesanan" value={selectedDate}
            onChange={(e) => filter({ dateMode: e.target.value ? "specific" : "all", selectedDate: e.target.value })} />
        </label>
      </div>
      {error && <p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {orders === null ? <p className="text-sm text-neutral-500">Memuat…</p>
        : !orders.length ? <p className="py-16 text-center text-sm text-neutral-500">Tidak ada pesanan.</p>
        : (
          <div className="grid items-start gap-3 md:grid-cols-2 lg:grid-cols-3">
            {orders.map((o) => (
              <article key={o.id} data-testid="order-card" className={`card ${o.status === "pending" ? "!border-gold" : ""}`}>
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-semibold">{o.order_number}</p>
                    <p className="text-xs text-neutral-500">{dateTime(o.created_at)}</p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusBadgeClass(o.status)}`}>{statusLabel[o.status]}</span>
                </div>
                <p className="mt-2 text-sm font-medium">{typeLabel[o.type]}{o.table_label && ` · ${o.table_label}`}</p>
                {o.status === "completed" && (
                  <p className="mt-1 text-xs text-neutral-500">
                    Diselesaikan oleh: <b>{o.completed_by_name ?? "Akun tidak tersedia"}</b>
                    {o.completed_by_role && ` (${roleLabel[o.completed_by_role]})`}
                    {o.completed_at && ` · ${dateTime(o.completed_at)}`}
                  </p>
                )}
                {o.customer_name && <p className="text-sm">{o.customer_name}</p>}
                {o.type === "delivery" && o.payment_method && (
                  <p className="text-sm">Pembayaran: {o.payment_method === "cash" ? "Cash" : "Transfer"}</p>
                )}
                {o.arrival_time && <p className="text-sm">Jam kedatangan: {o.arrival_time.slice(0, 5)}</p>}
                {o.customer_phone && <a className="block text-sm underline" href={`tel:${o.customer_phone}`}>{o.customer_phone}</a>}
                {o.delivery_address && <p className="mt-1 whitespace-pre-line text-sm text-neutral-600">{o.delivery_zone}: {o.delivery_address}</p>}
                {o.type === "delivery" && (
                  <div className="mt-2 rounded-lg bg-neutral-50 p-2 text-sm">
                    <p className="font-medium">Petugas delivery: {o.delivery_staff_name?.trim() || "Petugas belum ditentukan"}</p>
                    {o.delivery_staff_phone?.trim()
                      ? <a className="text-xs underline" href={`tel:${o.delivery_staff_phone.replace(/[^\d+]/g, "")}`}>{o.delivery_staff_phone}</a>
                      : <p className="text-xs text-neutral-500">Nomor petugas belum tersedia.</p>}
                  </div>
                )}
                <ul className="mt-3 space-y-2 border-t border-neutral-100 pt-3 text-sm">
                  {o.order_items.map((i) => (
                    <li key={i.id}>
                      <div className="flex justify-between gap-2">
                        <span><b>{i.quantity}×</b> {i.item_name}{i.variant_name && ` (${i.variant_name})`}</span>
                        <span className="shrink-0">{egp(i.unit_price_egp * i.quantity)}</span>
                      </div>
                      <p className="text-xs text-neutral-500">@ {egp(i.unit_price_egp)} / {idr(i.unit_price_idr)}</p>
                      {i.note && <p className="text-xs text-red-700">Catatan: {i.note}</p>}
                    </li>
                  ))}
                </ul>
                {o.note && <p className="mt-2 rounded-lg bg-neutral-50 p-2 text-xs">Catatan pesanan: {o.note}</p>}
                {role !== "driver" && o.type === "delivery" && !["completed", "cancelled"].includes(o.status) && (
                  <FeeForm key={`${o.id}-${o.delivery_fee_egp}`} order={o} rate={rate} onSaved={load} onError={setError} />
                )}
                {o.type === "delivery" && (
                  <p className="mt-2 text-xs">Ongkir: {o.delivery_fee_egp === null ? <b className="text-red-700">belum diisi</b> : `${egp(o.delivery_fee_egp)} / ${idr(o.delivery_fee_idr!)}`}</p>
                )}
                <div className="mt-3 flex items-end justify-between border-t border-neutral-100 pt-3">
                  <span className="text-xs text-neutral-500">Total</span>
                  <span className="text-right"><b>{egp(o.total_egp)}</b><span className="block text-xs text-neutral-500">{idr(o.total_idr)}</span></span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {next[o.status] && <button className="btn-dark flex-1 !px-3" onClick={() => change(o, next[o.status]!)}>→ {statusLabel[next[o.status]!]}</button>}
                  {role !== "driver" && next[o.status] && <button className="btn-line !px-3 !text-red-700" onClick={() => change(o, "cancelled")}>Cancel</button>}
                  {role !== "driver" && status === "all" && ["completed", "cancelled"].includes(o.status) && (
                    <button className="btn-line w-full !text-red-700" onClick={() => remove(o)}><Trash2 size={16} /> Hapus riwayat</button>
                  )}
                  {role !== "driver" && <a className="btn-line w-full" target="_blank" href={`/admin/receipt/${o.id}`}><Printer size={16} /> Print Receipt</a>}
                </div>
              </article>
            ))}
          </div>
        )}
    </>
  );
}

function FeeForm({ order, rate, onSaved, onError }: { order: Order; rate: number; onSaved: () => void; onError: (m: string) => void }) {
  const [e, setE] = useState(order.delivery_fee_egp?.toString() ?? "");
  const [i, setI] = useState(order.delivery_fee_idr?.toString() ?? "");
  return (
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer py-1 text-gold-dark">Isi / ubah ongkir</summary>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <label>EGP<input className="field !text-sm" type="number" min="0" step="0.01" aria-label="Ongkir EGP" value={e}
          onChange={(ev) => { setE(ev.target.value); setI(ev.target.value ? String(Math.round(Number(ev.target.value) * rate)) : ""); }} /></label>
        <label>IDR<input className="field !text-sm" type="number" min="0" aria-label="Ongkir IDR" value={i} onChange={(ev) => setI(ev.target.value)} /></label>
      </div>
      <button className="btn-gold mt-2 w-full" disabled={e === "" || i === ""} onClick={async () => {
        onError("");
        const r = await setDeliveryFee(order.id, Number(e), Number(i));
        if (r.error) onError(r.error); else onSaved();
      }}>Simpan ongkir</button>
    </details>
  );
}
