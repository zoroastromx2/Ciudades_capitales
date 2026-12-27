import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const candidatos = [
  resolve(raiz, "node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs"),
  resolve(raiz, "../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs"),
];
let origen = candidatos.find((ruta) => existsSync(ruta));
if (!origen) {
  try {
    origen = require.resolve("maplibre-gl/dist/maplibre-gl-worker.mjs");
  } catch {
    origen = candidatos[0];
  }
}
const destino = resolve(raiz, "public/maplibre-gl-worker.js");

if (!existsSync(origen)) {
  console.error("No se encontró el worker de maplibre-gl:", origen);
  process.exit(1);
}
mkdirSync(dirname(destino), { recursive: true });
copyFileSync(origen, destino);
console.log("Worker de MapLibre copiado a public/maplibre-gl-worker.js");
