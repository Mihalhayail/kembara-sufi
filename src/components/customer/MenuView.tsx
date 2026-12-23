"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Check, Minus, Plus } from "lucide-react";
import { useCart } from "@/lib/cart";
import { egp, idr } from "@/lib/format";
import type { Category, MenuItem } from "@/lib/types";
import MenuImage from "./MenuImage";

type Props = {
  categories: Category[]; items: MenuItem[]; kind: "food" | "drink" | null;
  scanned: { code: string; label: string } | null; booking: boolean; badScan: boolean;
};

export default function MenuView({ categories, items, kind, scanned, booking, badScan }: Props) {
  const router = useRouter();
  const cart = useCart();
  const [slug, setSlug] = useState("all");
  const [selected, setSelected] = useState<MenuItem | null>(null);

  const code = scanned?.code;
  useEffect(() => {
    if (!cart.ready) return;
    if (booking) cart.setTable({ code: "TABLE_000", label: "Booking" });
    else if (scanned) cart.setTable(scanned);
    else cart.setTable(null);
  }, [cart.ready, booking, code]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setSlug("all"), [kind]);

  const visible = categories.filter((c) =>
    slug === "all" ? !kind || c.kind === kind : c.slug === slug);
  const table = booking ? { code: "TABLE_000", label: "Booking" } : scanned;

  return (
    <>
      {badScan && (
        <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">
          QR meja ini tidak valid atau sudah nonaktif. Kamu tetap bisa memesan takeaway atau delivery.
        </p>
      )}
      {table && (
        <p data-testid="table-banner" className="mt-4 rounded-xl bg-gold-soft px-4 py-2 text-sm">
          {booking ? <>Mode <b>Booking</b></> : <>Kamu memesan dari <b>{table.label}</b></>}
        </p>
      )}
      <div className="no-scrollbar sticky top-14 z-20 -mx-4 flex gap-2 overflow-x-auto bg-white px-4 py-3">
        {[{ slug: "all", name: "Semua" }, ...categories].map((c) => (
          <button key={c.slug}
            onClick={() => {
              setSlug(c.slug);
              if (kind) {
                const params = new URLSearchParams();
                if (booking) params.set("table", "TABLE_000");
                else if (scanned) params.set("table", scanned.code);
                const query = params.toString();
                router.replace(query ? `/menu?${query}` : "/menu", { scroll: false });
              }
              window.scrollTo({ top: 0 });
            }}
            className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-medium transition ${
              slug === c.slug ? "bg-ink text-white" : "bg-neutral-100 text-neutral-700"}`}>
            {c.name}
          </button>
        ))}
      </div>

      {visible.map((cat) => {
        const list = items.filter((i) => i.category_id === cat.id && i.menu_variants.length > 0);
        if (!list.length) return null;
        return (
          <section key={cat.id} className="mb-10">
            <h2 className="mt-3 font-display text-2xl">{cat.name}</h2>
            {cat.note && <p className="mt-1 text-sm text-neutral-500">{cat.note}</p>}
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
              {list.map((item) => {
                const open = item.menu_variants.filter((v) => v.is_available);
                const vs = open.length ? open : item.menu_variants;
                const min = vs.reduce((a, b) => (b.price_egp < a.price_egp ? b : a));
                const varied = vs.some((v) => v.price_egp !== min.price_egp);
                const sold = !item.is_available || !open.length;
                return (
                  <article key={item.id} className="flex flex-col overflow-hidden rounded-2xl border border-neutral-100 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                    <MenuImage url={item.image_url} name={item.name} slug={cat.slug} />
                    <div className="flex flex-1 flex-col p-3">
                      <h3 className="text-sm font-semibold leading-snug">{item.name}</h3>
                      {item.description && <p className="mt-1 text-xs text-neutral-500">{item.description}</p>}
                      {vs.some((v) => v.name) && <p className="mt-1 text-xs text-neutral-500">{vs.map((v) => v.name).join(" · ")}</p>}
                      <div className="mb-3 mt-auto pt-2">
                        <p className="text-sm font-bold text-gold-dark">{varied && <span className="font-normal">mulai </span>}{egp(min.price_egp)}</p>
                        <p className="text-xs text-neutral-500">{idr(min.price_idr)}</p>
                      </div>
                      <button className="btn-gold !px-2 !text-xs" disabled={sold} onClick={() => setSelected(item)}>
                        {sold ? "Habis" : "Add to Cart"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}

      {selected && <AddSheet item={selected} onClose={() => setSelected(null)} />}

      {cart.count > 0 && !selected && (
        <Link href="/cart" className="fixed inset-x-4 bottom-4 z-20 mx-auto flex min-h-14 max-w-md items-center justify-between rounded-full bg-ink px-6 text-white shadow-lg">
          <span className="text-sm font-semibold">Lihat keranjang ({cart.count})</span>
          <span className="text-sm font-semibold text-gold">{egp(cart.totalEgp)}</span>
        </Link>
      )}
    </>
  );
}

function AddSheet({ item, onClose }: { item: MenuItem; onClose: () => void }) {
  const { add } = useCart();
  const options = item.menu_variants.filter((v) => v.is_available);
  const [id, setId] = useState(options.length === 1 ? options[0].id : "");
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const v = options.find((o) => o.id === id);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-label={item.name} className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="font-display text-2xl">{item.name}</h3>
        {item.description && <p className="mt-1 text-sm text-neutral-500">{item.description}</p>}
        {item.menu_variants.some((o) => o.name) && (
          <fieldset className="mt-4 space-y-2">
            <legend className="mb-2 text-sm font-semibold">Pilih penyajian</legend>
            {options.map((o) => (
              <label key={o.id} className={`flex min-h-12 cursor-pointer items-center justify-between rounded-xl border px-4 ${id === o.id ? "border-gold bg-gold-soft" : "border-neutral-200"}`}>
                <span className="flex items-center gap-2 text-sm font-medium">
                  <input type="radio" name="variant" className="sr-only" checked={id === o.id} onChange={() => setId(o.id)} />
                  {o.name || "Standar"} {id === o.id && <Check size={16} />}
                </span>
                <span className="text-right text-xs"><b>{egp(o.price_egp)}</b><br /><span className="text-neutral-500">{idr(o.price_idr)}</span></span>
              </label>
            ))}
          </fieldset>
        )}
        <label className="mt-4 block text-sm font-semibold">Catatan (opsional)
          <textarea className="field mt-2 font-normal" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Contoh: tidak pedas" />
        </label>
        <div className="mt-4 flex items-center justify-between">
          <span className="text-sm font-semibold">Jumlah</span>
          <div className="flex items-center gap-2">
            <button className="btn-line !px-3" aria-label="Kurangi" onClick={() => setQuantity(Math.max(1, quantity - 1))}><Minus size={16} /></button>
            <span className="w-8 text-center font-semibold">{quantity}</span>
            <button className="btn-line !px-3" aria-label="Tambah" onClick={() => setQuantity(Math.min(99, quantity + 1))}><Plus size={16} /></button>
          </div>
        </div>
        <button className="btn-gold mt-5 w-full" disabled={!v}
          onClick={() => {
            if (!v) return;
            add({ variantId: v.id, itemName: item.name, variantName: v.name, priceEgp: v.price_egp, priceIdr: v.price_idr, quantity, note: note.trim() });
            onClose();
          }}>
          {v ? `Add to Cart · ${egp(v.price_egp * quantity)}` : "Pilih penyajian dulu"}
        </button>
        <button className="btn mt-1 w-full text-neutral-500" onClick={onClose}>Batal</button>
      </div>
    </div>
  );
}
