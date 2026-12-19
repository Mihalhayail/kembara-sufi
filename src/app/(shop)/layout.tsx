import { CartProvider } from "@/lib/cart";
import Header from "@/components/customer/Header";
import { getSettings } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const settings = await getSettings();
  return (
    <CartProvider>
      <Header name={settings.restaurant_name} />
      <main className="mx-auto max-w-5xl px-4 pb-28">{children}</main>
    </CartProvider>
  );
}
