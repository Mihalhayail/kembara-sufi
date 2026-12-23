import SettingsManager from "@/components/admin/SettingsManager";
import { requireStaff } from "@/lib/auth";
import { getMenu, getSettings } from "@/lib/data";
import type { DeliveryStaffAssignment, Zone } from "@/lib/types";

export default async function SettingsPage() {
  const { db, role } = await requireStaff(["admin", "cashier", "driver"]);
  const [zones, assignments, settings, menu] = await Promise.all([
    db.from("delivery_zones").select("*").order("sort_order"),
    db.from("delivery_staff_assignments").select("*"),
    getSettings(),
    getMenu(),
  ]);
  if (zones.error) throw new Error(zones.error.message);
  if (assignments.error) throw new Error(assignments.error.message);
  return <SettingsManager settings={settings} items={menu.items} zones={zones.data as Zone[]}
    assignments={assignments.data as DeliveryStaffAssignment[]} readOnly={role === "driver"} />;
}
