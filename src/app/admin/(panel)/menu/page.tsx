import MenuManager from "@/components/admin/MenuManager";
import { requireStaff } from "@/lib/auth";
import { getMenu, getSettings } from "@/lib/data";

export default async function AdminMenuPage() {
  await requireStaff(["admin", "cashier"]);
  const [{ categories, items }, s] = await Promise.all([getMenu(), getSettings()]);
  return <MenuManager categories={categories} items={items} rate={Number(s.egp_to_idr)} />;
}
