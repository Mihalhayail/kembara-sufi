import Stats from "@/components/admin/Stats";
import { requireAdmin } from "@/lib/auth";

export default async function DashboardPage() {
  await requireAdmin();
  return <Stats />;
}
