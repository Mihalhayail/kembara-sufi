import TablesManager from "@/components/admin/TablesManager";
import { requireStaff } from "@/lib/auth";
import type { TableRow } from "@/lib/types";

export default async function TablesPage() {
  const { db } = await requireStaff(["admin", "cashier"]);
  const { data, error } = await db.from("restaurant_tables").select("*").order("code");
  if (error) throw new Error(error.message);
  return <TablesManager tables={data as TableRow[]} />;
}
