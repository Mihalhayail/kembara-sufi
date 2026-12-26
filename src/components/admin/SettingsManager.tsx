"use client";
import { useState } from "react";
import { deleteZone, saveDeliveryAssignment, savePrices, saveSettings, saveZone } from "@/app/actions/admin";
import type { DeliveryStaffAssignment, MenuItem, Settings, Zone } from "@/lib/types";

export default function SettingsManager({ settings, zones, items, assignments, readOnly = false }: {
  settings: Settings; zones: Zone[]; items: MenuItem[]; assignments: DeliveryStaffAssignment[];
  readOnly?: boolean;
}) {
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="font-display text-2xl">Pengaturan</h1>
      {readOnly && <p className="rounded-xl bg-neutral-100 p-3 text-sm text-neutral-600">Mode lihat saja. Hanya admin dan kasir yang dapat mengubah pengaturan.</p>}
      <General settings={settings} readOnly={readOnly} />
      <section className="card">
        <h2 className="font-semibold">Biaya pengiriman</h2>
        <p className="mt-1 text-xs text-neutral-500">Kosongkan EGP dan IDR untuk area dengan tarif aktual (mis. Uber).</p>
        <div className="mt-3 space-y-3">
          {zones.map((z) => <ZoneRow key={z.id} zone={z} readOnly={readOnly} />)}
          {!readOnly && <ZoneRow key={`new-${zones.length}`} readOnly={false} />}
        </div>
      </section>
      <section className="card">
        <h2 className="font-semibold">Petugas delivery per tujuan</h2>
        <p className="mt-1 text-xs text-neutral-500">Perubahan berlaku untuk pesanan baru. Nama dan nomor pada pesanan lama tetap tersimpan.</p>
        <p className="mt-1 text-xs text-neutral-500">Jika petugas tidak aktif atau nomor HP kosong, notifikasi tetap tampil dengan keterangan fallback.</p>
        <div className="mt-3 space-y-3">
          {zones.map((zone) => (
            <DeliveryStaffRow
              key={zone.id}
              zone={zone}
              assignment={assignments.find((entry) => entry.delivery_zone_id === zone.id)}
              readOnly={readOnly}
            />
          ))}
          {!zones.length && <p className="text-sm text-neutral-500">Belum ada tujuan pengiriman yang tersedia.</p>}
        </div>
      </section>
      <Prices items={items} readOnly={readOnly} />
    </div>
  );
}

function General({ settings, readOnly }: { settings: Settings; readOnly: boolean }) {
  const [name, setName] = useState(settings.restaurant_name);
  const [pay, setPay] = useState(settings.payment_info);
  const [rate, setRate] = useState(String(settings.egp_to_idr));
  const [opensAt, setOpensAt] = useState(settings.store_opens_at.slice(0, 5));
  const [closesAt, setClosesAt] = useState(settings.store_closes_at.slice(0, 5));
  const [temporarilyClosed, setTemporarilyClosed] = useState(settings.temporarily_closed);
  const [saturdayOpen, setSaturdayOpen] = useState(settings.saturday_open);
  const [msg, setMsg] = useState("");
  return (
    <form className="card space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setMsg("Menyimpan…");
      const r = await saveSettings({
        restaurant_name: name, payment_info: pay, egp_to_idr: Number(rate),
        store_opens_at: opensAt, store_closes_at: closesAt,
        temporarily_closed: temporarilyClosed,
        saturday_open: saturdayOpen,
      });
      setMsg(r.error ?? "Tersimpan.");
    }}>
      <h2 className="font-semibold">Umum</h2>
      <label className="block text-sm">Nama restoran<input className="field mt-1" disabled={readOnly} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="block text-sm">Informasi pembayaran (tampil di checkout)<textarea className="field mt-1" disabled={readOnly} rows={4} value={pay} onChange={(e) => setPay(e.target.value)} placeholder="Contoh: Bayar tunai di kasir, atau transfer ke …" /></label>
      <label className="block text-sm">Kurs: 1 EGP = … IDR<input className="field mt-1" disabled={readOnly} type="number" step="0.01" min="0" value={rate} onChange={(e) => setRate(e.target.value)} />
        <span className="mt-1 block text-xs text-neutral-500">Dipakai untuk menghitung IDR ongkir aktual dan saran harga IDR. Harga menu tidak berubah otomatis.</span></label>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="text-sm font-medium">Jam operasional (waktu Kairo)</legend>
        <label className="block text-sm">Jam buka
          <input className="field mt-1" disabled={readOnly} type="time" required value={opensAt} onChange={(e) => setOpensAt(e.target.value)} />
        </label>
        <label className="block text-sm">Jam tutup
          <input className="field mt-1" disabled={readOnly} type="time" required value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
        </label>
        <p className="text-xs text-neutral-500 sm:col-span-2">Pemesanan dibuka pada jam buka dan ditutup tepat pada jam tutup. Jam tutup setelah tengah malam juga didukung.</p>
      </fieldset>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" disabled={readOnly} checked={temporarilyClosed}
          onChange={(e) => setTemporarilyClosed(e.target.checked)} />
        Tutup website sementara
      </label>
      <p className="text-xs text-neutral-500">Jika dicentang, seluruh halaman pelanggan dan pemesanan ditutup sampai opsi ini dinonaktifkan. Halaman admin tetap dapat dibuka.</p>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" disabled={readOnly} checked={saturdayOpen}
          onChange={(e) => setSaturdayOpen(e.target.checked)} />
        Buka website pada hari Sabtu
      </label>
      <p className="text-xs text-neutral-500">Jika aktif, website mengikuti jam operasional pada hari Sabtu. Jika tidak aktif, pemesanan selalu ditutup pada hari Sabtu.</p>
      {!readOnly && <div className="flex items-center gap-3"><button className="btn-dark">Simpan</button><span className="text-sm text-neutral-500">{msg}</span></div>}
    </form>
  );
}

function ZoneRow({ zone, readOnly }: { zone?: Zone; readOnly: boolean }) {
  const [name, setName] = useState(zone?.name ?? "");
  const [e, setE] = useState(zone?.fee_egp?.toString() ?? "");
  const [i, setI] = useState(zone?.fee_idr?.toString() ?? "");
  const [active, setActive] = useState(zone?.is_active ?? true);
  const [msg, setMsg] = useState("");
  return (
    <div className="rounded-xl border border-neutral-200 p-3" data-testid="zone-row">
      <input className="field !text-sm" disabled={readOnly} placeholder="Nama area baru" aria-label="Nama area" value={name} onChange={(x) => setName(x.target.value)} />
      <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
        <label>EGP<input className="field !text-sm" disabled={readOnly} type="number" min="0" step="0.01" value={e} onChange={(x) => setE(x.target.value)} /></label>
        <label>IDR<input className="field !text-sm" disabled={readOnly} type="number" min="0" value={i} onChange={(x) => setI(x.target.value)} /></label>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <label className="flex min-h-10 items-center gap-2 text-xs"><input type="checkbox" disabled={readOnly} checked={active} onChange={(x) => setActive(x.target.checked)} /> Aktif</label>
        {!readOnly && <button type="button" className="btn-line !text-xs" onClick={async () => {
          setMsg("Menyimpan…");
          const r = await saveZone({ id: zone?.id, name, is_active: active, fee_egp: e === "" ? null : Number(e), fee_idr: i === "" ? null : Number(i) });
          setMsg(r.error ?? "Tersimpan.");
        }}>{zone ? "Simpan" : "Tambah area"}</button>}
        {!readOnly && zone && <button type="button" className="btn !text-xs text-red-700" onClick={async () => {
          if (!confirm(`Hapus area ${zone.name}?`)) return;
          const r = await deleteZone(zone.id);
          if (r.error) setMsg(r.error);
        }}>Hapus</button>}
        <span className="text-xs text-neutral-500">{msg}</span>
      </div>
    </div>
  );
}

function DeliveryStaffRow({ zone, assignment, readOnly }: { zone: Zone; assignment?: DeliveryStaffAssignment; readOnly: boolean }) {
  const [name, setName] = useState(assignment?.staff_name ?? "");
  const [phone, setPhone] = useState(assignment?.staff_phone ?? "");
  const [active, setActive] = useState(assignment?.is_active ?? true);
  const [msg, setMsg] = useState("");
  return (
    <div className="rounded-xl border border-neutral-200 p-3" data-testid="delivery-staff-row">
      <p className="mb-2 text-sm font-medium">{zone.name}{zone.is_active ? "" : " (nonaktif)"}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-xs">Nama petugas
          <input className="field !text-sm" disabled={readOnly} aria-label={`Nama petugas ${zone.name}`} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="text-xs">Nomor telepon/HP
          <input className="field !text-sm" disabled={readOnly} type="tel" aria-label={`Nomor petugas ${zone.name}`} value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <label className="flex min-h-10 items-center gap-2 text-xs">
          <input type="checkbox" disabled={readOnly} checked={active} onChange={(e) => setActive(e.target.checked)} /> Aktif untuk pesanan baru
        </label>
        {!readOnly && <button type="button" className="btn-dark !text-xs" onClick={async () => {
          setMsg("Menyimpan…");
          const result = await saveDeliveryAssignment({
            delivery_zone_id: zone.id,
            staff_name: name,
            staff_phone: phone,
            is_active: active,
          });
          setMsg(result.error ?? "Tersimpan untuk pesanan baru.");
        }}>Simpan petugas</button>}
        <span className="text-xs text-neutral-500">{msg}</span>
      </div>
    </div>
  );
}

function Prices({ items, readOnly }: { items: MenuItem[]; readOnly: boolean }) {
  const [edits, setEdits] = useState<Record<string, { e: string; i: string }>>({});
  const [msg, setMsg] = useState("");
  const [search, setSearch] = useState("");
  const count = Object.keys(edits).length;
  return (
    <section className="card">
      <h2 className="font-semibold">Harga menu</h2>
      <input className="field mt-3 !text-sm" placeholder="Cari menu…" value={search} onChange={(x) => setSearch(x.target.value)} />
      <div className="mt-3 max-h-[28rem] divide-y divide-neutral-100 overflow-y-auto">
        {items.filter((m) => m.name.toLowerCase().includes(search.toLowerCase())).flatMap((m) => m.menu_variants.map((v) => {
          const cur = edits[v.id] ?? { e: String(v.price_egp), i: String(v.price_idr) };
          return (
            <div key={v.id} className="grid grid-cols-[1fr_5rem_6.5rem] items-center gap-2 py-2">
              <span className="text-xs">{m.name}{v.name && ` (${v.name})`}</span>
              <input className="field !px-2 !text-sm" disabled={readOnly} type="number" min="0" step="0.01" aria-label={`EGP ${m.name} ${v.name}`} value={cur.e} onChange={(x) => setEdits({ ...edits, [v.id]: { ...cur, e: x.target.value } })} />
              <input className="field !px-2 !text-sm" disabled={readOnly} type="number" min="0" aria-label={`IDR ${m.name} ${v.name}`} value={cur.i} onChange={(x) => setEdits({ ...edits, [v.id]: { ...cur, i: x.target.value } })} />
            </div>
          );
        }))}
      </div>
      {!readOnly && <div className="mt-3 flex items-center gap-3">
        <button className="btn-dark" disabled={!count} onClick={async () => {
          if (Object.values(edits).some((x) => x.e === "" || x.i === "")) return setMsg("Harga tidak boleh kosong.");
          setMsg("Menyimpan…");
          const r = await savePrices(Object.entries(edits).map(([id, x]) => ({ id, price_egp: Number(x.e), price_idr: Number(x.i) })));
          if (r.error) return setMsg(r.error);
          setMsg("Tersimpan."); setEdits({});
        }}>Simpan {count ? `${count} perubahan` : "perubahan"}</button>
        <span className="text-sm text-neutral-500">{msg}</span>
      </div>}
    </section>
  );
}
