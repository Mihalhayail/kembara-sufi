import OrdersBoard from "@/components/admin/OrdersBoard";
import { getSettings } from "@/lib/data";

export default async function OrdersPage() {
  const s = await getSettings();
  return <OrdersBoard rate={Number(s.egp_to_idr)} />;
}
