import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/th",
    name: "Resume",
    short_name: "Resume",
    description: "ดู แก้ไข และส่งออก resume",
    lang: "th",
    start_url: "/th",
    scope: "/",
    display: "standalone",
    background_color: "#e9edf0",
    // Android paints the bar under an installed app in this colour, here the
    // background of the app. The bar at the top follows
    // the theme colour of the page itself, in lib/page-viewport.ts.
    theme_color: "#e9edf0",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Resume ภาษาไทย", url: "/th" },
      { name: "English resume", url: "/en" },
      { name: "ดูธีม", url: "/th/themes" },
    ],
  };
}
