import type { Metadata } from "next";
import { Instrument_Sans, Instrument_Serif } from "next/font/google";
import type { ReactNode } from "react";
import { CustomCursor } from "@/components/CustomCursor";
import { Header } from "@/components/Header";
import { SmoothScroll } from "@/components/SmoothScroll";
import { site } from "@/content/site";
import "./globals.css";

const serif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-serif",
});
const sans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: { default: `${site.fullName}, interior design`, template: `%s, ${site.fullName}` },
  description: site.intro,
  robots: site.draft ? { index: false, follow: false } : undefined,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable}`}>
      <head>
        {/* Boska, for his name and the creed. Its licence lets Fontshare serve it, not this repository. */}
        <link rel="preconnect" href="https://cdn.fontshare.com" crossOrigin="" />
        <link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=boska@400,500,401&display=swap" />
      </head>
      <body>
        <CustomCursor />
        <Header />
        <main>{children}</main>
        <SmoothScroll />
      </body>
    </html>
  );
}
