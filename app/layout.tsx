import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "EasyAds Panel",
  description: "Etsy ads reporting and automation panel"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
