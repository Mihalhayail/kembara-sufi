import SettingsManager from "@/components/admin/SettingsManager";
import { requireStaff } from "@/lib/auth";
import { getMenu, getSettings } from "@/lib/data";
import type { DeliveryStaffAssignment, Zone } from "@/lib/types";

export default async function SettingsPage() {
  const { db, role } = await requireStaff();
  const [zones, assignments] = await Promise.all([
    db.from("delivery_zones").select("*").order("sort_order"),
    db.from("delivery_staff_assignments").select("*"),
  ]);
  if (zones.error) throw new Error(zones.error.message);
  if (assignments.error) throw new Error(assignments.error.message);
  const zoneRows = zones.data as Zone[];
  const assignmentRows = assignments.data as DeliveryStaffAssignment[];
  if (role !== "admin") {
    return <SettingsManager zones={zoneRows} assignments={assignmentRows} isAdmin={false} />;
  }
  const [settings, menu] = await Promise.all([getSettings(), getMenu()]);
  return <SettingsManager settings={settings} items={menu.items} zones={zoneRows} assignments={assignmentRows} isAdmin />;
}
