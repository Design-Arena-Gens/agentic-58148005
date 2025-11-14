import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Happy Wheels Clone - Pogo Stickman",
  description: "A single-level Happy Wheels inspired experience featuring Pogo Stickman"
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
