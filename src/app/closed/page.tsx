import { getSettings } from "@/lib/data";
import { isSaturdayInCairo } from "@/lib/store-hours";

export default async function ClosedPage() {
  const settings = await getSettings();
  const saturdayClosed = isSaturdayInCairo(new Date()) && !settings.saturday_open;
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <section className="card w-full max-w-md text-center">
        <h1 className="font-display text-3xl">Pemesanan sedang tutup</h1>
        <p className="mt-3 text-sm text-neutral-600">
          {settings.temporarily_closed
            ? "Website pemesanan ditutup sementara. Silakan coba kembali nanti."
            : saturdayClosed
              ? "Pemesanan tutup setiap hari Sabtu. Pada hari lainnya, website buka pukul "
              : "Website berada di luar jam operasional. Website buka pukul "}
          {!settings.temporarily_closed && <>
            {settings.store_opens_at.slice(0, 5)}–{settings.store_closes_at.slice(0, 5)} waktu Kairo.
            {" "}Silakan kembali pada jam operasional.
          </>}
        </p>
      </section>
    </main>
  );
}
