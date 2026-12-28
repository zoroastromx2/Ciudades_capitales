import { describe, expect, it } from "vitest";
import { nombreArchivoPng } from "./exportarPng";

describe("exportar PNG", () => {
  it("genera un nombre de archivo legible y seguro", () => {
    expect(nombreArchivoPng("Baja California", "1993")).toBe(
      "sihca-baja-california-1993.png",
    );
    expect(nombreArchivoPng("  México  ", "1993")).toBe(
      "sihca-mexico-1993.png",
    );
    expect(nombreArchivoPng("", "")).toBe("sihca-ciudad-vista.png");
  });
});
