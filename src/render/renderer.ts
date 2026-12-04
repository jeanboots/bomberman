import * as THREE from 'three';
import { CELL_SIZE, GRID_HEIGHT, GRID_WIDTH } from '../game/config';

const WORLD_WIDTH = GRID_WIDTH * CELL_SIZE;
const WORLD_HEIGHT = GRID_HEIGHT * CELL_SIZE;
const VIEW_MARGIN = 1;

/** Couleur du sol (vert classique Bomberman). */
const FLOOR_COLOR = 0x74c365;
/** Couleur des lignes de grille. */
const GRID_LINE_COLOR = 0x2f6b33;

/**
 * Construit les lignes d'une grille 12x10 dans le plan XZ (lignes custom :
 * GridHelper ne gère que les carrés).
 */
function createGridLines(): THREE.LineSegments {
  const positions: number[] = [];
  const y = 0.01; // léger décalage pour éviter le z-fighting avec le sol

  // Lignes verticales (le long de Z) aux bords de colonnes.
  for (let col = 0; col <= GRID_WIDTH; col++) {
    const x = -WORLD_WIDTH / 2 + col * CELL_SIZE;
    positions.push(x, y, -WORLD_HEIGHT / 2, x, y, WORLD_HEIGHT / 2);
  }
  // Lignes horizontales (le long de X) aux bords de lignes.
  for (let row = 0; row <= GRID_HEIGHT; row++) {
    const z = -WORLD_HEIGHT / 2 + row * CELL_SIZE;
    positions.push(-WORLD_WIDTH / 2, y, z, WORLD_WIDTH / 2, y, z);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const material = new THREE.LineBasicMaterial({ color: GRID_LINE_COLOR });
  return new THREE.LineSegments(geometry, material);
}

/**
 * Couche de rendu Three.js — seul endroit du projet où `three` est importé.
 * Caméra orthographique top-down positionnée au-dessus de la grille.
 */
export class GameRenderer {
  readonly scene: THREE.Scene;
  readonly camera: THREE.OrthographicCamera;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly disposables: Array<{ dispose(): void }> = [];

  constructor(container: HTMLElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1e222b);

    // Caméra orthographique vue de dessus. up ≠ direction du regard (sinon
    // lookAt est dégénéré) : avec up = (0,0,-1), la ligne 0 de la grille
    // apparaît en haut de l'écran.
    this.camera = new THREE.OrthographicCamera(
      -WORLD_WIDTH / 2 - VIEW_MARGIN,
      WORLD_WIDTH / 2 + VIEW_MARGIN,
      WORLD_HEIGHT / 2 + VIEW_MARGIN,
      -WORLD_HEIGHT / 2 - VIEW_MARGIN,
      0.1,
      100,
    );
    this.camera.position.set(0, 10, 0);
    this.camera.up.set(0, 0, -1);
    this.camera.lookAt(0, 0, 0);

    // Éclairage (BM-16) : lumière ambiante pour le fond + directionnelle
    // inclinée pour donner du relief aux entités (capsules, sphères, items).
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    this.scene.add(ambientLight);
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.6);
    directionalLight.position.set(12, 24, -10);
    this.scene.add(directionalLight);
    this.disposables.push(ambientLight, directionalLight);

    // Sol coloré (éclairé : les tuiles posées dessus partagent le même rendu).
    const floorGeometry = new THREE.PlaneGeometry(WORLD_WIDTH, WORLD_HEIGHT);
    const floorMaterial = new THREE.MeshLambertMaterial({ color: FLOOR_COLOR });
    const floor = new THREE.Mesh(floorGeometry, floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);
    this.disposables.push(floorGeometry, floorMaterial);

    // Grille visible.
    const grid = createGridLines();
    this.scene.add(grid);
    this.disposables.push(grid.geometry);
    if (Array.isArray(grid.material)) {
      for (const material of grid.material) this.disposables.push(material);
    } else {
      this.disposables.push(grid.material);
    }

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    container.appendChild(this.renderer.domElement);
    this.resize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
  }

  /**
   * Ajoute un objet à la scène et enregistre ses géométries/matériaux pour le
   * `dispose()`. À utiliser pour les objets créés hors de ce renderer
   * (niveau, entités…).
   */
  addObject(object: THREE.Object3D): void {
    this.scene.add(object);
    object.traverse((child) => {
      if (
        child instanceof THREE.Mesh ||
        child instanceof THREE.LineSegments ||
        child instanceof THREE.Points
      ) {
        this.disposables.push(child.geometry);
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        for (const material of materials) this.disposables.push(material);
      }
    });
  }

  /**
   * Décale la caméra pour le screen shake (BM-16) — `(0, 0)` = pas de
   * tremblement. La caméra orthographique regarde l'origine : la déplacer dans
   * le plan XZ décale toute l'image, d'où l'effet de secousse.
   */
  setCameraShake(x: number, z: number): void {
    this.camera.position.x = x;
    this.camera.position.z = z;
  }

  /** Ajuste le viewport et le frustum de la caméra (la grille reste centrée). */
  resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.renderer.setSize(width, height);

    const baseW = WORLD_WIDTH + VIEW_MARGIN * 2;
    const baseH = WORLD_HEIGHT + VIEW_MARGIN * 2;
    const aspect = width / height;
    const worldAspect = baseW / baseH;

    // Étend le frustum sur l'axe libre pour toujours voir toute la grille.
    const viewW = aspect > worldAspect ? baseH * aspect : baseW;
    const viewH = aspect > worldAspect ? baseH : baseW / aspect;

    this.camera.left = -viewW / 2;
    this.camera.right = viewW / 2;
    this.camera.top = viewH / 2;
    this.camera.bottom = -viewH / 2;
    this.camera.updateProjectionMatrix();
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    for (const item of this.disposables) item.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
