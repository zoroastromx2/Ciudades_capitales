import type { Metadata } from "next";
import type { ReactNode } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "SIHCA · Ciudades históricas en 3D",
  description:
    "Crecimiento urbano histórico en 3D de Aguascalientes, Baja California, Baja California Sur, Campeche y Coahuila.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
