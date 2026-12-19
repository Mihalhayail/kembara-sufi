import SettingsManager from "@/components/admin/SettingsManager";
import { requireAdmin } from "@/lib/auth";
import { getMenu, getSettings } from "@/lib/data";
import type { Zone } from "@/lib/types";

export default async function SettingsPage() {
  const { db } = await requireAdmin();
  const [settings, menu, zones] = await Promise.all([
    getSettings(), getMenu(), db.from("delivery_zones").select("*").order("sort_order"),
  ]);
  if (zones.error) throw new Error(zones.error.message);
  return <SettingsManager settings={settings} items={menu.items} zones={zones.data as Zone[]} />;
}
