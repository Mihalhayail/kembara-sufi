import MenuView from "@/components/customer/MenuView";
import { validateTable } from "@/app/actions/order";
import { getMenu } from "@/lib/data";

export default async function MenuPage({ searchParams }: {
  searchParams: Promise<{ table?: string | string[]; kind?: string }>;
}) {
  const { table, kind } = await searchParams;
  const code = typeof table === "string" ? table : null;
  const booking = code?.toUpperCase() === "TABLE_000";
  const [{ categories, items }, scanned] = await Promise.all([
    getMenu(),
    code && !booking ? validateTable(code) : null,
  ]);
  return (
    <MenuView categories={categories} items={items}
      kind={kind === "food" || kind === "drink" ? kind : null}
      scanned={scanned} booking={booking} badScan={table !== undefined && !booking && !scanned} />
  );
}
