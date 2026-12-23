import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";

export async function requireStaff() {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/admin/login");
  const { data } = await db.from("staff").select("name, role").eq("user_id", user.id).maybeSingle();
  if (!data) redirect("/admin/login?error=not-staff");
  return { db, user, name: data.name as string, role: data.role as "admin" | "cashier" };
}

export async function requireAdmin() {
  const s = await requireStaff();
  if (s.role !== "admin") redirect("/admin/orders");
  return s;
}
