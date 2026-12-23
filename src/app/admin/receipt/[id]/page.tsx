import { notFound } from "next/navigation";
import Receipt from "@/components/admin/Receipt";
import { requireStaff } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import type { Order } from "@/lib/types";

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { db } = await requireStaff(["admin", "cashier"]);
  const { id } = await params;
  const [{ data }, s] = await Promise.all([
    db.from("orders").select("*, order_items(*)").eq("id", id).maybeSingle(), getSettings(),
  ]);
  if (!data) notFound();
  return <Receipt order={data as Order} name={s.restaurant_name} />;
}
