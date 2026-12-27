export type EntradaBusqueda = [
  texto: string,
  corte: string,
  anio: string,
  layer: string,
  lon: number,
  lat: number,
  prioridad: number,
];

export function normalizarBusqueda(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

export function esBusqueda(valor: unknown): valor is EntradaBusqueda[] {
  return (
    Array.isArray(valor) &&
    valor.every(
      (e) =>
        Array.isArray(e) &&
        e.length === 7 &&
        typeof e[0] === "string" &&
        e[0].trim().length > 0 &&
        typeof e[1] === "string" &&
        typeof e[2] === "string" &&
        typeof e[3] === "string" &&
        typeof e[4] === "number" &&
        Number.isFinite(e[4]) &&
        typeof e[5] === "number" &&
        Number.isFinite(e[5]) &&
        typeof e[6] === "number" &&
        Number.isFinite(e[6]),
    )
  );
}

export function buscarEntradas(
  entradas: readonly EntradaBusqueda[],
  consulta: string,
  limite = 12,
): EntradaBusqueda[] {
  const q = normalizarBusqueda(consulta);
  if (!q) return [];
  const tokens = q.split(" ");
  const puntuadas: { entrada: EntradaBusqueda; puntaje: number }[] = [];
  for (const entrada of entradas) {
    const nombre = normalizarBusqueda(entrada[0]);
    if (!tokens.every((token) => nombre.includes(token))) continue;
    let puntaje = 3;
    if (nombre === q) puntaje = 0;
    else if (nombre.startsWith(q)) puntaje = 1;
    else if (nombre.split(" ").some((palabra) => palabra.startsWith(q))) puntaje = 2;
    puntuadas.push({ entrada, puntaje });
  }
  puntuadas.sort(
    (a, b) =>
      a.puntaje - b.puntaje ||
      b.entrada[6] - a.entrada[6] ||
      a.entrada[0].localeCompare(b.entrada[0], "es") ||
      a.entrada[1].localeCompare(b.entrada[1], "es"),
  );
  return puntuadas.slice(0, limite).map((p) => p.entrada);
}
