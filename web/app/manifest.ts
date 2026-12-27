import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SIHCA · Ciudades históricas en 3D",
    short_name: "SIHCA 3D",
    description:
      "Atlas histórico 3D del crecimiento urbano de Aguascalientes, Baja California, Baja California Sur, Campeche, Coahuila y Sonora.",
    lang: "es",
    start_url: "./",
    scope: "./",
    display: "standalone",
    background_color: "#f6f1e7",
    theme_color: "#2c241d",
    icons: [
      {
        src: "iconos/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "iconos/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "iconos/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
