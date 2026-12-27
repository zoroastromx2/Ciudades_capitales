export type Tema = "claro" | "oscuro";

export const CLAVE_TEMA = "sihca-tema";

const oyentesTema = new Set<() => void>();

export function leerTemaDocumento(): Tema {
  if (typeof document !== "undefined") {
    const actual = document.documentElement.dataset.theme;
    if (actual === "dark") return "oscuro";
    if (actual === "light") return "claro";
  }
  return resolverTemaInicial();
}

export function resolverTemaInicial(): Tema {
  if (typeof window === "undefined") return "claro";
  try {
    const guardado = window.localStorage.getItem(CLAVE_TEMA);
    if (guardado === "oscuro" || guardado === "claro") return guardado;
  } catch {
    // localStorage puede estar restringido.
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ? "oscuro"
    : "claro";
}

export function aplicarTemaDocumento(tema: Tema): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = tema === "oscuro" ? "dark" : "light";
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", tema === "oscuro" ? "#171411" : "#2c241d");
  }
}

export function cambiarTema(tema: Tema): void {
  aplicarTemaDocumento(tema);
  try {
    window.localStorage.setItem(CLAVE_TEMA, tema);
  } catch {
    // Ignorar errores de almacenamiento.
  }
  oyentesTema.forEach((oyente) => oyente());
}

export function suscribirTema(oyente: () => void): () => void {
  oyentesTema.add(oyente);
  const alCambiarStorage = (e: StorageEvent) => {
    if (e.key !== CLAVE_TEMA) return;
    aplicarTemaDocumento(resolverTemaInicial());
    oyente();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", alCambiarStorage);
  }
  return () => {
    oyentesTema.delete(oyente);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", alCambiarStorage);
    }
  };
}
