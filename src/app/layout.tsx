import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kembara Sufi",
  description: "Masakan khas Aceh & Indonesia di Kairo",
  verification: {
    google: "j_dxBDuzZPEj8EfuJuFmTMIw9jU66ytUwlxqV2R64A0",
  },
  icons: {
    icon: "/icon.jpg",
    shortcut: "/favicon.ico",
    apple: "/apple-icon.png",
  },

  openGraph: {
    title: "Kembara Sufi | Kuliner Khas Aceh di Kairo",
    description:
      "Jelajahi menu kuliner khas Aceh dengan cita rasa autentik di Kairo, Mesir.",
    url: "https://kembara-sufi.vercel.app",
    siteName: "Kembara Sufi",
    images: [
      {
        url: "/og-kembara-sufi.png",
        width: 1200,
        height: 630,
        alt: "Kembara Sufi - Kuliner Khas Aceh di Kairo",
      },
    ],
    locale: "id_ID",
    type: "website",
  },

  twitter: {
    card: "summary_large_image",
    title: "Kembara Sufi | Kuliner Khas Aceh di Kairo",
    description:
      "Kuliner khas Aceh di Kairo, Mesir.",
    images: ["/og-kembara-sufi.png"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
