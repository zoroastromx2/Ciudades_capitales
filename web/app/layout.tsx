import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import { CLAVE_TEMA } from "@/lib/tema";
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

const SCRIPT_TEMA = `(function(){try{var t=localStorage.getItem(${JSON.stringify(CLAVE_TEMA)});if(t!=="oscuro"&&t!=="claro"){t=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"oscuro":"claro";}document.documentElement.dataset.theme=t==="oscuro"?"dark":"light";}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
