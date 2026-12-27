import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "SIHCA · Ciudades históricas en 3D",
  description:
    "Crecimiento urbano histórico en 3D de Aguascalientes, Baja California, Baja California Sur, Campeche, Coahuila y Sonora.",
  applicationName: "SIHCA 3D",
  appleWebApp: {
    capable: true,
    title: "SIHCA 3D",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#2c241d",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
