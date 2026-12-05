import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SF Winner E-Rapor Atlet",
    short_name: "SF Winner",
    description:
      "Portal Monitoring & E-Rapor Atlet Kelompok Prestasi SF Winner Swimming Club",
    start_url: "/",
    display: "standalone",
    background_color: "#f0f9ff",
    theme_color: "#0369a1",
    orientation: "portrait",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
