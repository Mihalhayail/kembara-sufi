import MenuManager from "@/components/admin/MenuManager";
import { requireAdmin } from "@/lib/auth";
import { getMenu, getSettings } from "@/lib/data";

export default async function AdminMenuPage() {
  await requireAdmin();
  const [{ categories, items }, s] = await Promise.all([getMenu(), getSettings()]);
  return <MenuManager categories={categories} items={items} rate={Number(s.egp_to_idr)} />;
}
