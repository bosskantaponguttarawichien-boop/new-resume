import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
    ];
  },
  async redirects() {
    return [
      { source: "/", has: [{ type: "cookie", key: "resume-lang", value: "en" }], destination: "/en", permanent: false },
      { source: "/", destination: "/th", permanent: false },
      // Where the themes were before they moved into the main page.
      { source: "/:lang(th|en)/themes", destination: "/:lang", permanent: false },
    ];
  },
};

export default nextConfig;
