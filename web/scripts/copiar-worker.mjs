import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const origen = resolve(raiz, "node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs");
const destino = resolve(raiz, "public/maplibre-gl-worker.js");

if (!existsSync(origen)) {
  console.error("No se encontró el worker de maplibre-gl:", origen);
  process.exit(1);
}
mkdirSync(dirname(destino), { recursive: true });
copyFileSync(origen, destino);
console.log("Worker de MapLibre copiado a public/maplibre-gl-worker.js");
