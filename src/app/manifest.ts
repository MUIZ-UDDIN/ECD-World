import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ECD Owner Dashboard",
    short_name: "ECD Owner",
    description: "Sales, profit, stock and worker activity for ECD World.",
    start_url: "/owner",
    scope: "/",
    display: "standalone",
    background_color: "#fbf8f3",
    theme_color: "#1b3a2c",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
