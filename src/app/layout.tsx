import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kembara Sufi",
  description: "Masakan khas Aceh & Indonesia di Kairo",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
