import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import type { StaffRole } from "./types";

export async function requireStaff(allowedRoles: readonly StaffRole[] = ["admin", "cashier"]) {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/admin/login");
  const { data } = await db.from("staff").select("name, role").eq("user_id", user.id).maybeSingle();
  if (!data) redirect("/admin/login?error=not-staff");
  const role = data.role as StaffRole;
  if (!allowedRoles.includes(role)) redirect("/admin/orders");
  return { db, user, name: data.name as string, role };
}

export async function requireAdmin() {
  const s = await requireStaff(["admin", "cashier"]);
  if (s.role !== "admin") redirect("/admin/orders");
  return s;
}
