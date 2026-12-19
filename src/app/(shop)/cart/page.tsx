"use client";
import Link from "next/link";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useCart } from "@/lib/cart";
import { egp, idr } from "@/lib/format";

export default function CartPage() {
  const c = useCart();
  if (!c.ready) return null;
  if (!c.lines.length) return (
    <div className="py-24 text-center">
      <h1 className="font-display text-2xl">Keranjang masih kosong</h1>
      <Link href="/menu" className="btn-gold mt-6">Lihat menu</Link>
    </div>
  );
  return (
    <div className="mx-auto max-w-xl pt-6">
      <h1 className="font-display text-3xl">Keranjang</h1>
      <ul className="mt-5 space-y-3">
        {c.lines.map((l) => (
          <li key={l.key} className="card">
            <div className="flex justify-between gap-3">
              <div>
                <p className="font-semibold">{l.itemName}</p>
                {l.variantName && <p className="text-sm text-neutral-500">{l.variantName}</p>}
                <p className="mt-1 text-xs text-neutral-500">{egp(l.priceEgp)} · {idr(l.priceIdr)}</p>
              </div>
              <button className="grid size-11 place-items-center text-neutral-400" aria-label={`Hapus ${l.itemName}`} onClick={() => c.remove(l.key)}><Trash2 size={18} /></button>
            </div>
            <input className="field mt-2 !text-sm" placeholder="Catatan untuk menu ini" maxLength={300} value={l.note} onChange={(e) => c.setNote(l.key, e.target.value)} />
            <div className="mt-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button className="btn-line !px-3" aria-label="Kurangi" onClick={() => c.setQuantity(l.key, l.quantity - 1)}><Minus size={16} /></button>
                <span className="w-8 text-center font-semibold">{l.quantity}</span>
                <button className="btn-line !px-3" aria-label="Tambah" onClick={() => c.setQuantity(l.key, l.quantity + 1)}><Plus size={16} /></button>
              </div>
              <div className="text-right">
                <p className="text-sm font-bold">{egp(l.priceEgp * l.quantity)}</p>
                <p className="text-xs text-neutral-500">{idr(l.priceIdr * l.quantity)}</p>
              </div>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex justify-between border-t border-neutral-100 pt-4">
        <span className="font-semibold">Subtotal</span>
        <span className="text-right"><b>{egp(c.totalEgp)}</b><br /><span className="text-sm text-neutral-500">{idr(c.totalIdr)}</span></span>
      </div>
      <Link href="/checkout" className="btn-gold mt-5 w-full">Lanjut ke checkout</Link>
      <div className="mt-2 flex justify-between">
        <Link href="/menu" className="btn text-neutral-600">Tambah menu lagi</Link>
        <button className="btn text-neutral-400" onClick={() => confirm("Kosongkan keranjang?") && c.clear()}>Kosongkan</button>
      </div>
    </div>
  );
}
