"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, Plus, Printer, Trash2 } from "lucide-react";
import { addTable, deleteTable, setTableActive } from "@/app/actions/admin";
import type { TableRow } from "@/lib/types";

export default function TablesManager({ tables }: { tables: TableRow[] }) {
  const n = tables.reduce((m, t) => Math.max(m, Number(t.code.match(/^TABLE_(\d+)$/)?.[1] ?? 0)), 0) + 1;
  const [label, setLabel] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [only, setOnly] = useState<string | null>(null);
  const [base, setBase] = useState("");
  useEffect(() => setBase((process.env.NEXT_PUBLIC_SITE_URL || window.location.origin).replace(/\/$/, "")), []);
  useEffect(() => {
    if (!only) return;
    const done = () => setOnly(null);
    window.addEventListener("afterprint", done, { once: true });
    window.print();
    return () => window.removeEventListener("afterprint", done);
  }, [only]);

  const defLabel = `Meja ${String(n).padStart(2, "0")}`, defCode = `TABLE_${String(n).padStart(3, "0")}`;
  async function add(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const r = await addTable(label || defLabel, code || defCode);
    if (r.error) setError(r.error); else { setLabel(""); setCode(""); }
  }
  async function act(p: Promise<{ error?: string }>) {
    setError("");
    const r = await p;
    if (r.error) setError(r.error);
  }

  return (
    <>
      <h1 className="mb-4 font-display text-2xl print:hidden">Meja & QR Code</h1>
      <form onSubmit={add} className="card mb-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto] print:hidden">
        <input className="field !text-sm" aria-label="Nama meja" placeholder={defLabel} value={label} onChange={(e) => setLabel(e.target.value)} />
        <input className="field !text-sm" aria-label="Kode meja" placeholder={defCode} value={code} onChange={(e) => setCode(e.target.value)} />
        <button className="btn-gold"><Plus size={16} /> Tambah meja</button>
      </form>
      {error && <p role="alert" className="mb-3 text-sm text-red-700 print:hidden">{error}</p>}
      {base.includes("localhost") && <p className="mb-3 rounded-xl bg-gold-soft p-3 text-xs print:hidden">QR saat ini mengarah ke {base}. Isi <code>NEXT_PUBLIC_SITE_URL</code> dengan domain asli sebelum mencetak QR untuk meja.</p>}
      {!!tables.length && <button className="btn-line mb-4 print:hidden" onClick={() => setOnly("*")}><Printer size={16} /> Cetak semua QR aktif</button>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-2">
        {tables.map((t) => (
          <div key={t.id} data-testid="table-card" className={`card break-inside-avoid text-center ${only && only !== t.id && !(only === "*" && t.is_active) ? "print:hidden" : ""} ${!only && !t.is_active ? "print:hidden" : ""}`}>
            <p className="font-display text-xl">Kembara Sufi</p>
            <p className="text-lg font-semibold">{t.label}</p>
            {base && <Qr url={`${base}/menu?table=${encodeURIComponent(t.code)}`} name={t.code} />}
            <p className="text-xs text-neutral-500">Scan untuk memesan</p>
            <div className="mt-3 flex items-center justify-center gap-1 print:hidden">
              <button className="btn-line !px-3 !text-xs" onClick={() => setOnly(t.id)}><Printer size={15} /> Cetak</button>
              <button className="btn-line !px-3 !text-xs" onClick={() => act(setTableActive(t.id, !t.is_active))}>{t.is_active ? "Nonaktifkan" : "Aktifkan"}</button>
              <button className="grid size-11 place-items-center text-red-700" aria-label={`Hapus ${t.label}`} onClick={() => confirm(`Hapus ${t.label}? QR-nya tidak akan berlaku lagi.`) && act(deleteTable(t.id))}><Trash2 size={17} /></button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function Qr({ url, name }: { url: string; name: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => { QRCode.toDataURL(url, { width: 800, margin: 2 }).then(setSrc); }, [url]);
  if (!src) return null;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={`QR ${name}`} className="mx-auto my-2 w-48" />
      <p className="break-all text-[10px] text-neutral-400">{url}</p>
      <a className="btn-line my-2 !text-xs print:hidden" href={src} download={`QR-${name}.png`}><Download size={15} /> Unduh PNG</a>
    </>
  );
}
