// Integra ideas MIT de Tiltshift (sombra.ts/fachadas.ts); ver THIRD_PARTY_NOTICES.md.
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MapLibreMap } from "maplibre-gl";
import * as THREE from "three";
import type { DatosCapasVectoriales } from "./capasVectoriales";
import type { DatosEdificios } from "./edificios";
import {
  crearUniformesFachada,
  estiloNumerico,
  FACHADAS_FRAGMENT_CODE,
  type UniformesFachada,
} from "./fachadas";
import {
  construirIndiceEdificios,
  edificioDelante,
  edificioMasCercano,
  terrenoOcluye,
  type IndiceEdificios,
  type LimitesTerreno,
} from "./oclusion";
import { ControlSombra, cuantizarCentroLuz } from "./sombra";
import type { Tema } from "./tema";
import type { DatosTerreno } from "./terreno";

export interface InfoCuadroEtiquetas {
  matrix: ArrayLike<number>;
  worldSize: number;
  ancho: number;
  alto: number;
  zoom: number;
  bearing: number;
  origenMercator: [number, number];
  escalaMercator: number;
}

function mejorarFachadas(
  material: THREE.MeshLambertMaterial,
  uniformes: UniformesFachada,
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uEpoca = uniformes.uEpoca;
    shader.uniforms.uAlturaPiso = uniformes.uAlturaPiso;
    shader.vertexShader = shader.vertexShader
      .replace(
        "varying vec3 vViewPosition;",
        "attribute vec3 fachadas;\nvarying vec3 vViewPosition;\nvarying vec3 vPosLocal;\nvarying vec3 vNormalLocal;\nvarying vec3 vFachada;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvPosLocal = position;\nvNormalLocal = normal;\nvFachada = fachadas;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vPosLocal;\nvarying vec3 vNormalLocal;\nvarying vec3 vFachada;\nuniform int uEpoca;\nuniform float uAlturaPiso;",
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>\n${FACHADAS_FRAGMENT_CODE}`,
      );
  };
  material.customProgramCacheKey = () => "sihca-fachadas-v2";
}

const INTERVALO_AGUA_MS = 1000 / 18;

interface UniformesAgua {
  tiempo: { value: number };
  activo: { value: number };
}

function mejorarLineasAgua(
  material: THREE.LineBasicMaterial,
  uniformes: UniformesAgua,
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTiempoAgua = uniformes.tiempo;
    shader.uniforms.uAguaActiva = uniformes.activo;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float aAgua;\nattribute float aFlujo;\nvarying float vAgua;\nvarying float vFlujo;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvAgua = aAgua;\nvFlujo = aFlujo;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying float vAgua;\nvarying float vFlujo;\nuniform float uTiempoAgua;\nuniform float uAguaActiva;",
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
if (uAguaActiva > 0.5 && vAgua > 0.5) {
  float fase = fract(vFlujo / 72.0 - uTiempoAgua * 0.22);
  float destello = smoothstep(0.0, 0.08, fase) * (1.0 - smoothstep(0.18, 0.4, fase));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.92, 1.0), destello * 0.75);
}`,
      );
  };
  material.customProgramCacheKey = () => "sihca-agua-lineas-v1";
}

function mejorarRellenosAgua(
  material: THREE.MeshBasicMaterial,
  uniformes: UniformesAgua,
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTiempoAgua = uniformes.tiempo;
    shader.uniforms.uAguaActiva = uniformes.activo;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float aAgua;\nvarying float vAgua;\nvarying vec2 vPosicionAgua;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvAgua = aAgua;\nvPosicionAgua = position.xy;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying float vAgua;\nvarying vec2 vPosicionAgua;\nuniform float uTiempoAgua;\nuniform float uAguaActiva;",
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
if (uAguaActiva > 0.5 && vAgua > 0.5) {
  float onda = sin(vPosicionAgua.x * 0.075 + vPosicionAgua.y * 0.048 - uTiempoAgua * 0.7)
             + sin(vPosicionAgua.y * 0.061 - vPosicionAgua.x * 0.034 - uTiempoAgua * 0.5);
  float brillo = smoothstep(-1.2, 1.6, onda) * 0.18;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.92, 1.0), brillo);
}`,
      );
  };
  material.customProgramCacheKey = () => "sihca-agua-rellenos-v1";
}

export class CapaManzanas3D implements CustomLayerInterface {
  readonly id = "manzanas-3d";
  readonly type = "custom" as const;
  readonly renderingMode = "3d" as const;

  private map?: MapLibreMap;
  private camera = new THREE.Camera();
  private scene = new THREE.Scene();
  private escenaTerreno = new THREE.Scene();
  private proyeccionLocal = new THREE.Matrix4();
  private traslacionOrigen = new THREE.Matrix4();
  private renderer?: THREE.WebGLRenderer;
  private mesh?: THREE.Mesh;
  private material?: THREE.MeshLambertMaterial;
  private geometria?: THREE.BufferGeometry;
  private cajas?: Float32Array;
  private indiceEdificios?: IndiceEdificios;
  private elevacionTerreno?: (x: number, y: number) => number;
  private terrenoLimites?: LimitesTerreno;
  private terrenoVisible = false;
  private oclusionP0 = new THREE.Vector3();
  private oclusionP1 = new THREE.Vector3();
  private oclusionDir = new THREE.Vector3();
  private oclusionInversa = new THREE.Matrix4();
  private oclusionOrigen = new THREE.Vector3();
  private rayoOrigen: [number, number, number] = [0, 0, 0];
  private rayoDireccion: [number, number, number] = [0, 0, 0];
  private resaltadoMesh?: THREE.LineSegments;
  private materialResaltado?: THREE.LineBasicMaterial;
  private ambiente?: THREE.AmbientLight;
  private sol?: THREE.DirectionalLight;
  private relleno?: THREE.DirectionalLight;
  private tema: Tema = "claro";
  private terrenoMesh?: THREE.Mesh;
  private materialTerreno?: THREE.MeshBasicMaterial;
  private sombraTerrenoMesh?: THREE.Mesh;
  private materialSombraTerreno?: THREE.ShadowMaterial;
  private geometriaTerreno?: THREE.BufferGeometry;
  private rellenosMesh?: THREE.Mesh;
  private materialRellenos?: THREE.MeshBasicMaterial;
  private geometriaRellenos?: THREE.BufferGeometry;
  private lineasMesh?: THREE.LineSegments;
  private materialLineas?: THREE.LineBasicMaterial;
  private geometriaLineas?: THREE.BufferGeometry;
  private fantasmaRellenosMesh?: THREE.Mesh;
  private materialFantasmaRellenos?: THREE.MeshBasicMaterial;
  private geometriaFantasmaRellenos?: THREE.BufferGeometry;
  private fantasmaLineasMesh?: THREE.LineSegments;
  private materialFantasmaLineas?: THREE.LineBasicMaterial;
  private geometriaFantasmaLineas?: THREE.BufferGeometry;
  private transicionInicio = 0;
  private transicionDuracion = 0;
  private escalaTransicion = 1;
  private transicionActiva = false;
  private readonly animarAgua: boolean;
  private readonly uniformesAgua: UniformesAgua = {
    tiempo: { value: 0 },
    activo: { value: 0 },
  };
  private bucleAguaId?: number;
  private tiempoAgua = 0;
  private ultimoCuadroAgua = 0;
  private aguaAnimada = false;
  private hayAgua = false;
  private movimientoReducido = false;
  private mediaMovimiento?: MediaQueryList;
  alRenderizar?: (info: InfoCuadroEtiquetas) => void;
  alCambiarAguaAnimada?: (activa: boolean) => void;
  alFallarTextura?: (url: string) => void;
  alCargarTextura?: () => void;
  private texturaTerreno?: THREE.Texture;
  private texturaUrl?: string | null;
  private texturaToken = 0;
  private factorTerreno = 1;
  private origenMercator?: [number, number];
  private escalaMercator = 1;
  private versionSombra = 0;
  private radioSombra = 0;
  private moviendo = false;
  private controlSombra = new ControlSombra();
  private uniformesFachada = crearUniformesFachada();
  private readonly alIniciarMovimiento = () => {
    this.moviendo = true;
  };
  private readonly alTerminarMovimiento = () => {
    this.moviendo = false;
    this.map?.triggerRepaint();
  };
  private readonly alCambiarVisibilidadAgua = () => {
    if (!this.animarAgua) return;
    this.actualizarBucleAgua();
    if (this.debeAnimarAgua()) this.map?.triggerRepaint();
  };
  private readonly alCambiarPreferenciaMovimiento = () => {
    this.movimientoReducido = !!this.mediaMovimiento?.matches;
    this.actualizarBucleAgua();
    this.map?.triggerRepaint();
  };
  private readonly pasoBucleAgua = (ahora: number): void => {
    this.bucleAguaId = undefined;
    if (!this.debeAnimarAgua()) {
      this.actualizarBucleAgua();
      return;
    }
    if (!this.ultimoCuadroAgua) {
      this.ultimoCuadroAgua = ahora;
    } else if (ahora - this.ultimoCuadroAgua >= INTERVALO_AGUA_MS) {
      const delta = Math.min(0.25, (ahora - this.ultimoCuadroAgua) / 1000);
      this.ultimoCuadroAgua = ahora;
      this.tiempoAgua += delta;
      this.uniformesAgua.tiempo.value = this.tiempoAgua;
      this.map?.triggerRepaint();
    }
    if (this.debeAnimarAgua()) {
      this.bucleAguaId = window.requestAnimationFrame(this.pasoBucleAgua);
    } else {
      this.actualizarBucleAgua();
    }
  };

  constructor(opciones?: { animarAgua?: boolean }) {
    this.animarAgua = opciones?.animarAgua ?? false;
  }

  private debeAnimarAgua(): boolean {
    return (
      this.animarAgua &&
      this.hayAgua &&
      !this.movimientoReducido &&
      !!this.map &&
      typeof window !== "undefined" &&
      typeof document !== "undefined" &&
      !document.hidden
    );
  }

  private actualizarBucleAgua(): void {
    if (!this.animarAgua) return;
    this.uniformesAgua.activo.value =
      this.hayAgua && !this.movimientoReducido ? 1 : 0;
    if (this.debeAnimarAgua()) {
      if (!this.aguaAnimada) {
        this.aguaAnimada = true;
        this.alCambiarAguaAnimada?.(true);
      }
      if (this.bucleAguaId === undefined) {
        this.ultimoCuadroAgua = 0;
        this.bucleAguaId = window.requestAnimationFrame(this.pasoBucleAgua);
      }
    } else {
      this.detenerBucleAgua();
    }
  }

  private detenerBucleAgua(): void {
    if (this.bucleAguaId !== undefined) {
      window.cancelAnimationFrame(this.bucleAguaId);
      this.bucleAguaId = undefined;
    }
    if (this.aguaAnimada) {
      this.aguaAnimada = false;
      this.alCambiarAguaAnimada?.(false);
    }
  }

  onAdd(map: MapLibreMap, gl: WebGL2RenderingContext): void {
    this.map = map;
    this.camera = new THREE.Camera();
    this.scene = new THREE.Scene();
    this.escenaTerreno = new THREE.Scene();
    this.controlSombra.reiniciar();
    this.radioSombra = 0;
    this.uniformesFachada = crearUniformesFachada();
    map.on("movestart", this.alIniciarMovimiento);
    map.on("moveend", this.alTerminarMovimiento);
    if (this.animarAgua && typeof window !== "undefined") {
      const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
      this.mediaMovimiento = media;
      this.movimientoReducido = !!media?.matches;
      media?.addEventListener("change", this.alCambiarPreferenciaMovimiento);
      document.addEventListener("visibilitychange", this.alCambiarVisibilidadAgua);
    }

    const ambiente = new THREE.AmbientLight(0xfff8ec, 1.15);
    this.ambiente = ambiente;
    const sol = new THREE.DirectionalLight(0xfff2db, 2.4);
    sol.castShadow = true;
    sol.shadow.mapSize.set(1024, 1024);
    sol.shadow.camera.near = 1;
    sol.shadow.camera.far = 9000;
    sol.shadow.bias = -0.0005;
    sol.shadow.normalBias = 0.8;
    this.sol = sol;
    const relleno = new THREE.DirectionalLight(0xffead2, 0.55);
    relleno.position.set(0.8, 0.8, 0.4);
    this.relleno = relleno;
    this.scene.add(ambiente, sol, sol.target, relleno);

    this.renderer = new THREE.WebGLRenderer({
      canvas: map.getCanvas(),
      context: gl as WebGLRenderingContext,
      antialias: true,
    });
    this.renderer.autoClear = false;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.versionSombra++;

    this.materialTerreno = new THREE.MeshBasicMaterial({
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.terrenoMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.materialTerreno);
    this.terrenoMesh.frustumCulled = false;
    this.terrenoMesh.visible = false;
    this.escenaTerreno.add(this.terrenoMesh);

    this.materialSombraTerreno = new THREE.ShadowMaterial({
      color: 0x22303a,
      opacity: 0.24,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.sombraTerrenoMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.materialSombraTerreno);
    this.sombraTerrenoMesh.frustumCulled = false;
    this.sombraTerrenoMesh.receiveShadow = true;
    this.sombraTerrenoMesh.visible = false;
    this.scene.add(this.sombraTerrenoMesh);

    this.material = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    mejorarFachadas(this.material, this.uniformesFachada);
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    // Oculto hasta tener geometría con normales: compilar el material con la geometría vacía
    // deja el programa en FLAT_SHADED (normales por derivadas) y produce ruido al extruir.
    this.mesh.visible = false;
    this.scene.add(this.mesh);
    const cajaBase = new THREE.BoxGeometry(1, 1, 1);
    this.materialResaltado = new THREE.LineBasicMaterial({
      color: 0xd8653a,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
    });
    this.resaltadoMesh = new THREE.LineSegments(
      new THREE.EdgesGeometry(cajaBase),
      this.materialResaltado,
    );
    cajaBase.dispose();
    this.resaltadoMesh.visible = false;
    this.resaltadoMesh.frustumCulled = false;
    this.resaltadoMesh.renderOrder = 3;
    this.mesh.add(this.resaltadoMesh);

    this.materialRellenos = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    if (this.animarAgua) {
      mejorarRellenosAgua(this.materialRellenos, this.uniformesAgua);
    }
    this.rellenosMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.materialRellenos);
    this.rellenosMesh.frustumCulled = false;
    this.rellenosMesh.visible = false;
    this.rellenosMesh.renderOrder = 1;
    this.scene.add(this.rellenosMesh);

    this.materialLineas = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    if (this.animarAgua) {
      mejorarLineasAgua(this.materialLineas, this.uniformesAgua);
    }
    this.lineasMesh = new THREE.LineSegments(new THREE.BufferGeometry(), this.materialLineas);
    this.lineasMesh.frustumCulled = false;
    this.lineasMesh.visible = false;
    this.lineasMesh.renderOrder = 2;
    this.scene.add(this.lineasMesh);

    this.materialFantasmaRellenos = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.fantasmaRellenosMesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      this.materialFantasmaRellenos,
    );
    this.fantasmaRellenosMesh.frustumCulled = false;
    this.fantasmaRellenosMesh.visible = false;
    this.fantasmaRellenosMesh.renderOrder = 0.5;
    this.scene.add(this.fantasmaRellenosMesh);

    this.materialFantasmaLineas = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.fantasmaLineasMesh = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      this.materialFantasmaLineas,
    );
    this.fantasmaLineasMesh.frustumCulled = false;
    this.fantasmaLineasMesh.visible = false;
    this.fantasmaLineasMesh.renderOrder = 2.4;
    this.scene.add(this.fantasmaLineasMesh);
    this.aplicarTema();
  }

  render(_gl: WebGL2RenderingContext, options: CustomRenderMethodInput): void {
    if (!this.renderer) return;
    // MapLibre 6: x/y mundo en píxeles globales (Mercator [0,1] × 512 × 2^zoom) y z en metros.
    if (this.origenMercator) {
      const worldSize = 512 * Math.pow(2, this.map ? this.map.getZoom() : 0);
      const escalaXY = this.escalaMercator * worldSize;
      const px = this.origenMercator[0] * worldSize;
      const py = this.origenMercator[1] * worldSize;
      if (this.transicionActiva) {
        const ahora = typeof performance !== "undefined" ? performance.now() : Date.now();
        const t = Math.min(1, Math.max(0, (ahora - this.transicionInicio) / this.transicionDuracion));
        const suavizado = 1 - Math.pow(1 - t, 3);
        this.escalaTransicion = 0.1 + 0.9 * suavizado;
        if (t >= 1) {
          this.escalaTransicion = 1;
          this.transicionActiva = false;
          this.versionSombra++;
        } else {
          this.map?.triggerRepaint();
        }
      }
      if (this.mesh) {
        this.mesh.position.set(0, 0, 0);
        this.mesh.scale.set(escalaXY, escalaXY, this.escalaTransicion);
        this.mesh.updateMatrixWorld(true);
      }
      if (this.terrenoMesh) {
        this.terrenoMesh.position.set(0, 0, 0);
        this.terrenoMesh.scale.set(escalaXY, escalaXY, this.factorTerreno);
        this.terrenoMesh.updateMatrixWorld(true);
      }
      if (this.sombraTerrenoMesh) {
        this.sombraTerrenoMesh.position.set(0, 0, 0);
        this.sombraTerrenoMesh.scale.set(escalaXY, escalaXY, this.factorTerreno);
        this.sombraTerrenoMesh.updateMatrixWorld(true);
      }
      for (const malla of [
        this.rellenosMesh,
        this.lineasMesh,
        this.fantasmaRellenosMesh,
        this.fantasmaLineasMesh,
      ]) {
        if (!malla) continue;
        malla.position.set(0, 0, 0);
        malla.scale.set(escalaXY, escalaXY, 1);
        malla.updateMatrixWorld(true);
      }
      this.actualizarSol(px, py, escalaXY);
      // Rebase en el origen local: evita traslaciones de millones de píxeles en
      // float32, que al mover/rotar la cámara hacían fallar la profundidad de techos.
      this.proyeccionLocal.fromArray(Array.from(options.modelViewProjectionMatrix));
      this.traslacionOrigen.makeTranslation(px, py, 0);
      this.proyeccionLocal.multiply(this.traslacionOrigen);
      this.camera.projectionMatrix.copy(this.proyeccionLocal);
    } else {
      this.camera.projectionMatrix.fromArray(Array.from(options.modelViewProjectionMatrix));
    }
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    this.renderer.resetState();
    // El terreno se dibuja aparte y se limpia su profundidad: comparte la matriz
    // lejana de MapLibre y, en pendientes, su profundidad podía tapar techos.
    this.renderer.render(this.escenaTerreno, this.camera);
    this.renderer.clearDepth();
    this.renderer.render(this.scene, this.camera);
    this.renderer.resetState();
    if (this.alRenderizar && this.origenMercator && this.map) {
      const worldSize = 512 * Math.pow(2, this.map.getZoom());
      this.alRenderizar({
        matrix: options.modelViewProjectionMatrix as unknown as ArrayLike<number>,
        worldSize,
        ancho: this.map.getContainer().clientWidth,
        alto: this.map.getContainer().clientHeight,
        zoom: this.map.getZoom(),
        bearing: this.map.getBearing(),
        origenMercator: this.origenMercator,
        escalaMercator: this.escalaMercator,
      });
    }
  }

  onRemove(): void {
    this.map?.off("movestart", this.alIniciarMovimiento);
    this.map?.off("moveend", this.alTerminarMovimiento);
    this.detenerBucleAgua();
    if (this.animarAgua) {
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", this.alCambiarVisibilidadAgua);
      }
      this.mediaMovimiento?.removeEventListener("change", this.alCambiarPreferenciaMovimiento);
      this.mediaMovimiento = undefined;
    }
    this.hayAgua = false;
    this.uniformesAgua.activo.value = 0;
    this.moviendo = false;
    this.controlSombra.reiniciar();
    this.texturaToken++;
    this.limpiarGeometria();
    this.limpiarTerreno();
    this.limpiarVectorial();
    this.limpiarFantasma();
    this.aplicarTexturaTerreno(null);
    this.material?.dispose();
    this.materialTerreno?.dispose();
    this.materialSombraTerreno?.dispose();
    this.materialRellenos?.dispose();
    this.materialLineas?.dispose();
    this.materialFantasmaRellenos?.dispose();
    this.materialFantasmaLineas?.dispose();
    this.materialResaltado?.dispose();
    this.resaltadoMesh?.geometry.dispose();
    this.renderer?.dispose();
    this.mesh = undefined;
    this.resaltadoMesh = undefined;
    this.materialResaltado = undefined;
    this.terrenoMesh = undefined;
    this.sombraTerrenoMesh = undefined;
    this.rellenosMesh = undefined;
    this.lineasMesh = undefined;
    this.fantasmaRellenosMesh = undefined;
    this.fantasmaLineasMesh = undefined;
    this.renderer = undefined;
    this.ambiente = undefined;
    this.sol = undefined;
    this.relleno = undefined;
    this.material = undefined;
    this.materialTerreno = undefined;
    this.materialSombraTerreno = undefined;
    this.materialRellenos = undefined;
    this.materialLineas = undefined;
    this.materialFantasmaRellenos = undefined;
    this.materialFantasmaLineas = undefined;
    this.transicionActiva = false;
    this.escalaTransicion = 1;
    this.alRenderizar = undefined;
    this.alCambiarAguaAnimada = undefined;
    this.alFallarTextura = undefined;
    this.alCargarTextura = undefined;
    this.origenMercator = undefined;
    this.indiceEdificios = undefined;
    this.elevacionTerreno = undefined;
    this.terrenoLimites = undefined;
    this.terrenoVisible = false;
    this.map = undefined;
  }

  setTema(tema: Tema): void {
    this.tema = tema;
    this.aplicarTema();
    this.map?.triggerRepaint();
  }

  private aplicarTema(): void {
    const oscuro = this.tema === "oscuro";
    if (this.ambiente) {
      this.ambiente.color.setHex(oscuro ? 0xd2c8b8 : 0xfff8ec);
      this.ambiente.intensity = oscuro ? 0.78 : 1.15;
    }
    if (this.sol) {
      this.sol.color.setHex(oscuro ? 0xf2cda0 : 0xfff2db);
      this.sol.intensity = oscuro ? 1.55 : 2.4;
    }
    if (this.relleno) {
      this.relleno.color.setHex(oscuro ? 0x8ea0b2 : 0xffead2);
      this.relleno.intensity = oscuro ? 0.48 : 0.55;
    }
    if (this.materialTerreno) {
      this.materialTerreno.color.setHex(oscuro ? 0x5c5349 : 0xffffff);
    }
    if (this.materialSombraTerreno) {
      this.materialSombraTerreno.color.setHex(oscuro ? 0x0a0806 : 0x22303a);
      this.materialSombraTerreno.opacity = oscuro ? 0.42 : 0.24;
    }
    if (this.materialResaltado) {
      this.materialResaltado.color.setHex(oscuro ? 0xe88a62 : 0xd8653a);
    }
    if (this.materialFantasmaRellenos) {
      this.materialFantasmaRellenos.color.setHex(oscuro ? 0xdb7c54 : 0xb5532f);
      this.materialFantasmaRellenos.opacity = oscuro ? 0.28 : 0.2;
    }
    if (this.materialFantasmaLineas) {
      this.materialFantasmaLineas.color.setHex(oscuro ? 0xf2a988 : 0x8f2f1f);
      this.materialFantasmaLineas.opacity = oscuro ? 0.85 : 0.72;
    }
  }

  setDatos(datos: DatosEdificios | null, animar = false): void {
    this.limpiarGeometria();
    if (!this.mesh) return;
    if (!datos) {
      this.mesh.visible = false;
      this.transicionActiva = false;
      this.escalaTransicion = 1;
      this.map?.triggerRepaint();
      return;
    }
    this.origenMercator = datos.origenMercator;
    this.escalaMercator = datos.escalaMercator;
    if (datos.cantidadManzanas === 0 || datos.positions.length === 0) {
      this.mesh.visible = false;
      this.transicionActiva = false;
      this.escalaTransicion = 1;
      this.map?.triggerRepaint();
      return;
    }
    const geometria = new THREE.BufferGeometry();
    geometria.setAttribute("position", new THREE.BufferAttribute(datos.positions, 3));
    geometria.setAttribute("normal", new THREE.BufferAttribute(datos.normals, 3));
    geometria.setAttribute("color", new THREE.BufferAttribute(datos.colors, 3));
    geometria.setAttribute("fachadas", new THREE.BufferAttribute(datos.fachadas, 3));
    geometria.computeBoundingSphere();
    this.geometria = geometria;
    this.cajas = datos.cajas;
    this.indiceEdificios = construirIndiceEdificios(datos.cajas) ?? undefined;
    this.uniformesFachada.uEpoca.value = estiloNumerico(datos.epoca);
    this.uniformesFachada.uAlturaPiso.value = Math.max(datos.alturaPiso, 0.001);
    this.mesh.geometry = geometria;
    this.mesh.visible = true;
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (animar && !reduceMotion) {
      this.transicionInicio =
        typeof performance !== "undefined" ? performance.now() : Date.now();
      this.transicionDuracion = 480;
      this.escalaTransicion = 0.1;
      this.transicionActiva = true;
    } else {
      this.escalaTransicion = 1;
      this.transicionActiva = false;
    }
    this.versionSombra++;
    this.map?.triggerRepaint();
  }

  setTerreno(datos: DatosTerreno | null): void {
    this.limpiarTerreno();
    if (!this.terrenoMesh) return;
    if (!datos) {
      this.terrenoMesh.visible = false;
      if (this.sombraTerrenoMesh) this.sombraTerrenoMesh.visible = false;
      this.map?.triggerRepaint();
      return;
    }
    this.origenMercator = datos.origenMercator;
    this.escalaMercator = datos.escalaMercator;
    const geometria = new THREE.BufferGeometry();
    geometria.setAttribute("position", new THREE.BufferAttribute(datos.positions, 3));
    geometria.setAttribute("uv", new THREE.BufferAttribute(datos.uvs, 2));
    geometria.setIndex(new THREE.BufferAttribute(datos.indices, 1));
    geometria.computeBoundingSphere();
    this.geometriaTerreno = geometria;
    this.terrenoMesh.geometry = geometria;
    if (this.sombraTerrenoMesh) this.sombraTerrenoMesh.geometry = geometria;
    this.map?.triggerRepaint();
  }

  setCapasVectoriales(datos: DatosCapasVectoriales | null): void {
    this.limpiarVectorial();
    this.hayAgua = false;
    if (!this.rellenosMesh || !this.lineasMesh || !datos) {
      this.actualizarBucleAgua();
      this.map?.triggerRepaint();
      return;
    }
    this.origenMercator = datos.origenMercator;
    this.escalaMercator = datos.escalaMercator;
    if (datos.rellenos) {
      const geometria = new THREE.BufferGeometry();
      geometria.setAttribute("position", new THREE.BufferAttribute(datos.rellenos.positions, 3));
      geometria.setAttribute("color", new THREE.BufferAttribute(datos.rellenos.colors, 3));
      if (datos.rellenos.agua) {
        geometria.setAttribute("aAgua", new THREE.BufferAttribute(datos.rellenos.agua, 1));
      }
      geometria.computeBoundingSphere();
      this.geometriaRellenos = geometria;
      this.rellenosMesh.geometry = geometria;
      this.rellenosMesh.visible = true;
    }
    if (datos.lineas) {
      const geometria = new THREE.BufferGeometry();
      geometria.setAttribute("position", new THREE.BufferAttribute(datos.lineas.positions, 3));
      geometria.setAttribute("color", new THREE.BufferAttribute(datos.lineas.colors, 3));
      if (datos.lineas.agua) {
        geometria.setAttribute("aAgua", new THREE.BufferAttribute(datos.lineas.agua, 1));
      }
      if (datos.lineas.flujo) {
        geometria.setAttribute("aFlujo", new THREE.BufferAttribute(datos.lineas.flujo, 1));
      }
      geometria.computeBoundingSphere();
      this.geometriaLineas = geometria;
      this.lineasMesh.geometry = geometria;
      this.lineasMesh.visible = true;
    }
    this.hayAgua = datos.tieneAgua;
    this.actualizarBucleAgua();
    this.map?.triggerRepaint();
  }

  setFantasma(datos: DatosCapasVectoriales | null): void {
    this.limpiarFantasma();
    if (!this.fantasmaRellenosMesh || !this.fantasmaLineasMesh || !datos) {
      this.map?.triggerRepaint();
      return;
    }
    this.origenMercator = datos.origenMercator;
    this.escalaMercator = datos.escalaMercator;
    if (datos.rellenos) {
      const geometria = new THREE.BufferGeometry();
      geometria.setAttribute("position", new THREE.BufferAttribute(datos.rellenos.positions, 3));
      geometria.setAttribute("color", new THREE.BufferAttribute(datos.rellenos.colors, 3));
      geometria.computeBoundingSphere();
      this.geometriaFantasmaRellenos = geometria;
      this.fantasmaRellenosMesh.geometry = geometria;
      this.fantasmaRellenosMesh.visible = true;
    }
    if (datos.lineas) {
      const geometria = new THREE.BufferGeometry();
      geometria.setAttribute("position", new THREE.BufferAttribute(datos.lineas.positions, 3));
      geometria.setAttribute("color", new THREE.BufferAttribute(datos.lineas.colors, 3));
      geometria.computeBoundingSphere();
      this.geometriaFantasmaLineas = geometria;
      this.fantasmaLineasMesh.geometry = geometria;
      this.fantasmaLineasMesh.visible = true;
    }
    this.map?.triggerRepaint();
  }

  setTerrenoVisible(visible: boolean, factor: number): void {
    this.factorTerreno = Number.isFinite(factor) ? Math.max(0, factor) : 1;
    this.terrenoVisible = visible && !!this.geometriaTerreno;
    if (this.terrenoMesh) {
      this.terrenoMesh.visible = this.terrenoVisible;
    }
    if (this.sombraTerrenoMesh) {
      this.sombraTerrenoMesh.visible = this.terrenoVisible;
    }
    this.versionSombra++;
    this.map?.triggerRepaint();
  }

  setTerrenoOclusion(
    elevacionLocal: ((x: number, y: number) => number) | null,
    limites: LimitesTerreno | null = null,
  ): void {
    this.elevacionTerreno = elevacionLocal ?? undefined;
    this.terrenoLimites = limites ?? undefined;
  }

  private prepararRayosLocales(): void {
    if (!this.mesh) return;
    this.mesh.updateMatrixWorld(true);
    this.oclusionInversa.copy(this.mesh.matrixWorld).invert();
  }

  private rayoLocalEnPixel(px: number, py: number, ancho: number, alto: number): boolean {
    if (!this.mesh || ancho <= 0 || alto <= 0) return false;
    const ndcX = (px / ancho) * 2 - 1;
    const ndcY = -(py / alto) * 2 + 1;
    const p0 = this.oclusionP0.set(ndcX, ndcY, -1).unproject(this.camera);
    const p1 = this.oclusionP1.set(ndcX, ndcY, 1).unproject(this.camera);
    this.oclusionDir.copy(p1).sub(p0).normalize();
    const origen = this.oclusionOrigen.copy(p0).applyMatrix4(this.oclusionInversa);
    this.oclusionDir.transformDirection(this.oclusionInversa);
    this.rayoOrigen[0] = origen.x;
    this.rayoOrigen[1] = origen.y;
    this.rayoOrigen[2] = origen.z;
    this.rayoDireccion[0] = this.oclusionDir.x;
    this.rayoDireccion[1] = this.oclusionDir.y;
    this.rayoDireccion[2] = this.oclusionDir.z;
    return true;
  }

  estaOcluidaEtiqueta(
    localX: number,
    localY: number,
    localZ: number,
    px: number,
    py: number,
    ancho: number,
    alto: number,
  ): boolean {
    if (!this.map || !this.mesh || ancho <= 0 || alto <= 0) return false;
    if (this.map.getPitch() <= 1) return false;
    const tieneEdificios = !!this.indiceEdificios;
    const tieneTerreno = this.terrenoVisible && !!this.elevacionTerreno;
    if (!tieneEdificios && !tieneTerreno) return false;

    this.prepararRayosLocales();
    if (!this.rayoLocalEnPixel(px, py, ancho, alto)) return false;
    const [ox, oy, oz] = this.rayoOrigen;
    const [dx, dy, dz] = this.rayoDireccion;
    const tEtiqueta =
      (localX - ox) * dx +
      (localY - oy) * dy +
      (localZ - oz) * dz;
    if (!(tEtiqueta > 0.5)) return false;
    if (
      tieneEdificios &&
      edificioDelante(this.indiceEdificios!, this.rayoOrigen, this.rayoDireccion, tEtiqueta)
    ) {
      return true;
    }
    if (
      tieneTerreno &&
      terrenoOcluye(
        this.rayoOrigen,
        this.rayoDireccion,
        tEtiqueta,
        this.elevacionTerreno!,
      )
    ) {
      return true;
    }
    return false;
  }

  setTexturaTerreno(url: string | null): void {
    if (url === this.texturaUrl) return;
    this.texturaUrl = url;
    const token = ++this.texturaToken;
    if (!url) {
      this.aplicarTexturaTerreno(null);
      return;
    }
    const destino = url;
    new THREE.TextureLoader().load(
      destino,
      (textura) => {
        if (token !== this.texturaToken) {
          textura.dispose();
          return;
        }
        textura.colorSpace = THREE.SRGBColorSpace;
        this.aplicarTexturaTerreno(textura);
        this.alCargarTextura?.();
      },
      undefined,
      () => {
        if (token !== this.texturaToken) return;
        this.texturaUrl = undefined;
        this.aplicarTexturaTerreno(null);
        this.setTerrenoVisible(false, this.factorTerreno);
        this.alFallarTextura?.(destino);
      },
    );
  }

  private aplicarTexturaTerreno(textura: THREE.Texture | null): void {
    if (this.materialTerreno) {
      this.materialTerreno.map = textura;
      this.materialTerreno.needsUpdate = true;
    }
    this.texturaTerreno?.dispose();
    this.texturaTerreno = textura ?? undefined;
    this.map?.triggerRepaint();
  }

  private limpiarGeometria(): void {
    if (!this.mesh) return;
    this.setResaltado(null);
    if (this.geometria) {
      this.geometria.dispose();
      this.geometria = undefined;
    }
    this.cajas = undefined;
    this.indiceEdificios = undefined;
    this.versionSombra++;
    this.mesh.geometry = new THREE.BufferGeometry();
  }

  setResaltado(indice: number | null): void {
    const mesh = this.resaltadoMesh;
    if (!mesh) return;
    if (indice === null || !this.cajas || indice < 0 || indice * 6 + 5 >= this.cajas.length) {
      mesh.visible = false;
      this.map?.triggerRepaint();
      return;
    }
    const i = indice * 6;
    const c = this.cajas;
    mesh.position.set((c[i] + c[i + 3]) / 2, (c[i + 1] + c[i + 4]) / 2, (c[i + 2] + c[i + 5]) / 2);
    mesh.scale.set(
      Math.max(0.05, c[i + 3] - c[i]),
      Math.max(0.05, c[i + 4] - c[i + 1]),
      Math.max(0.05, c[i + 5] - c[i + 2]),
    );
    mesh.visible = true;
    this.map?.triggerRepaint();
  }

  private limpiarTerreno(): void {
    if (!this.terrenoMesh) return;
    if (this.geometriaTerreno) {
      this.geometriaTerreno.dispose();
      this.geometriaTerreno = undefined;
    }
    this.terrenoMesh.geometry = new THREE.BufferGeometry();
    if (this.sombraTerrenoMesh) {
      this.sombraTerrenoMesh.geometry = new THREE.BufferGeometry();
    }
    this.versionSombra++;
  }

  private actualizarSol(px: number, py: number, escalaXY: number): void {
    const sol = this.sol;
    if (!sol) return;
    const contenedor = this.map?.getContainer();
    const ancho = contenedor?.clientWidth || 1200;
    const alto = contenedor?.clientHeight || 800;
    const radio = Math.max(700, Math.max(ancho, alto) * 0.9);
    const direccion = new THREE.Vector3(-0.55 * escalaXY, -0.55 * escalaXY, 0.63);
    if (direccion.lengthSq() < 1e-12) direccion.set(0, 0, 1);
    direccion.normalize();
    const centro = cuantizarCentroLuz(
      { x: px, y: py, z: 30 },
      { x: direccion.x, y: direccion.y, z: direccion.z },
      radio * 2,
      1024,
    );
    sol.target.position.set(centro.x - px, centro.y - py, centro.z);
    sol.position.copy(sol.target.position).addScaledVector(direccion, 3500);
    if (Math.abs(radio - this.radioSombra) > 0.5) {
      const camara = sol.shadow.camera as THREE.OrthographicCamera;
      camara.left = -radio;
      camara.right = radio;
      camara.top = radio;
      camara.bottom = -radio;
      camara.updateProjectionMatrix();
      this.radioSombra = radio;
    }
    sol.target.updateMatrixWorld();
    const lugar = `${centro.x.toFixed(2)}|${centro.y.toFixed(2)}|${centro.z.toFixed(2)}|${direccion.x.toFixed(5)}|${direccion.y.toFixed(5)}|${direccion.z.toFixed(5)}|${radio.toFixed(0)}`;
    const ahora = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (
      this.controlSombra.debeActualizar(
        lugar,
        String(this.versionSombra),
        ahora,
        this.moviendo,
      )
    ) {
      if (this.renderer) this.renderer.shadowMap.needsUpdate = true;
    }
  }

  private limpiarVectorial(): void {
    if (this.rellenosMesh) {
      if (this.geometriaRellenos) {
        this.geometriaRellenos.dispose();
        this.geometriaRellenos = undefined;
      }
      this.rellenosMesh.geometry = new THREE.BufferGeometry();
      this.rellenosMesh.visible = false;
    }
    if (this.lineasMesh) {
      if (this.geometriaLineas) {
        this.geometriaLineas.dispose();
        this.geometriaLineas = undefined;
      }
      this.lineasMesh.geometry = new THREE.BufferGeometry();
      this.lineasMesh.visible = false;
    }
  }

  private limpiarFantasma(): void {
    if (this.fantasmaRellenosMesh) {
      if (this.geometriaFantasmaRellenos) {
        this.geometriaFantasmaRellenos.dispose();
        this.geometriaFantasmaRellenos = undefined;
      }
      this.fantasmaRellenosMesh.geometry = new THREE.BufferGeometry();
      this.fantasmaRellenosMesh.visible = false;
    }
    if (this.fantasmaLineasMesh) {
      if (this.geometriaFantasmaLineas) {
        this.geometriaFantasmaLineas.dispose();
        this.geometriaFantasmaLineas = undefined;
      }
      this.fantasmaLineasMesh.geometry = new THREE.BufferGeometry();
      this.fantasmaLineasMesh.visible = false;
    }
  }

  tieneMalla(): boolean {
    return !!this.mesh && !!this.geometria && this.mesh.visible;
  }

  seleccionar(px: number, py: number, ancho: number, alto: number): number | null {
    if (!this.mesh || !this.tieneMalla() || ancho <= 0 || alto <= 0) return null;
    if (!this.indiceEdificios) return null;
    this.prepararRayosLocales();
    if (!this.rayoLocalEnPixel(px, py, ancho, alto)) return null;
    return edificioMasCercano(this.indiceEdificios, this.rayoOrigen, this.rayoDireccion);
  }

  intersectar(px: number, py: number, ancho: number, alto: number): boolean {
    return this.seleccionar(px, py, ancho, alto) !== null;
  }
}
