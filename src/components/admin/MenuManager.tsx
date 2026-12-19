"use client";
import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { deleteMenuItem, saveMenuItem } from "@/app/actions/admin";
import { createClient } from "@/lib/supabase/client";
import { egp } from "@/lib/format";
import type { Category, MenuItem } from "@/lib/types";
import MenuImage from "@/components/customer/MenuImage";

type VForm = { id?: string; name: string; price_egp: string; price_idr: string; is_available: boolean };
type Form = { id?: string; category_id: string; name: string; description: string; image_url: string | null; is_available: boolean; variants: VForm[] };

const emptyVariant: VForm = { name: "", price_egp: "", price_idr: "", is_available: true };

export default function MenuManager({ categories, items, rate }: { categories: Category[]; items: MenuItem[]; rate: number }) {
  const [form, setForm] = useState<Form | null>(null);
  const [search, setSearch] = useState("");
  const [cat, setCat] = useState("all");

  const edit = (m: MenuItem) => setForm({
    id: m.id, category_id: m.category_id, name: m.name, description: m.description ?? "", image_url: m.image_url, is_available: m.is_available,
    variants: m.menu_variants.map((v) => ({ id: v.id, name: v.name, price_egp: String(v.price_egp), price_idr: String(v.price_idr), is_available: v.is_available })),
  });
  async function remove(m: MenuItem) {
    if (!confirm(`Hapus "${m.name}"? Riwayat pesanan tetap tersimpan.`)) return;
    const r = await deleteMenuItem(m.id);
    if (r.error) alert(r.error);
  }
  const list = items.filter((m) => (cat === "all" || m.category_id === cat) && m.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="font-display text-2xl">Menu <span className="text-base text-neutral-400">({items.length})</span></h1>
        <button className="btn-gold" onClick={() => setForm({ category_id: categories[0]?.id ?? "", name: "", description: "", image_url: null, is_available: true, variants: [{ ...emptyVariant }] })}><Plus size={16} /> Tambah menu</button>
      </div>
      <div className="mb-4 grid grid-cols-2 gap-2">
        <input className="field !text-sm" placeholder="Cari menu…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="field !text-sm" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="all">Semua kategori</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <ul className="grid gap-2 md:grid-cols-2">
        {list.map((m) => {
          const c = categories.find((x) => x.id === m.category_id);
          return (
            <li key={m.id} className="card flex items-center gap-3 !p-2">
              <div className="w-20 shrink-0 overflow-hidden rounded-xl"><MenuImage url={m.image_url} name={m.name} slug={c?.slug} /></div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{m.name}</p>
                <p className="text-xs text-neutral-500">{c?.name}{!m.is_available && <b className="text-red-700"> · Habis</b>}</p>
                <p className="text-xs">{m.menu_variants.map((v) => `${v.name ? v.name + " " : ""}${egp(v.price_egp)}${v.is_available ? "" : " (habis)"}`).join(" · ")}</p>
              </div>
              <button className="grid size-11 place-items-center" aria-label={`Edit ${m.name}`} onClick={() => edit(m)}><Pencil size={17} /></button>
              <button className="grid size-11 place-items-center text-red-700" aria-label={`Hapus ${m.name}`} onClick={() => remove(m)}><Trash2 size={17} /></button>
            </li>
          );
        })}
      </ul>
      {form && <Editor initial={form} categories={categories} rate={rate} onClose={() => setForm(null)} />}
    </>
  );
}

function Editor({ initial, categories, rate, onClose }: { initial: Form; categories: Category[]; rate: number; onClose: () => void }) {
  const [f, setF] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const setV = (i: number, patch: Partial<VForm>) => setF({ ...f, variants: f.variants.map((v, k) => (k === i ? { ...v, ...patch } : v)) });

  async function upload(file: File) {
    setError("");
    if (file.size > 5 * 1024 * 1024) return setError("Ukuran foto maksimal 5 MB.");
    const ext = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as Record<string, string>)[file.type];
    if (!ext) return setError("Format foto harus JPG, PNG, atau WebP.");
    setBusy(true);
    const db = createClient();
    const path = `${crypto.randomUUID()}.${ext}`;
    const { error } = await db.storage.from("menu-images").upload(path, file, { contentType: file.type });
    setBusy(false);
    if (error) return setError(`Upload gagal: ${error.message}`);
    const url = db.storage.from("menu-images").getPublicUrl(path).data.publicUrl;
    setF((cur) => ({ ...cur, image_url: url }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setBusy(true);
    const r = await saveMenuItem({
      ...f, description: f.description.trim() || null,
      variants: f.variants.map((v) => ({ ...v, price_egp: Number(v.price_egp), price_idr: Number(v.price_idr) })),
    });
    setBusy(false);
    if (r.error) setError(r.error); else onClose();
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center">
      <form onSubmit={save} className="max-h-[92dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-3xl">
        <h2 className="font-display text-xl">{f.id ? "Edit menu" : "Tambah menu"}</h2>
        <div className="flex items-center gap-3">
          <div className="w-28 overflow-hidden rounded-xl"><MenuImage url={f.image_url} name={f.name || "?"} /></div>
          <div className="space-y-2 text-xs">
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            {f.image_url && <button type="button" className="block text-red-700" onClick={() => setF({ ...f, image_url: null })}>Hapus foto</button>}
          </div>
        </div>
        <label className="block text-sm font-medium">Nama
          <input className="field mt-1" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </label>
        <label className="block text-sm font-medium">Deskripsi (opsional)
          <textarea className="field mt-1" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </label>
        <label className="block text-sm font-medium">Kategori
          <select className="field mt-1" value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value })}>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" className="size-5 accent-[#c99a2e]" checked={f.is_available} onChange={(e) => setF({ ...f, is_available: e.target.checked })} /> Menu tersedia
        </label>
        <div>
          <p className="text-sm font-medium">Variasi & harga</p>
          <p className="text-xs text-neutral-500">Kalau menu tidak punya pilihan, biarkan satu baris dengan nama kosong.</p>
          {f.variants.map((v, i) => (
            <div key={v.id ?? `new-${i}`} className="mt-2 rounded-xl border border-neutral-200 p-2">
              <div className="flex gap-2">
                <input className="field !text-sm" placeholder="Nama variasi (mis. Panas)" value={v.name} onChange={(e) => setV(i, { name: e.target.value })} />
                {f.variants.length > 1 && <button type="button" className="grid w-11 shrink-0 place-items-center text-red-700" aria-label="Hapus variasi" onClick={() => setF({ ...f, variants: f.variants.filter((_, k) => k !== i) })}><Trash2 size={16} /></button>}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                <label>EGP<input className="field !text-sm" type="number" min="0" step="0.01" required value={v.price_egp} onChange={(e) => setV(i, { price_egp: e.target.value })} /></label>
                <label>IDR<input className="field !text-sm" type="number" min="0" step="1" required value={v.price_idr} onChange={(e) => setV(i, { price_idr: e.target.value })} /></label>
              </div>
              <div className="mt-1 flex items-center justify-between text-xs">
                <label className="flex min-h-10 items-center gap-2"><input type="checkbox" checked={v.is_available} onChange={(e) => setV(i, { is_available: e.target.checked })} /> Tersedia</label>
                {v.price_egp && <button type="button" className="min-h-10 text-gold-dark" onClick={() => setV(i, { price_idr: String(Math.round(Number(v.price_egp) * rate / 1000) * 1000) })}>Hitung IDR dari kurs</button>}
              </div>
            </div>
          ))}
          <button type="button" className="btn-line mt-2" onClick={() => setF({ ...f, variants: [...f.variants, { ...emptyVariant }] })}><Plus size={16} /> Tambah variasi</button>
        </div>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex gap-2">
          <button type="button" className="btn-line flex-1" onClick={onClose}>Batal</button>
          <button className="btn-dark flex-1" disabled={busy}>{busy ? "Tunggu…" : "Simpan"}</button>
        </div>
      </form>
    </div>
  );
}
