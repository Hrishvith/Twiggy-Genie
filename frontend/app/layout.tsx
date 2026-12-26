import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

// The one font family (see app/globals.css).
const sans = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "Genie · Twiggy",
  description: "Order food by chatting. Your diet and allergies are always respected.",
};

// The browser bar colour: the --background token (metadata cannot read CSS variables).
export const viewport: Viewport = { themeColor: "#fff9f3" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={sans.variable}>
      <body className="min-h-dvh font-sans antialiased">{children}</body>
    </html>
  );
}
