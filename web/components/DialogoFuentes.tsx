"use client";

import { useRef } from "react";

export default function DialogoFuentes() {
  const dialogoRef = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button
        id="btn-fuentes"
        type="button"
        className="enlace-fuentes"
        onClick={() => dialogoRef.current?.showModal()}
      >
        Fuentes y créditos
      </button>
      <dialog ref={dialogoRef} className="dialogo-fuentes" aria-labelledby="fuentes-titulo">
        <form method="dialog" className="dialogo-cerrar-form">
          <button type="submit" aria-label="Cerrar fuentes y créditos">
            ×
          </button>
        </form>
        <h2 id="fuentes-titulo">Fuentes y acerca del atlas</h2>
        <p>
          Atlas histórico 3D del SIHCA. Las manzanas provienen de los cortes históricos
          disponibles; los edificios son una simulación procedural ilustrativa y no
          representan construcciones ni alturas históricas reales.
        </p>
        <h3>Datos y relieve</h3>
        <p>
          Histórico: SIHCA. Relieve: Copernicus DEM GLO-30 (ESA, DLR y Airbus). Mapa base
          opcional: © colaboradores de OpenStreetMap.
        </p>
        <h3>Créditos de software</h3>
        <p>
          Las sombras estabilizadas y las fachadas procedurales adaptan ideas de Tiltshift
          (MIT); el aviso completo está en THIRD_PARTY_NOTICES.md en el repositorio.
        </p>
        <h3>Controles y atajos</h3>
        <p>
          Arrastra para mover el mapa, usa la rueda o pinza para acercar, y el botón
          derecho o dos dedos para inclinar y girar. El botón 3D/2D cambia la inclinación.
        </p>
        <p>
          Atajos de teclado: <strong>←/→</strong> corte anterior o siguiente,{" "}
          <strong>Espacio</strong> reproducir/pausar, <strong>3</strong> alternar 3D/2D,{" "}
          <strong>R</strong> reencuadrar, <strong>T</strong> recorrido guiado,{" "}
          <strong>C</strong> comparar y <strong>Esc</strong> cerrar paneles.
        </p>
      </dialog>
    </>
  );
}
