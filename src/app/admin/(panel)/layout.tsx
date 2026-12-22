import Link from "next/link";
import { LogOut } from "lucide-react";
import { signOut } from "@/app/actions/admin";
import { requireStaff } from "@/lib/auth";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const { name, role } = await requireStaff();
  const links = [
    ["/admin", "Dashboard"], ["/admin/orders", "Pesanan"],
    ...(role === "admin" ? [["/admin/menu", "Menu"], ["/admin/tables", "Meja & QR"], ["/admin/settings", "Pengaturan"]] : []),
    ...(role === "cashier" ? [["/admin/settings", "Petugas Delivery"]] : []),
  ];
  return (
    <div className="min-h-dvh bg-neutral-50">
      <header className="border-b border-neutral-100 bg-white print:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 pt-3">
          <span className="font-display text-lg">Kembara Sufi<span className="text-gold">.</span></span>
          <form action={signOut} className="flex items-center gap-2 text-sm text-neutral-500">
            {name} ({role === "admin" ? "admin" : "kasir"})
            <button className="grid size-10 place-items-center" aria-label="Keluar"><LogOut size={18} /></button>
          </form>
        </div>
        <nav className="no-scrollbar mx-auto flex max-w-6xl gap-1 overflow-x-auto px-2 pb-2">
          {links.map(([href, label]) => (
            <Link key={href} href={href} className="shrink-0 rounded-full px-3 py-2 text-sm font-medium hover:bg-gold-soft">{label}</Link>
          ))}
        </nav>
      </header>
      <div className="mx-auto max-w-6xl p-4">{children}</div>
    </div>
  );
}
