import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Chargee Battery Reporter",
  description: "Home battery advice based on historical consumption data",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

