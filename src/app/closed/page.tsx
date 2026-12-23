import { getSettings } from "@/lib/data";

export default async function ClosedPage() {
  const settings = await getSettings();
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <section className="card w-full max-w-md text-center">
        <h1 className="font-display text-3xl">Pemesanan sedang tutup</h1>
        <p className="mt-3 text-sm text-neutral-600">
          {settings.temporarily_closed
            ? "Website pemesanan ditutup sementara karena libur mendadak. Silakan coba kembali nanti."
            : "Pemesanan tutup setiap hari Sabtu. Pada hari lainnya, website buka pukul "}
          {!settings.temporarily_closed && <>
            {settings.store_opens_at.slice(0, 5)}–{settings.store_closes_at.slice(0, 5)} waktu Kairo.
            Silakan kembali pada jam operasional.
          </>}
        </p>
      </section>
    </main>
  );
}
