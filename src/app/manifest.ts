import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Resume",
    short_name: "Resume",
    start_url: "/th",
    display: "standalone",
    background_color: "#e9edf0",
    theme_color: "#172a3a",
  };
}
