import CheckoutForm from "@/components/customer/CheckoutForm";
import { getSettings, getZones } from "@/lib/data";

export default async function CheckoutPage() {
  const [zones, settings] = await Promise.all([getZones(), getSettings()]);
  return <CheckoutForm zones={zones} settings={settings} />;
}
