import { describe, expect, it } from "vitest";
import {
  BONO_PRIORIDAD_INSIGNIA,
  cajaEtiqueta,
  cajaEtiquetaInsignia,
  claseJerarquiaEtiqueta,
  colocarEtiquetas,
  construirEtiquetas,
  esCapaHorizontal,
  esCapaVialidad,
  esCapaVialidadMenor,
  esCapaVialidadPrincipal,
  esPuntoInsignia,
  normalizarOrientacion,
  normalizarRotacion,
  prioridadEtiqueta,
  seTraslapan,
  tamanoEtiqueta,
  tamanoEtiquetaLegible,
} from "./etiquetas";
import type { CapaMeta, Feature, FeatureProperties } from "./tipos";

const origen: [number, number] = [-102.3, 21.88];
const capaRio: CapaMeta = { layer: "101", nombre: "Río", color: "5" };
const capaCalle: CapaMeta = { layer: "200", nombre: "Calle", color: "7" };
const capaFerrocarril: CapaMeta = { layer: "210", nombre: "Vía de ferrocarril", color: "35" };
const capaBarrio: CapaMeta = { layer: "503", nombre: "Barrio", color: "6" };
const capaTemplo: CapaMeta = { layer: "3A0", nombre: "Templo", color: "3" };
const capaPlaza: CapaMeta = { layer: "35K", nombre: "Plaza", color: "3" };

function punto(lon: number, lat: number, props: FeatureProperties): Feature {
  return {
    type: "Feature",
    properties: props,
    geometry: { type: "Point", coordinates: [lon, lat] },
  };
}

describe("etiquetas", () => {
  it("normaliza la rotación para que el texto no quede de cabeza", () => {
    expect(normalizarRotacion(0)).toBe(0);
    expect(normalizarRotacion(180)).toBe(0);
    expect(normalizarRotacion(90)).toBe(-90);
    expect(normalizarRotacion(100)).toBe(80);
    expect(normalizarRotacion(270)).toBe(-270);
    expect(normalizarRotacion(-90)).toBe(-270);
    expect(normalizarRotacion(undefined)).toBe(0);
  });

  it("separa vialidad (gira con el mapa) de hidrografía y ferrocarril (horizontales)", () => {
    for (const layer of ["200", "201", "202", "203", "204", "205", "206", "208", "209", "20A", "20B", "20D", "20G", "20H", "20I", "20J"]) {
      expect(esCapaVialidad(layer), layer).toBe(true);
      expect(esCapaHorizontal(layer), layer).toBe(false);
    }
    for (const layer of ["100", "101", "102", "105", "112", "113", "115", "220", "221", "222", "224", "225", "22A", "230", "210"]) {
      expect(esCapaVialidad(layer), layer).toBe(false);
      expect(esCapaHorizontal(layer), layer).toBe(true);
    }
    for (const layer of ["3A0", "503", "20K", "500", "50B"]) {
      expect(esCapaVialidad(layer), layer).toBe(false);
      expect(esCapaHorizontal(layer), layer).toBe(false);
    }
  });

  it("normaliza la orientación efectiva para que el texto siga legible al girar", () => {
    expect(normalizarOrientacion(0)).toBe(0);
    expect(normalizarOrientacion(80)).toBe(80);
    expect(normalizarOrientacion(90)).toBe(90);
    expect(normalizarOrientacion(100)).toBe(-80);
    expect(normalizarOrientacion(-100)).toBe(80);
    expect(normalizarOrientacion(180)).toBe(0);
    expect(normalizarOrientacion(-90)).toBe(90);
    expect(normalizarOrientacion(270)).toBe(90);
    expect(normalizarOrientacion(-270)).toBe(90);
    expect(normalizarOrientacion(360)).toBe(0);
  });

  it("marca como insignia los rasgos y el equipamiento de otras tablas", () => {
    expect(esPuntoInsignia({ layer: "503", tabla: "R" }, "6")).toBe(true);
    expect(esPuntoInsignia({ layer: "35K", tabla: "T" }, "3")).toBe(true);
    expect(esPuntoInsignia({ layer: "200", tabla: "T" }, "7")).toBe(false);
    expect(esPuntoInsignia({ layer: "101", tabla: "T" }, "5")).toBe(false);
    expect(BONO_PRIORIDAD_INSIGNIA).toBeGreaterThan(0);

    const capas = new Map<string, CapaMeta>([
      ["503", capaBarrio],
      ["35K", capaPlaza],
      ["200", capaCalle],
    ]);
    const features: Feature[] = [
      punto(origen[0], origen[1], {
        layer: "503",
        tabla: "R",
        etiqueta: "BARRIO  DEL  ENCINO",
        angulo: 100,
        altura: 7,
      }),
      punto(origen[0], origen[1], {
        layer: "35K",
        tabla: "T",
        etiqueta: "PLAZA MAYOR",
        angulo: 80,
        altura: 7,
      }),
      punto(origen[0], origen[1], {
        layer: "200",
        tabla: "T",
        etiqueta: "C. DEL OBREGON",
        angulo: 100,
        altura: 12,
      }),
    ];
    const etiquetas = construirEtiquetas(features, {
      origen,
      capasVisibles: new Set(["503", "35K", "200"]),
      capasPorLayer: capas,
      elevacion: () => 0,
    });
    const porLayer = new Map(etiquetas.map((e) => [e.layer, e]));
    const barrio = porLayer.get("503")!;
    const plaza = porLayer.get("35K")!;
    const calle = porLayer.get("200")!;
    expect(barrio.texto).toBe("BARRIO DEL ENCINO");
    expect(barrio.esInsignia).toBe(true);
    expect(barrio.rotacion).toBe(0);
    expect(barrio.giraConMapa).toBe(false);
    expect(plaza.esInsignia).toBe(true);
    expect(plaza.rotacion).toBe(0);
    expect(plaza.giraConMapa).toBe(false);
    expect(calle.esInsignia).toBe(false);
    expect(calle.rotacion).toBe(80);
    expect(calle.giraConMapa).toBe(true);
    expect(barrio.prioridad).toBeGreaterThan(calle.prioridad);
    expect(plaza.prioridad).toBeGreaterThan(calle.prioridad);

    const caja = cajaEtiquetaInsignia(100, 200, 80, 20);
    expect([caja.minX, caja.maxX, caja.minY, caja.maxY]).toEqual([60, 140, 168, 204]);
  });

  it("escala el tamaño con el zoom y topa la altura en 18", () => {
    expect(tamanoEtiqueta(7, 12, 12)).toBe(7);
    expect(tamanoEtiqueta(40, 12, 12)).toBe(18);
    expect(tamanoEtiqueta(7, 11, 12)).toBeCloseTo(3.5, 6);
    expect(tamanoEtiqueta(7, 15, 12)).toBe(7);
  });

  it("calcula la prioridad por altura y color de capa", () => {
    expect(prioridadEtiqueta(7, "7")).toBe(70);
    expect(prioridadEtiqueta(7, "3")).toBe(73);
    expect(prioridadEtiqueta(7, "35")).toBe(71);
    expect(prioridadEtiqueta(12, "6")).toBe(123);
  });

  it("detecta traslapes de cajas rotadas y coloca etiquetas por prioridad", () => {
    const a = cajaEtiqueta(0, 0, 20, 10, 0);
    const b = cajaEtiqueta(5, -2, 20, 10, 0);
    const c = cajaEtiqueta(100, 0, 20, 10, 0);
    expect(seTraslapan(a, b, 0)).toBe(true);
    expect(seTraslapan(a, c, 0)).toBe(false);
    const visibles = colocarEtiquetas([
      { prioridad: 70, texto: "BAJA", caja: b },
      { prioridad: 80, texto: "ALTA", caja: a },
      { prioridad: 90, texto: "LIBRE", caja: c },
      { prioridad: 99, texto: "NULL", caja: null },
    ]);
    expect(visibles).toEqual([false, true, true, false]);
  });

  it("no deja que una etiqueta descartada por oclusión bloquee a otra", () => {
    const tapada = cajaEtiqueta(0, 0, 20, 10, 0);
    const libre = cajaEtiqueta(5, -2, 20, 10, 0);
    const visibles = colocarEtiquetas(
      [
        { prioridad: 100, texto: "TAPADA", caja: tapada },
        { prioridad: 80, texto: "LIBRE", caja: libre },
      ],
      (indice) => indice === 0,
    );
    expect(visibles).toEqual([false, true]);
  });

  it("construye etiquetas solo de capas visibles y las apoya en la elevación", () => {
    const capas = new Map<string, CapaMeta>([
      ["101", capaRio],
      ["3A0", capaTemplo],
    ]);
    const features: Feature[] = [
      punto(origen[0] + 0.001, origen[1], {
        layer: "101",
        tabla: "B",
        etiqueta: "RIO SAN PEDRO",
        altura: 7,
        angulo: 100,
      }),
      punto(origen[0], origen[1], { layer: "3A0", etiqueta: "CATEDRAL" }),
      {
        type: "Feature",
        properties: { layer: "101" },
        geometry: { type: "LineString", coordinates: [origen, [origen[0] + 0.001, origen[1]]] },
      },
    ];
    const etiquetas = construirEtiquetas(features, {
      origen,
      capasVisibles: new Set(["101"]),
      capasPorLayer: capas,
      elevacion: () => 20,
    });
    expect(etiquetas).toHaveLength(1);
    expect(etiquetas[0].texto).toBe("RIO SAN PEDRO");
    expect(etiquetas[0].localX).toBeGreaterThan(50);
    expect(etiquetas[0].localY).toBeCloseTo(0, 5);
    expect(etiquetas[0].z).toBeCloseTo(21.5, 5);
    expect(etiquetas[0].color).toBe("#1d5e83");
    expect(etiquetas[0].layer).toBe("101");
    expect(etiquetas[0].rotacion).toBe(0);
    expect(etiquetas[0].giraConMapa).toBe(false);
    expect(etiquetas[0].prioridad).toBe(73);
  });

  it("da ángulo y giro con el mapa a vialidad, horizontales a hidrografía/ferrocarril y conserva el resto", () => {
    const capas = new Map<string, CapaMeta>([
      ["200", capaCalle],
      ["101", capaRio],
      ["210", capaFerrocarril],
      ["503", capaBarrio],
    ]);
    const features: Feature[] = [
      punto(origen[0], origen[1], { layer: "200", etiqueta: "C. DEL OBREGON", angulo: 100, altura: 7 }),
      punto(origen[0], origen[1], { layer: "101", etiqueta: "RIO SAN PEDRO", angulo: 100, altura: 7 }),
      punto(origen[0], origen[1], { layer: "210", etiqueta: "VIA", angulo: 60, altura: 7 }),
      punto(origen[0], origen[1], { layer: "503", etiqueta: "BARRIO DEL ENCINO", angulo: 100, altura: 12 }),
    ];
    const etiquetas = construirEtiquetas(features, {
      origen,
      capasVisibles: new Set(["200", "101", "210", "503"]),
      capasPorLayer: capas,
      elevacion: () => 0,
    });
    const porLayer = new Map(etiquetas.map((e) => [e.layer, e]));
    expect(porLayer.get("200")?.rotacion).toBe(80);
    expect(porLayer.get("200")?.giraConMapa).toBe(true);
    expect(porLayer.get("101")?.rotacion).toBe(0);
    expect(porLayer.get("101")?.giraConMapa).toBe(false);
    expect(porLayer.get("210")?.rotacion).toBe(0);
    expect(porLayer.get("210")?.giraConMapa).toBe(false);
    expect(porLayer.get("503")?.rotacion).toBe(80);
    expect(porLayer.get("503")?.giraConMapa).toBe(false);
    const cajaRio = cajaEtiqueta(10, 20, 80, 10, porLayer.get("101")!.rotacion);
    expect(cajaRio.minY).toBe(10);
    expect(cajaRio.maxY).toBe(20);
  });

  it("clasifica la jerarquía de etiquetas para vialidad, hidrografía e insignias", () => {
    for (const layer of ["201", "203", "204", "205", "206", "209"]) {
      expect(esCapaVialidadPrincipal(layer), layer).toBe(true);
      expect(esCapaVialidadMenor(layer), layer).toBe(false);
      expect(claseJerarquiaEtiqueta(layer, false), layer).toBe("principal");
    }
    for (const layer of ["20A", "20H", "20I"]) {
      expect(esCapaVialidadPrincipal(layer), layer).toBe(false);
      expect(esCapaVialidadMenor(layer), layer).toBe(true);
      expect(claseJerarquiaEtiqueta(layer, false), layer).toBe("menor");
    }
    expect(claseJerarquiaEtiqueta("200", false)).toBe("vialidad");
    expect(claseJerarquiaEtiqueta("101", false)).toBe("hidrografia");
    expect(claseJerarquiaEtiqueta("210", false)).toBe("hidrografia");
    expect(claseJerarquiaEtiqueta("503", true)).toBe("insignia");
    expect(claseJerarquiaEtiqueta("204", true)).toBe("insignia");
    expect(claseJerarquiaEtiqueta("500", false)).toBe("otro");
  });

  it("calcula tamaños legibles por jerarquía y oculta vialidad menor en zoom lejano", () => {
    const zoomRef = 12;
    const tInsigniaLejos = tamanoEtiquetaLegible(7, zoomRef - 3, zoomRef, "insignia");
    const tInsigniaCerca = tamanoEtiquetaLegible(7, zoomRef + 4, zoomRef, "insignia");
    expect(tInsigniaLejos).toBeGreaterThanOrEqual(10.5);
    expect(tInsigniaCerca).toBeLessThanOrEqual(12.5);
    expect(tInsigniaCerca).toBeGreaterThanOrEqual(tInsigniaLejos);

    const tPrincipal = tamanoEtiquetaLegible(7, zoomRef + 1, zoomRef, "principal");
    const tVialidad = tamanoEtiquetaLegible(7, zoomRef + 1, zoomRef, "vialidad");
    const tMenor = tamanoEtiquetaLegible(7, zoomRef + 1, zoomRef, "menor");
    expect(tPrincipal).toBeGreaterThan(tVialidad);
    expect(tVialidad).toBeGreaterThan(tMenor);

    expect(tamanoEtiquetaLegible(7, zoomRef, zoomRef, "menor")).toBe(0);
    expect(tamanoEtiquetaLegible(7, zoomRef + 0.4, zoomRef, "menor")).toBe(0);
    expect(tamanoEtiquetaLegible(7, zoomRef + 0.5, zoomRef, "menor")).toBeGreaterThan(0);

    expect(tamanoEtiquetaLegible(7, zoomRef + 1, zoomRef, "principal")).toBeGreaterThan(
      tamanoEtiqueta(7, zoomRef + 1, zoomRef),
    );
  });

  it("prioriza vialidad principal sobre calles y calles sobre vialidad menor, bajo insignias", () => {
    const capas = new Map<string, CapaMeta>([
      ["204", { layer: "204", nombre: "Avenida", color: "7" }],
      ["200", capaCalle],
      ["20I", { layer: "20I", nombre: "Cerrada", color: "7" }],
      ["503", capaBarrio],
    ]);
    const features: Feature[] = [
      punto(origen[0], origen[1], { layer: "204", etiqueta: "AV. PRINCIPAL", altura: 7 }),
      punto(origen[0], origen[1], { layer: "200", etiqueta: "CALLE NORMAL", altura: 7 }),
      punto(origen[0], origen[1], { layer: "20I", etiqueta: "CERRADA", altura: 7 }),
      punto(origen[0], origen[1], { layer: "503", tabla: "R", etiqueta: "BARRIO", altura: 7 }),
    ];
    const etiquetas = construirEtiquetas(features, {
      origen,
      capasVisibles: new Set(["204", "200", "20I", "503"]),
      capasPorLayer: capas,
      elevacion: () => 0,
    });
    const porLayer = new Map(etiquetas.map((e) => [e.layer, e]));
    expect(porLayer.get("503")!.prioridad).toBeGreaterThan(porLayer.get("204")!.prioridad);
    expect(porLayer.get("204")!.prioridad).toBeGreaterThan(porLayer.get("200")!.prioridad);
    expect(porLayer.get("200")!.prioridad).toBeGreaterThan(porLayer.get("20I")!.prioridad);
  });

  it("suprime etiquetas duplicadas cercanas cuando se indica distanciaDuplicadoPx", () => {
    const c1 = cajaEtiqueta(0, 0, 60, 10, 0);
    const c2 = cajaEtiqueta(80, 0, 60, 10, 0);
    const c3 = cajaEtiqueta(250, 0, 60, 10, 0);
    const candidatas = [
      { prioridad: 100, texto: "BLVD. PRINCIPAL", caja: c1 },
      { prioridad: 90, texto: "blvd. principal", caja: c2 },
      { prioridad: 80, texto: "BLVD. PRINCIPAL", caja: c3 },
    ];
    // Sin umbral de duplicado todas caben porque no se traslapan
    expect(colocarEtiquetas(candidatas)).toEqual([true, true, true]);
    // Con umbral de 140px se suprime la segunda (a 80px) pero se mantiene la tercera (a 250px)
    expect(colocarEtiquetas(candidatas, undefined, 140)).toEqual([true, false, true]);
  });
});
