import type { CustomLayerInterface, CustomRenderMethodInput, Map as MapLibreMap } from "maplibre-gl";
import * as THREE from "three";
import type { DatosPrisma } from "./prismas";

export class CapaManzanas3D implements CustomLayerInterface {
  readonly id = "manzanas-3d";
  readonly type = "custom" as const;
  readonly renderingMode = "3d" as const;

  private map?: MapLibreMap;
  private camera = new THREE.Camera();
  private scene = new THREE.Scene();
  private renderer?: THREE.WebGLRenderer;
  private mesh?: THREE.Mesh;
  private material?: THREE.MeshLambertMaterial;
  private geometria?: THREE.BufferGeometry;
  private origenMercator?: [number, number];
  private escalaMercator = 1;

  onAdd(map: MapLibreMap, gl: WebGL2RenderingContext): void {
    this.map = map;
    this.camera = new THREE.Camera();
    this.scene = new THREE.Scene();

    const ambiente = new THREE.AmbientLight(0xffffff, 1.4);
    const sol = new THREE.DirectionalLight(0xffffff, 2.4);
    sol.position.set(-0.6, -0.8, 1.2);
    const relleno = new THREE.DirectionalLight(0xfff1df, 0.7);
    relleno.position.set(0.8, 0.8, 0.4);
    this.scene.add(ambiente, sol, relleno);

    this.renderer = new THREE.WebGLRenderer({
      canvas: map.getCanvas(),
      context: gl as WebGLRenderingContext,
      antialias: true,
    });
    this.renderer.autoClear = false;
    this.material = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  render(_gl: WebGL2RenderingContext, options: CustomRenderMethodInput): void {
    if (!this.renderer) return;
    // MapLibre 6: x/y mundo en píxeles globales (Mercator [0,1] × 512 × 2^zoom) y z en metros.
    if (this.mesh && this.origenMercator) {
      const worldSize = 512 * Math.pow(2, this.map ? this.map.getZoom() : 0);
      const escalaXY = this.escalaMercator * worldSize;
      this.mesh.position.set(
        this.origenMercator[0] * worldSize,
        this.origenMercator[1] * worldSize,
        0,
      );
      this.mesh.scale.set(escalaXY, escalaXY, 1);
      this.mesh.updateMatrixWorld(true);
    }
    this.camera.projectionMatrix.fromArray(Array.from(options.modelViewProjectionMatrix));
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    this.renderer.resetState();
    this.renderer.render(this.scene, this.camera);
    this.renderer.resetState();
  }

  onRemove(): void {
    this.limpiarGeometria();
    this.material?.dispose();
    this.renderer?.dispose();
    this.mesh = undefined;
    this.renderer = undefined;
    this.material = undefined;
    this.origenMercator = undefined;
  }

  setDatos(datos: DatosPrisma | null): void {
    this.limpiarGeometria();
    if (!this.mesh) return;
    if (!datos || datos.cantidadManzanas === 0) {
      this.mesh.visible = false;
      this.map?.triggerRepaint();
      return;
    }
    const geometria = new THREE.BufferGeometry();
    geometria.setAttribute("position", new THREE.BufferAttribute(datos.positions, 3));
    geometria.setAttribute("normal", new THREE.BufferAttribute(datos.normals, 3));
    geometria.setAttribute("color", new THREE.BufferAttribute(datos.colors, 3));
    geometria.computeBoundingSphere();
    this.geometria = geometria;
    this.mesh.geometry = geometria;
    this.origenMercator = datos.origenMercator;
    this.escalaMercator = datos.escalaMercator;
    this.mesh.visible = true;
    this.map?.triggerRepaint();
  }

  private limpiarGeometria(): void {
    if (!this.mesh) return;
    if (this.geometria) {
      this.geometria.dispose();
      this.geometria = undefined;
    }
    this.mesh.geometry = new THREE.BufferGeometry();
  }

  tieneMalla(): boolean {
    return !!this.mesh && !!this.geometria && this.mesh.visible;
  }

  intersectar(px: number, py: number, ancho: number, alto: number): boolean {
    if (!this.mesh || !this.tieneMalla() || ancho <= 0 || alto <= 0) return false;
    const ndcX = (px / ancho) * 2 - 1;
    const ndcY = -(py / alto) * 2 + 1;
    const p0 = new THREE.Vector3(ndcX, ndcY, -1).unproject(this.camera);
    const p1 = new THREE.Vector3(ndcX, ndcY, 1).unproject(this.camera);
    const raycaster = new THREE.Raycaster();
    raycaster.ray.origin.copy(p0);
    raycaster.ray.direction.copy(p1).sub(p0).normalize();
    this.mesh.updateMatrixWorld(true);
    return raycaster.intersectObject(this.mesh, false).length > 0;
  }
}
