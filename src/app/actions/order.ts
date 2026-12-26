"use server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSaturdayInCairo, isStoreOpen } from "@/lib/store-hours";

export async function validateTable(code: string) {
  if (!/^[A-Za-z0-9_-]{3,64}$/.test(code)) return null;
  const { data, error } = await createAdminClient()
    .from("restaurant_tables").select("code, label").eq("code", code).eq("is_active", true).maybeSingle();
  if (error) throw new Error("Gagal memeriksa meja");
  return data as { code: string; label: string } | null;
}

const text = (max: number) => z.string().trim().max(max).optional();
const schema = z.object({
  client_ref: z.uuid(),
  type: z.enum(["dine_in", "takeaway", "delivery"]),
  table_code: text(64),
  zone_id: z.uuid().optional(),
  customer_name: text(100),
  customer_phone: text(30),
  arrival_time: text(5),
  delivery_address: text(500),
  payment_method: z.enum(["cash", "transfer"]).optional(),
  note: text(500),
  expected_total_egp: z.number().nonnegative(),
  expected_total_idr: z.number().int().nonnegative(),
  items: z.array(z.object({
    variant_id: z.uuid(),
    quantity: z.number().int().min(1).max(99),
    note: text(300),
  })).min(1).max(100),
});

const messages: Record<string, string> = {
  INVALID_TABLE: "Meja tidak dikenali atau sudah nonaktif. Scan ulang QR di mejamu.",
  NAME_REQUIRED: "Nama wajib diisi.",
  TAKEAWAY_FIELDS_REQUIRED: "Nama dan nomor telepon wajib diisi untuk takeaway.",
  ARRIVAL_TIME_REQUIRED: "Jam kedatangan wajib diisi untuk booking.",
  DELIVERY_FIELDS_REQUIRED: "Nama, nomor telepon, dan alamat wajib diisi.",
  PAYMENT_METHOD_REQUIRED: "Pilih metode pembayaran Cash atau Transfer untuk delivery.",
  INVALID_ZONE: "Pilih area pengiriman.",
  ITEM_UNAVAILABLE: "Ada menu di keranjang yang sudah habis atau dihapus. Periksa keranjangmu.",
  PRICE_CHANGED: "Harga atau ongkir baru saja berubah. Kosongkan keranjang dan pilih ulang menumu.",
  EMPTY_CART: "Keranjang masih kosong.",
};

export async function placeOrder(input: unknown): Promise<{ token: string } | { error: string }> {
  const db = createAdminClient();
  const { data: hours, error: hoursError } = await db.from("settings")
    .select("store_opens_at, store_closes_at, temporarily_closed, saturday_open").eq("id", 1).single();
  if (hoursError) {
    console.error("Gagal memeriksa jam operasional sebelum pemesanan.", hoursError);
    return { error: "Jam operasional tidak dapat diperiksa. Coba lagi sebentar." };
  }
  const now = new Date();
  if (!isStoreOpen(now, hours.store_opens_at, hours.store_closes_at, hours.temporarily_closed, hours.saturday_open)) {
    return {
      error: hours.temporarily_closed
        ? "Pemesanan online ditutup sementara karena libur. Silakan coba kembali nanti."
        : isSaturdayInCairo(now) && !hours.saturday_open
          ? "Pemesanan tutup pada hari Sabtu. Silakan kembali pada hari operasional berikutnya."
          : `Pemesanan online tutup. Silakan kembali pukul ${hours.store_opens_at.slice(0, 5)}–${hours.store_closes_at.slice(0, 5)} waktu Kairo.`,
    };
  }
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { error: "Data pesanan tidak valid. Periksa kembali isianmu." };
  const isBooking = parsed.data.type === "dine_in" && parsed.data.table_code?.toUpperCase() === "TABLE_000";
  if (isBooking && !parsed.data.customer_name) {
    return { error: "Nama pelanggan wajib diisi untuk booking." };
  }
  if (isBooking && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(parsed.data.arrival_time ?? "")) {
    return { error: "Jam kedatangan wajib diisi dengan format waktu yang valid." };
  }
  if (parsed.data.type === "takeaway") {
    if (!parsed.data.customer_name) return { error: "Nama pelanggan wajib diisi untuk takeaway." };
    if (!parsed.data.customer_phone) return { error: "Nomor telepon wajib diisi untuk takeaway." };
    if (!/^\+?[\d\s()-]{7,}$/.test(parsed.data.customer_phone) || !/\d/.test(parsed.data.customer_phone)) {
      return { error: "Nomor telepon takeaway tidak valid." };
    }
  }
  if (parsed.data.type === "delivery") {
    if (!parsed.data.payment_method) return { error: "Pilih metode pembayaran Cash atau Transfer untuk delivery." };
    if (!parsed.data.customer_name) return { error: "Nama pelanggan wajib diisi untuk delivery." };
    if (!parsed.data.customer_phone) return { error: "Nomor telepon wajib diisi untuk delivery." };
    if (!/^\+?[\d\s()-]{7,}$/.test(parsed.data.customer_phone) || !/\d/.test(parsed.data.customer_phone)) {
      return { error: "Nomor telepon tidak valid." };
    }
    if (!parsed.data.delivery_address) return { error: "Alamat pengiriman wajib diisi." };
  }
  const { data, error } = await db.rpc("create_order", { p: parsed.data });
  if (error) {
    const known = messages[error.message];
    if (!known) console.error("create_order:", error);
    return { error: known ?? "Pesanan gagal dikirim. Coba lagi sebentar." };
  }
  return { token: (data as { token: string }).token };
}
