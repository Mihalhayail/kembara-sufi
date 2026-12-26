import "server-only";
import { createClient } from "./supabase/server";
import type { Category, MenuItem, Settings, Zone } from "./types";

export async function getSettings(): Promise<Settings> {
  const db = await createClient();
  const { data, error } = await db.from("settings")
    .select("restaurant_name, payment_info, egp_to_idr, store_opens_at, store_closes_at, temporarily_closed, saturday_open").single();
  if (error) throw new Error(`Gagal memuat pengaturan: ${error.message}`);
  return data as Settings;
}

export async function getMenu() {
  const db = await createClient();
  const [c, m] = await Promise.all([
    db.from("categories").select("*").order("sort_order"),
    db.from("menu_items").select("*, menu_variants(*)").eq("is_deleted", false)
      .order("sort_order").order("sort_order", { referencedTable: "menu_variants" }),
  ]);
  if (c.error || m.error) throw new Error(`Gagal memuat menu: ${(c.error ?? m.error)!.message}`);
  return { categories: c.data as Category[], items: m.data as MenuItem[] };
}

export async function getZones() {
  const db = await createClient();
  const { data, error } = await db.from("delivery_zones").select("*").eq("is_active", true).order("sort_order");
  if (error) throw new Error(`Gagal memuat zona: ${error.message}`);
  return data as Zone[];
}
