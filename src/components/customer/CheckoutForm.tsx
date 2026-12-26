"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Bike, ShoppingBag, Utensils } from "lucide-react";
import { placeOrder } from "@/app/actions/order";
import { useCart } from "@/lib/cart";
import { egp, idr } from "@/lib/format";
import type { OrderType, Settings, Zone } from "@/lib/types";

// randomUUID hanya ada di HTTPS/localhost; fallback untuk tes dari HP via IP lokal.
function uuid() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16));
}

export default function CheckoutForm({ zones, settings }: { zones: Zone[]; settings: Settings }) {
  const router = useRouter();
  const c = useCart();
  const [chosen, setType] = useState<OrderType | null>(null);
  const [zoneId, setZoneId] = useState("");
  const [name, setName] = useState("");
  const [arrivalTime, setArrivalTime] = useState("");
  const [bookingErrors, setBookingErrors] = useState<{ name?: string; arrivalTime?: string }>({});
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [deliveryErrors, setDeliveryErrors] = useState<{ name?: string; phone?: string; address?: string }>({});
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "transfer" | "">("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const ref = useRef<string>("");

  if (!c.ready) return null;
  if (done) return <p className="py-24 text-center text-neutral-500">Membuka pesananmu…</p>;
  if (!c.lines.length) return (
    <div className="py-24 text-center">
      <h1 className="font-display text-2xl">Keranjang masih kosong</h1>
      <Link href="/menu" className="btn-gold mt-6">Lihat menu</Link>
    </div>
  );

  const type = chosen;
  const bookingMode = type === "dine_in" && c.table?.code.toUpperCase() === "TABLE_000";
  const nameError = bookingMode ? bookingErrors.name : type === "delivery" || type === "takeaway" ? deliveryErrors.name : undefined;
  const zone = type === "delivery" ? zones.find((z) => z.id === zoneId) : undefined;
  const totalEgp = c.totalEgp + Number(zone?.fee_egp ?? 0);
  const totalIdr = c.totalIdr + Number(zone?.fee_idr ?? 0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!type) {
      setError("Pilih jenis pesanan sebelum melanjutkan.");
      return;
    }
    if (bookingMode) {
      const nextErrors = {
        name: name.trim() ? undefined : "Nama pelanggan wajib diisi.",
        arrivalTime: arrivalTime ? undefined : "Jam kedatangan wajib diisi.",
      };
      setBookingErrors(nextErrors);
      if (nextErrors.name || nextErrors.arrivalTime) return;
    }
    if (type === "takeaway") {
      const trimmedPhone = phone.trim();
      const nextErrors = {
        name: name.trim() ? undefined : "Nama pelanggan wajib diisi untuk takeaway.",
        phone: /^\+?[\d\s()-]{7,}$/.test(trimmedPhone) && /\d/.test(trimmedPhone)
          ? undefined
          : "Nomor telepon wajib diisi dengan format yang valid.",
      };
      setDeliveryErrors(nextErrors);
      if (nextErrors.name || nextErrors.phone) return;
    }
    if (type === "delivery") {
      const trimmedPhone = phone.trim();
      const nextErrors = {
        name: name.trim() ? undefined : "Nama pelanggan wajib diisi untuk delivery.",
        phone: /^\+?[\d\s()-]{7,}$/.test(trimmedPhone) && /\d/.test(trimmedPhone)
          ? undefined
          : "Nomor telepon wajib diisi dengan format yang valid.",
        address: address.trim() ? undefined : "Alamat pengiriman wajib diisi.",
      };
      setDeliveryErrors(nextErrors);
      if (nextErrors.name || nextErrors.phone || nextErrors.address || !paymentMethod) {
        if (!paymentMethod) setError("Pilih metode pembayaran Cash atau Transfer untuk delivery.");
        return;
      }
    }
    setSending(true);
    ref.current ||= uuid();
    try {
      const res = await placeOrder({
        client_ref: ref.current, type,
        table_code: type === "dine_in" ? c.table?.code : undefined,
        zone_id: zone?.id,
        customer_name: bookingMode || type === "delivery" || type === "takeaway" ? name.trim() : type === "dine_in" ? name || undefined : name,
        arrival_time: bookingMode ? arrivalTime : undefined,
        customer_phone: phone.trim() || undefined,
        delivery_address: type === "delivery" ? address.trim() : undefined,
        payment_method: type === "delivery" ? paymentMethod : undefined,
        note: note || undefined,
        expected_total_egp: totalEgp, expected_total_idr: totalIdr,
        items: c.lines.map((l) => ({ variant_id: l.variantId, quantity: l.quantity, note: l.note || undefined })),
      });
      if ("error" in res) { setError(res.error); setSending(false); return; }
      setDone(true);
      c.clear();
      router.replace(`/order/${res.token}`);
    } catch {
      setError("Koneksi bermasalah. Tekan Confirm Order lagi; pesanan tidak akan tercatat dua kali.");
      setSending(false);
    }
  }

  const options = [
    { id: "dine_in" as const, label: "Dine-in", hint: c.table ? c.table.label : "Scan QR di meja", Icon: Utensils, disabled: !c.table },
    { id: "takeaway" as const, label: "Takeaway", hint: "Dibawa pulang", Icon: ShoppingBag, disabled: false },
    { id: "delivery" as const, label: "Delivery", hint: "Diantar", Icon: Bike, disabled: !zones.length },
  ];

  return (
    <form onSubmit={submit} className="mx-auto max-w-xl space-y-6 pt-6">
      <h1 className="font-display text-3xl">Checkout</h1>
      <div className="grid grid-cols-3 gap-2">
        {options.map(({ id, label, hint, Icon, disabled }) => (
          <button key={id} type="button" disabled={disabled} onClick={() => setType(id)} aria-pressed={chosen === id}
            className={`flex flex-col items-center gap-1 rounded-2xl border p-3 text-center disabled:opacity-40 ${chosen === id ? "border-gold bg-gold-soft" : "border-neutral-200"}`}>
            <Icon size={22} className="text-gold-dark" />
            <span className="text-sm font-semibold">{label}</span>
            <span className="text-[11px] text-neutral-500">{hint}</span>
          </button>
        ))}
      </div>

      {!type && <p role="status" className="rounded-xl bg-neutral-50 p-3 text-sm text-neutral-600">Pilih opsi pesanan di atas untuk melanjutkan checkout.</p>}

      {type && <div className="space-y-3">
        <label className="block text-sm font-medium">Nama {bookingMode ? "pelanggan" : type === "dine_in" ? "(opsional)" : "pelanggan"}
          <input className="field mt-1" name="name" required={bookingMode || type === "takeaway" || type === "delivery"} maxLength={100}
            aria-invalid={Boolean(nameError)} aria-describedby={nameError ? "checkout-name-error" : undefined}
            onInvalid={() => {
              if (bookingMode) setBookingErrors((errors) => ({ ...errors, name: "Nama pelanggan wajib diisi." }));
              if (type === "takeaway") setDeliveryErrors((errors) => ({ ...errors, name: "Nama pelanggan wajib diisi untuk takeaway." }));
              if (type === "delivery") setDeliveryErrors((errors) => ({ ...errors, name: "Nama pelanggan wajib diisi untuk delivery." }));
            }}
            value={name} onChange={(e) => {
              setName(e.target.value);
              if (bookingErrors.name) setBookingErrors((errors) => ({ ...errors, name: undefined }));
              if (deliveryErrors.name) setDeliveryErrors((errors) => ({ ...errors, name: undefined }));
            }} />
        </label>
        {nameError && <p id="checkout-name-error" role="alert" className="text-sm text-red-700">{nameError}</p>}
        {bookingMode && (
          <>
            <label className="block text-sm font-medium">Jam kedatangan
              <input className="field mt-1" name="arrival_time" type="time" required step={60}
                aria-invalid={Boolean(bookingErrors.arrivalTime)}
                aria-describedby={bookingErrors.arrivalTime ? "booking-arrival-time-error" : undefined}
                onInvalid={() => setBookingErrors((errors) => ({ ...errors, arrivalTime: "Jam kedatangan wajib diisi." }))}
                value={arrivalTime} onChange={(e) => {
                  setArrivalTime(e.target.value);
                  if (bookingErrors.arrivalTime) setBookingErrors((errors) => ({ ...errors, arrivalTime: undefined }));
                }} />
            </label>
            {bookingErrors.arrivalTime && <p id="booking-arrival-time-error" role="alert" className="text-sm text-red-700">{bookingErrors.arrivalTime}</p>}
          </>
        )}
        {type !== "dine_in" && (
          <label className="block text-sm font-medium">Nomor telepon {type === "takeaway" || type === "delivery" ? "*" : ""}
            <input className="field mt-1" name="phone" type="tel" required={type === "takeaway" || type === "delivery"} maxLength={30}
              aria-invalid={Boolean(deliveryErrors.phone)}
              aria-describedby={deliveryErrors.phone ? "delivery-phone-error" : undefined}
              onInvalid={() => {
                if (type === "takeaway") setDeliveryErrors((errors) => ({ ...errors, phone: "Nomor telepon wajib diisi untuk takeaway." }));
                if (type === "delivery") setDeliveryErrors((errors) => ({ ...errors, phone: "Nomor telepon wajib diisi." }));
              }}
              value={phone} onChange={(e) => {
                setPhone(e.target.value);
                if (deliveryErrors.phone) setDeliveryErrors((errors) => ({ ...errors, phone: undefined }));
              }} />
          </label>
        )}
        {(type === "delivery" || type === "takeaway") && deliveryErrors.phone && <p id="delivery-phone-error" role="alert" className="text-sm text-red-700">{deliveryErrors.phone}</p>}
        {type === "delivery" && (
          <>
            <fieldset>
              <legend className="text-sm font-medium">Metode pembayaran <span className="text-red-700">*</span></legend>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {([
                  ["cash", "Cash"],
                  ["transfer", "Transfer"],
                ] as const).map(([value, label]) => (
                  <label key={value} className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm ${paymentMethod === value ? "border-gold bg-gold-soft" : "border-neutral-200"}`}>
                    <input type="radio" name="payment_method" checked={paymentMethod === value}
                      onChange={() => { setPaymentMethod(value); setError(""); }} />
                    {label}
                  </label>
                ))}
              </div>
              {!paymentMethod && error.includes("metode pembayaran") && (
                <p role="alert" className="mt-2 text-sm text-red-700">Pilih Cash atau Transfer sebelum melanjutkan.</p>
              )}
            </fieldset>
            <label className="block text-sm font-medium">Area pengiriman
              <select className="field mt-1" name="zone" required value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
                <option value="">Pilih area</option>
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>{z.name} ({z.fee_egp === null ? "tarif aktual" : `${egp(z.fee_egp)} / ${idr(z.fee_idr!)}`})</option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium">Alamat pengiriman
              <textarea className="field mt-1" name="address" required rows={3} maxLength={500}
                aria-invalid={Boolean(deliveryErrors.address)}
                aria-describedby={deliveryErrors.address ? "delivery-address-error" : undefined}
                onInvalid={() => setDeliveryErrors((errors) => ({ ...errors, address: "Alamat pengiriman wajib diisi." }))}
                value={address} onChange={(e) => {
                  setAddress(e.target.value);
                  if (deliveryErrors.address) setDeliveryErrors((errors) => ({ ...errors, address: undefined }));
                }} />
            </label>
            {deliveryErrors.address && <p id="delivery-address-error" role="alert" className="text-sm text-red-700">{deliveryErrors.address}</p>}
          </>
        )}
        <label className="block text-sm font-medium">Catatan pesanan (opsional)
          <textarea className="field mt-1" name="note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>}

      <section className="card">
        <h2 className="font-semibold">Ringkasan pesanan</h2>
        <ul className="mt-3 space-y-3 text-sm">
          {c.lines.map((l) => (
            <li key={l.key} className="flex justify-between gap-3">
              <span>{l.quantity}× {l.itemName}{l.variantName && ` (${l.variantName})`}
                {l.note && <span className="block text-xs text-neutral-500">{l.note}</span>}</span>
              <span className="shrink-0 text-right">{egp(l.priceEgp * l.quantity)}<span className="block text-xs text-neutral-500">{idr(l.priceIdr * l.quantity)}</span></span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-2 border-t border-neutral-100 pt-3 text-sm">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{egp(c.totalEgp)} · {idr(c.totalIdr)}</dd></div>
          {zone && (
            <div className="flex justify-between"><dt>Ongkir</dt><dd>{zone.fee_egp === null ? "Tarif aktual Uber" : `${egp(zone.fee_egp)} · ${idr(zone.fee_idr!)}`}</dd></div>
          )}
          <div className="flex items-end justify-between pt-1">
            <dt className="font-semibold">Total pembayaran</dt>
            <dd className="text-right"><b data-testid="total-egp" className="text-lg">{egp(totalEgp)}</b><span data-testid="total-idr" className="block text-neutral-500">{idr(totalIdr)}</span></dd>
          </div>
        </dl>
        {zone && zone.fee_egp === null && <p className="mt-3 text-xs text-gold-dark">Total belum termasuk ongkir. Kasir akan menambahkan tarif aktual Uber.</p>}
        {settings.payment_info && <p className="mt-3 whitespace-pre-line rounded-xl bg-neutral-50 p-3 text-xs text-neutral-600">{settings.payment_info}</p>}
      </section>

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <button className="btn-gold w-full" disabled={!type || sending}>
        {sending ? "Mengirim…" : type ? "Confirm Order" : "Pilih jenis pesanan"}
      </button>
    </form>
  );
}
