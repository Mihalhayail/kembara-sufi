import OrdersBoard from "@/components/admin/OrdersBoard";
import { requireStaff } from "@/lib/auth";
import { getSettings } from "@/lib/data";

export default async function OrdersPage() {
  const [staff, s] = await Promise.all([requireStaff(["admin", "cashier", "driver"]), getSettings()]);
  return <OrdersBoard rate={Number(s.egp_to_idr)} role={staff.role} />;
}
