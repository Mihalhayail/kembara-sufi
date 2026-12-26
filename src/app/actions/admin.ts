"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin, requireStaff } from "@/lib/auth";
import { clearDashboardUnlock, isDashboardUnlockedForUser, unlockDashboardForUser } from "@/lib/dashboard-unlock";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { OrderStatus } from "@/lib/types";

type Result = { error?: string };
const fail = (e: { message: string } | null, msg: string): Result => {
  if (!e) return {};
  console.error(msg, e);
  return { error: msg };
};
const id = z.uuid();
const egp = z.number().min(0).max(1_000_000);
const idr = z.number().int().min(0).max(1_000_000_000);

export async function signIn(_: Result, form: FormData): Promise<Result> {
  const db = await createClient();
  const { error } = await db.auth.signInWithPassword({
    email: String(form.get("email") ?? ""), password: String(form.get("password") ?? ""),
  });
  if (error) return { error: "Email atau password salah." };
  redirect("/admin");
}

export async function signOut() {
  const db = await createClient();
  await clearDashboardUnlock();
  await db.auth.signOut();
  redirect("/admin/login");
}

export async function verifyDashboardAdminPassword(email: string, password: string): Promise<{ error: string } | { expiresAt: number }> {
  const { user: currentUser } = await requireAdmin();
  const credentials = z.object({
    email: z.string().trim().email().max(254),
    password: z.string().min(1).max(256),
  }).safeParse({ email, password });
  if (!credentials.success) return { error: "Masukkan email dan password akun admin yang valid." };

  const auth = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } },
  );
  const { data, error } = await auth.auth.signInWithPassword(credentials.data);
  if (error || !data.user || data.user.id !== currentUser.id) {
    return { error: "Email atau password akun admin tidak valid." };
  }

  const { data: admin, error: roleError } = await createAdminClient()
    .from("staff")
    .select("user_id")
    .eq("user_id", data.user.id)
    .eq("role", "admin")
    .maybeSingle();
  if (roleError) {
    console.error("Gagal memverifikasi peran akun untuk membuka dashboard.", roleError);
    return { error: "Verifikasi tidak dapat dilakukan. Coba lagi." };
  }
  if (!admin) return { error: "Email atau password akun admin tidak valid." };

  const expiresAt = await unlockDashboardForUser(currentUser.id);
  return { expiresAt };
}

const dashboardStatsInput = z.object({
  period: z.enum(["today", "yesterday", "date", "week", "month", "all"]),
  date: z.iso.date().nullable(),
}).refine((value) => value.period !== "date" || value.date !== null);

export async function getDashboardSalesStats(period: string, date: string | null) {
  const { user } = await requireAdmin();
  if (!(await isDashboardUnlockedForUser(user.id))) return { locked: true as const };
  const input = dashboardStatsInput.safeParse({ period, date });
  if (!input.success) return { error: "Filter dashboard tidak valid." };

  const { data, error } = await createAdminClient().rpc("dashboard_sales_stats", {
    p_period: input.data.period,
    p_date: input.data.date,
  });
  if (error) {
    console.error("Gagal memuat statistik dashboard.", error);
    return { error: "Gagal memuat data dashboard." };
  }
  return { data };
}

// ---------- Pesanan (admin & kasir) ----------
export async function setOrderStatus(orderId: string, status: string): Promise<Result> {
  const { db, role } = await requireStaff(["admin", "cashier", "driver"]);
  const s = z.enum(["accepted", "ready", "completed", "cancelled"]).safeParse(status);
  if (!s.success || !id.safeParse(orderId).success) return { error: "Status tidak valid." };
  const { data: order, error: readError } = await db.from("orders")
    .select("status, type").eq("id", orderId).maybeSingle();
  if (readError) return fail(readError, "Gagal memeriksa status pesanan.");
  if (!order) return { error: "Pesanan tidak ditemukan." };
  if (role === "driver" && order.type !== "delivery") {
    return { error: "Driver hanya dapat mengubah status pesanan delivery." };
  }
  if (role === "driver") {
    if (s.data === "cancelled") return { error: "Driver tidak dapat membatalkan pesanan." };
  }
  const allowedNext: Partial<Record<OrderStatus, OrderStatus[]>> = {
    pending: ["accepted", "cancelled"],
    accepted: ["ready", "cancelled"],
    ready: ["completed", "cancelled"],
  };
  if (!allowedNext[order.status as OrderStatus]?.includes(s.data)) {
    return { error: "Transisi status tidak valid. Muat ulang halaman dan coba lagi." };
  }
  let update = db.from("orders").update({ status: s.data })
    .eq("id", orderId).eq("status", order.status);
  if (role === "driver") update = update.eq("type", "delivery");
  const { data, error } = await update.select("id").maybeSingle();
  if (error) return fail(error, "Gagal mengubah status pesanan.");
  if (!data) return { error: "Status pesanan sudah berubah atau kamu tidak memiliki akses. Muat ulang halaman." };
  revalidatePath("/admin/orders");
  revalidatePath("/");
  return {};
}

export async function deleteOrder(orderId: string): Promise<Result> {
  const { db } = await requireStaff();
  const parsedId = id.safeParse(orderId);
  if (!parsedId.success) return { error: "ID pesanan tidak valid." };
  const { data, error } = await db.from("orders").delete()
    .eq("id", parsedId.data).in("status", ["completed", "cancelled"]).select("id").maybeSingle();
  if (error) return fail(error, "Gagal menghapus riwayat pesanan.");
  if (!data) return { error: "Pesanan tidak ditemukan atau statusnya belum selesai/dibatalkan." };
  revalidatePath("/admin/orders");
  revalidatePath("/admin");
  return {};
}

export async function setDeliveryFee(orderId: string, feeEgp: number, feeIdr: number): Promise<Result> {
  const { db } = await requireStaff();
  if (!id.safeParse(orderId).success || !egp.safeParse(feeEgp).success || !idr.safeParse(feeIdr).success) return { error: "Ongkir tidak valid." };
  const { error } = await db.rpc("set_delivery_fee", { p_order: orderId, p_egp: feeEgp, p_idr: feeIdr });
  return fail(error, "Gagal menyimpan ongkir.");
}

export async function logPrint(orderId: string, paper: string) {
  const { db } = await requireStaff();
  const { error } = await db.from("print_logs").insert({ order_id: orderId, paper });
  return fail(error, "Gagal mencatat log cetak.");
}

// ---------- Menu (admin & kasir) ----------
const itemSchema = z.object({
  id: id.optional(),
  category_id: id,
  name: z.string().trim().min(1).max(150),
  description: z.string().trim().max(500).nullable(),
  image_url: z.url().nullable(),
  is_available: z.boolean(),
  variants: z.array(z.object({
    id: id.optional(),
    name: z.string().trim().max(80),
    price_egp: egp, price_idr: idr,
    is_available: z.boolean(),
  })).min(1).refine((v) => new Set(v.map((x) => x.name.toLowerCase())).size === v.length),
});

export async function saveMenuItem(input: unknown): Promise<Result> {
  const { db } = await requireStaff();
  const p = itemSchema.safeParse(input);
  if (!p.success) return { error: "Periksa isian: nama wajib, harga harus angka, dan nama variasi tidak boleh sama." };
  const { id: itemId, variants, ...fields } = p.data;

  let target = itemId;
  if (target) {
    const { error } = await db.from("menu_items").update(fields).eq("id", target);
    if (error) return fail(error, "Gagal menyimpan menu.");
    const keep = variants.flatMap((v) => (v.id ? [v.id] : []));
    let del = db.from("menu_variants").delete().eq("menu_item_id", target);
    if (keep.length) del = del.not("id", "in", `(${keep.join(",")})`);
    const r = await del;
    if (r.error) return fail(r.error, "Gagal menghapus variasi.");
  } else {
    const { data, error } = await db.from("menu_items").insert({ ...fields, sort_order: 10000 }).select("id").single();
    if (error) return fail(error, "Gagal menambah menu.");
    target = data.id as string;
  }
  for (const [i, v] of variants.entries()) {
    const row = { ...v, menu_item_id: target, sort_order: i + 1 };
    const { error } = v.id
      ? await db.from("menu_variants").update(row).eq("id", v.id).eq("menu_item_id", target)
      : await db.from("menu_variants").insert(row);
    if (error) return fail(error, "Gagal menyimpan variasi.");
  }
  revalidatePath("/admin/menu");
  return {};
}

export async function deleteMenuItem(itemId: string): Promise<Result> {
  const { db } = await requireStaff();
  // RLS select menyembunyikan baris is_deleted, jadi hapus permanen.
  // Riwayat pesanan aman: order_items menyimpan salinan nama & harga.
  const { error } = await db.from("menu_items").delete().eq("id", id.parse(itemId));
  revalidatePath("/admin/menu");
  return fail(error, "Gagal menghapus menu.");
}

// ---------- Meja (admin & kasir) ----------
export async function addTable(label: string, code: string): Promise<Result> {
  const { db } = await requireStaff();
  const p = z.object({
    label: z.string().trim().min(1).max(60), code: z.string().trim().regex(/^[A-Za-z0-9_-]{3,64}$/),
  }).safeParse({ label, code });
  if (!p.success) return { error: "Kode hanya boleh huruf, angka, _ atau - (minimal 3 karakter)." };
  const { error } = await db.from("restaurant_tables").insert(p.data);
  revalidatePath("/admin/tables");
  if (error?.code === "23505") return { error: "Kode meja itu sudah dipakai." };
  return fail(error, "Gagal menambah meja.");
}

export async function setTableActive(tableId: string, active: boolean): Promise<Result> {
  const { db } = await requireStaff();
  const { error } = await db.from("restaurant_tables").update({ is_active: active }).eq("id", id.parse(tableId));
  revalidatePath("/admin/tables");
  return fail(error, "Gagal mengubah meja.");
}

export async function deleteTable(tableId: string): Promise<Result> {
  const { db } = await requireStaff();
  const { error } = await db.from("restaurant_tables").delete().eq("id", id.parse(tableId));
  revalidatePath("/admin/tables");
  return fail(error, "Gagal menghapus meja.");
}

// ---------- Pengaturan (admin & kasir) ----------
export async function saveSettings(input: unknown): Promise<Result> {
  const { db } = await requireStaff();
  const p = z.object({
    restaurant_name: z.string().trim().min(1).max(100),
    payment_info: z.string().trim().max(2000),
    egp_to_idr: z.number().positive().max(1_000_000),
    store_opens_at: z.iso.time({ precision: -1 }),
    store_closes_at: z.iso.time({ precision: -1 }),
    temporarily_closed: z.boolean(),
    saturday_open: z.boolean(),
  }).refine((value) => value.store_opens_at !== value.store_closes_at, {
    message: "Jam buka dan tutup tidak boleh sama.",
  }).safeParse(input);
  if (!p.success) return { error: "Lengkapi nama restoran, kurs dan jam operasional yang valid." };
  const { error } = await db.from("settings").update(p.data).eq("id", 1);
  revalidatePath("/admin/settings");
  return fail(error, "Gagal menyimpan pengaturan.");
}

export async function saveZone(input: unknown): Promise<Result> {
  const { db } = await requireStaff();
  const p = z.object({
    id: id.optional(), name: z.string().trim().min(1).max(100),
    fee_egp: egp.nullable(), fee_idr: idr.nullable(), is_active: z.boolean(),
  }).refine((z) => (z.fee_egp === null) === (z.fee_idr === null)).safeParse(input);
  if (!p.success) return { error: "Isi kedua harga ongkir (EGP dan IDR), atau kosongkan keduanya untuk tarif aktual." };
  const { id: zoneId, ...fields } = p.data;
  const { error } = zoneId
    ? await db.from("delivery_zones").update(fields).eq("id", zoneId)
    : await db.from("delivery_zones").insert({ ...fields, sort_order: 100 });
  revalidatePath("/admin/settings");
  return fail(error, "Gagal menyimpan area pengiriman.");
}

// ---------- Petugas delivery (admin & kasir) ----------
export async function saveDeliveryAssignment(input: unknown): Promise<Result> {
  const { db } = await requireStaff();
  const p = z.object({
    delivery_zone_id: id,
    staff_name: z.string().trim().max(100),
    staff_phone: z.string().trim().max(30),
    is_active: z.boolean(),
  }).safeParse(input);
  if (!p.success) return { error: "Nama petugas atau nomor HP tidak valid." };
  if (p.data.staff_phone && (!/^\+?[0-9 ()-]{7,30}$/.test(p.data.staff_phone) || !/[0-9]/.test(p.data.staff_phone))) {
    return { error: "Nomor HP harus berisi 7–30 karakter dan setidaknya satu angka." };
  }
  const { error } = await db.from("delivery_staff_assignments").upsert({
    ...p.data,
    staff_name: p.data.staff_name || null,
    staff_phone: p.data.staff_phone || null,
  }, { onConflict: "delivery_zone_id" });
  revalidatePath("/admin/settings");
  return fail(error, "Gagal menyimpan petugas delivery.");
}

export async function deleteZone(zoneId: string): Promise<Result> {
  const { db } = await requireStaff();
  const { error } = await db.from("delivery_zones").delete().eq("id", id.parse(zoneId));
  revalidatePath("/admin/settings");
  return fail(error, "Gagal menghapus area pengiriman.");
}

export async function savePrices(rows: unknown): Promise<Result> {
  const { db } = await requireStaff();
  const p = z.array(z.object({ id, price_egp: egp, price_idr: idr })).max(1000).safeParse(rows);
  if (!p.success) return { error: "Semua harga harus berupa angka (IDR tanpa desimal)." };
  for (const r of p.data) {
    const { error } = await db.from("menu_variants").update({ price_egp: r.price_egp, price_idr: r.price_idr }).eq("id", r.id);
    if (error) return fail(error, "Sebagian harga gagal disimpan. Muat ulang dan periksa.");
  }
  revalidatePath("/admin/settings");
  return {};
}
