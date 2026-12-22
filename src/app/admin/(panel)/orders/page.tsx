import OrdersBoard from "@/components/admin/OrdersBoard";
import { requireStaff } from "@/lib/auth";
import { getSettings } from "@/lib/data";

export default async function OrdersPage() {
  const [{ role }, s] = await Promise.all([requireStaff(), getSettings()]);
  return <OrdersBoard rate={Number(s.egp_to_idr)} canDelete={role === "admin"} />;
}
