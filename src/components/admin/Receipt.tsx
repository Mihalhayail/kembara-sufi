"use client";
import { useEffect, useRef, useState } from "react";
import { Printer } from "lucide-react";
import { logPrint } from "@/app/actions/admin";
import { getPrinter, type Paper } from "@/lib/printing";
import { dateTime, egp, idr, typeLabel } from "@/lib/format";
import type { Order } from "@/lib/types";

export default function Receipt({ order: o, name }: { order: Order; name: string }) {
  const [paper, setPaper] = useState<Paper>("80mm");
  const [error, setError] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    try { if (localStorage.getItem("ks-paper") === "58mm") setPaper("58mm"); } catch {}
  }, []);
  function choose(p: Paper) {
    setPaper(p);
    try { localStorage.setItem("ks-paper", p); } catch {}
  }
  async function print() {
    setError("");
    await getPrinter().print(ref.current!, paper);
    const r = await logPrint(o.id, paper);
    if (r.error) setError(r.error);
  }
  const Line = () => <div className="my-2 border-t border-dashed border-black" />;
  const Row = ({ a, b, bold }: { a: React.ReactNode; b: React.ReactNode; bold?: boolean }) => (
    <div className={`flex justify-between gap-2 ${bold ? "font-bold" : ""}`}><span className="min-w-0 flex-1 break-words">{a}</span><span className="shrink-0 text-right">{b}</span></div>
  );
  return (
    <div className="min-h-dvh bg-neutral-100 p-4 print:min-h-0 print:bg-white print:p-0">
      <div className="mx-auto mb-4 flex max-w-sm flex-wrap justify-center gap-2 print:hidden">
        {(["58mm", "80mm"] as const).map((p) => (
          <button key={p} className={paper === p ? "btn-dark" : "btn-line"} onClick={() => choose(p)}>{p}</button>
        ))}
        <button className="btn-gold" onClick={print}><Printer size={16} /> Print Receipt</button>
        {error && <p className="w-full text-center text-xs text-red-700">{error}</p>}
      </div>
      <div ref={ref} data-testid="receipt"
        className={`mx-auto bg-white py-[1mm] font-mono leading-snug text-black ${paper === "58mm" ? "w-[58mm] px-[4mm] text-[10px]" : "w-[72mm] px-[2mm] text-[12px]"}`}>
        <p className="text-center text-[1.3em] font-bold uppercase">DAPUR KEMBARA SUFI</p>
        <p className="text-center">Alamat: 60 Jl. Abou Hayan Al Tawhid, Hay Sabi' </p>
        <p className="text-center">No. HP: +20 155-437-3075</p>
        {o.status === "cancelled" && <p className="mt-1 text-center font-bold">*** DIBATALKAN ***</p>}
        <Line />
        <p>No: {o.order_number}</p>
        <p>Waktu: {dateTime(o.created_at)}</p>
        <p>Meja: {o.table_label ?? "-"}</p>
        <p>Jenis: {typeLabel[o.type]}</p>
        {o.customer_name && <p>Nama: {o.customer_name}</p>}
        {o.type === "delivery" && o.payment_method && <p>Pembayaran: {o.payment_method === "cash" ? "Cash" : "Transfer"}</p>}
        {o.arrival_time && <p>Jam kedatangan: {o.arrival_time.slice(0, 5)}</p>}
        {o.customer_phone && <p>Telp: {o.customer_phone}</p>}
        {o.delivery_address && <p className="break-words">Alamat: {o.delivery_zone}, {o.delivery_address}</p>}
        <Line />
        {o.order_items.map((i) => (
          <div key={i.id} className="mb-2 break-inside-avoid">
            <p className="font-bold">{i.item_name}</p>
            {i.variant_name && <p>Variasi: {i.variant_name}</p>}
            {i.note && <p className="break-words">* {i.note}</p>}
            <Row a={`${i.quantity} x ${egp(i.unit_price_egp)}`} b={egp(i.unit_price_egp * i.quantity)} />
            <Row a={`    ${idr(i.unit_price_idr)}`} b={idr(i.unit_price_idr * i.quantity)} />
          </div>
        ))}
        {o.note && <p className="break-words">Catatan: {o.note}</p>}
        <Line />
        <Row a="Subtotal" b={egp(o.subtotal_egp)} />
        <Row a="" b={idr(o.subtotal_idr)} />
        {o.type === "delivery" && (o.delivery_fee_egp === null
          ? <Row a="Ongkir" b="belum diisi" />
          : <><Row a="Ongkir" b={egp(o.delivery_fee_egp)} /><Row a="" b={idr(o.delivery_fee_idr!)} /></>)}
        <Line />
        <Row bold a="TOTAL" b={egp(o.total_egp)} />
        <Row bold a="" b={idr(o.total_idr)} />
        <Line />
        <p className="text-center">Rek TF BSI: 1009419582</p>
        <p className="text-center">Atas Nama: NURAINI</p>
        <p className="text-center">Teurimong Geunaseh</p>
      </div>
    </div>
  );
}
