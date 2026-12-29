import type { Metadata, Viewport } from "next";
import { Noto_Sans, Noto_Sans_Thai } from "next/font/google";
import "../globals.css";
import { Pwa } from "@/components/pwa";
import { LANGS } from "@/lib/resume";

// adjustFontFallback is off because the generated Arial fallback has Thai glyphs on
// macOS/iOS, and would be used for Thai text ahead of Noto Sans Thai.
const latin = Noto_Sans({
  variable: "--font-latin",
  subsets: ["latin"],
  adjustFontFallback: false,
});
const thai = Noto_Sans_Thai({
  variable: "--font-thai",
  subsets: ["thai"],
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: "Resume",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Resume" },
  // Safari would turn phone numbers into links, and change how they look.
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#172a3a" };

export const dynamicParams = false;

export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  return (
    <html lang={lang} className={`${latin.variable} ${thai.variable}`}>
      <body>
        {children}
        <Pwa />
      </body>
    </html>
  );
}
