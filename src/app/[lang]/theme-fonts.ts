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

/** Makes the fonts of every theme available to the CSS of what is inside. */
export const themeFonts = fonts.map((font) => font.variable).join(" ");
