import {
  Inter,
  Kanit,
  Montserrat,
  Noto_Serif_Thai,
  Oswald,
  Playfair_Display,
  Poppins,
  Prompt,
  Raleway,
  Tenor_Sans,
} from "next/font/google";
import { notFound } from "next/navigation";
import { PinForm } from "@/components/pin-form";
import { ThemePreview } from "@/components/theme-preview";
import { loadResume } from "@/lib/load-resume";
import { isLang } from "@/lib/resume";
import { pageViewport } from "@/lib/page-viewport";
import { hasSession } from "@/lib/session";
import "./themes.css";

// Not preloaded: only the fonts of the theme on screen are fetched.
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], preload: false, adjustFontFallback: false });
const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], preload: false, adjustFontFallback: false });
const oswald = Oswald({ variable: "--font-oswald", subsets: ["latin"], preload: false, adjustFontFallback: false });
const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"], preload: false, adjustFontFallback: false });
const raleway = Raleway({ variable: "--font-raleway", subsets: ["latin"], preload: false, adjustFontFallback: false });
const serifThai = Noto_Serif_Thai({ variable: "--font-serif-thai", subsets: ["thai"], preload: false, adjustFontFallback: false });
const poppins = Poppins({ variable: "--font-poppins", weight: ["600", "700"], subsets: ["latin"], preload: false, adjustFontFallback: false });
const tenor = Tenor_Sans({ variable: "--font-tenor", weight: "400", subsets: ["latin"], preload: false, adjustFontFallback: false });
const prompt = Prompt({ variable: "--font-prompt", weight: ["400", "600", "700", "800"], subsets: ["thai"], preload: false, adjustFontFallback: false });
const kanit = Kanit({ variable: "--font-kanit", weight: ["300", "500"], subsets: ["thai"], preload: false, adjustFontFallback: false });

const fonts = [inter, montserrat, oswald, playfair, raleway, serifThai, poppins, tenor, prompt, kanit];

export const generateViewport = pageViewport;

export default async function ThemesPage({ params }: PageProps<"/[lang]/themes">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  if (!(await hasSession())) return <PinForm />;

  const { resume } = await loadResume(lang);
  return (
    <div data-private-page className={fonts.map((font) => font.variable).join(" ")}>
      <ThemePreview resume={resume} />
    </div>
  );
}
