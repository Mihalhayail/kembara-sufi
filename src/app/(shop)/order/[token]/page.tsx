import Link from "next/link";
import { notFound } from "next/navigation";
import AutoRefresh from "@/components/customer/AutoRefresh";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSettings } from "@/lib/data";
import { dateTime, egp, idr, statusLabel, typeLabel } from "@/lib/format";
import type { Order } from "@/lib/types";

export default async function OrderPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(token)) notFound();
  // Hanya pemegang token acak ini yang bisa melihat pesanan; telepon pelanggan tidak diambil.
  const { data } = await createAdminClient().from("orders")
    .select("order_number, type, status, table_label, customer_name, arrival_time, payment_method, delivery_zone, delivery_staff_name, delivery_staff_phone, delivery_fee_egp, delivery_fee_idr, total_egp, total_idr, created_at, order_items(id, item_name, variant_name, unit_price_egp, unit_price_idr, quantity, note)")
    .eq("public_token", token).maybeSingle();
  if (!data) notFound();
  const o = data as unknown as Order;
  const settings = await getSettings();
  const finished = o.status === "completed" || o.status === "cancelled";

  return (
    <div className="mx-auto max-w-xl pt-8">
      {!finished && <AutoRefresh seconds={10} />}
      <p className="text-center text-sm text-neutral-500">Nomor pesanan</p>
      <h1 data-testid="order-number" className="text-center font-display text-3xl">{o.order_number}</h1>
      <p className="mt-4 text-center">
        <span data-testid="order-status" className={`inline-block rounded-full px-4 py-2 text-sm font-semibold ${o.status === "cancelled" ? "bg-red-50 text-red-800" : "bg-gold-soft text-gold-dark"}`}>{statusLabel[o.status]}</span>
      </p>
      <div className="card mt-6 text-sm">
        <p className="text-neutral-500">{typeLabel[o.type]}{o.table_label && ` · ${o.table_label}`}{o.delivery_zone && ` · ${o.delivery_zone}`} · {dateTime(o.created_at)}</p>
        {o.customer_name && <p className="mt-2">Nama: {o.customer_name}</p>}
        {o.arrival_time && <p>Jam kedatangan: {o.arrival_time.slice(0, 5)}</p>}
        {o.type === "delivery" && o.payment_method && <p>Metode pembayaran: {o.payment_method === "cash" ? "Cash" : "Transfer"}</p>}
        {o.type === "delivery" && (
          <div className="mt-4 rounded-xl bg-gold-soft p-3">
            <p className="font-semibold">Petugas delivery</p>
            <p>{o.delivery_staff_name?.trim() || "Petugas belum ditentukan"}</p>
            {o.delivery_staff_phone?.trim()
              ? <a className="text-sm underline" href={`tel:${o.delivery_staff_phone.replace(/[^\d+]/g, "")}`}>{o.delivery_staff_phone}</a>
              : <p className="text-xs text-neutral-600">Nomor petugas belum tersedia. Silakan hubungi restoran.</p>}
          </div>
        )}
        <ul className="mt-4 space-y-3">
          {o.order_items.map((i) => (
            <li key={i.id} className="flex justify-between gap-3">
              <span>{i.quantity}× {i.item_name}{i.variant_name && ` (${i.variant_name})`}{i.note && <span className="block text-xs text-neutral-500">{i.note}</span>}</span>
              <span className="shrink-0 text-right">{egp(i.unit_price_egp * i.quantity)}<span className="block text-xs text-neutral-500">{idr(i.unit_price_idr * i.quantity)}</span></span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-2 border-t border-neutral-100 pt-3">
          {o.type === "delivery" && (
            <div className="flex justify-between"><dt>Ongkir</dt><dd>{o.delivery_fee_egp === null ? "Menunggu tarif Uber" : `${egp(o.delivery_fee_egp)} · ${idr(o.delivery_fee_idr!)}`}</dd></div>
          )}
          <div className="flex items-end justify-between"><dt className="font-semibold">Total</dt>
            <dd className="text-right"><b className="text-lg">{egp(o.total_egp)}</b><span className="block text-neutral-500">{idr(o.total_idr)}</span></dd></div>
        </dl>
      </div>
      {settings.payment_info && <p className="mt-4 whitespace-pre-line rounded-xl bg-neutral-50 p-3 text-xs text-neutral-600">{settings.payment_info}</p>}
      {!finished && <p className="mt-4 text-center text-xs text-neutral-500">Status diperbarui otomatis. Simpan halaman ini untuk memantau pesananmu.</p>}
      <div className="mt-6 text-center"><Link href="/menu" className="btn-line">Pesan lagi</Link></div>
    </div>
  );
}
