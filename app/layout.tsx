import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "NDIS MVP Proposal Prototype",
  description: "Single-page interactive prototype for NDIS plan upload, budget extraction, spend tracking, and report export.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
