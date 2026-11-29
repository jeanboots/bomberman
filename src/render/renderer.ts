// Couche de rendu — Three.js est autorisé UNIQUEMENT ici (convention projet).

import * as THREE from "three";

// Grille 12x10 : la grille du jeu fait 12 colonnes x 10 lignes, 1 unité par case.
export const GRID_COLS = 12;
export const GRID_ROWS = 10;

export class Renderer {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.OrthographicCamera;
  private readonly renderer: THREE.WebGLRenderer;

  constructor(target: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(target.clientWidth || window.innerWidth, target.clientHeight || window.innerHeight);
    this.renderer.setPixelRatio(window.devicePixelRatio);
    target.appendChild(this.renderer.domElement);

    // Caméra orthographique top-down, centrée au-dessus de la grille.
    const width = target.clientWidth || window.innerWidth;
    const height = target.clientHeight || window.innerHeight;
    const aspect = width / height;
    const viewHeight = GRID_ROWS + 2;
    const viewWidth = Math.max(GRID_COLS + 2, viewHeight * aspect);
    this.camera = new THREE.OrthographicCamera(
      -viewWidth / 2,
      viewWidth / 2,
      viewHeight / 2,
      -viewHeight / 2,
      0.1,
      100,
    );
    this.camera.position.set(0, 50, 0);
    this.camera.lookAt(0, 0, 0);

    this.scene.background = new THREE.Color(0x1a1a2e);

    const light = new THREE.DirectionalLight(0xffffff, 1.2);
    light.position.set(0, 50, 0);
    this.scene.add(light);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.6));

    this.buildFloor();
    this.buildGrid();
  }

  // Sol coloré sous la grille (un peu plus grand que la grille).
  private buildFloor(): void {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(GRID_COLS + 1, GRID_ROWS + 1),
      new THREE.MeshLambertMaterial({ color: 0x2d5a3d }),
    );
    floor.rotation.x = -Math.PI / 2; // plane le dans le plan XY vu de dessus
    floor.position.y = -0.01;
    this.scene.add(floor);
  }

  // Grille visible : lignes custom alignées sur les bords des cases (12x10).
  private buildGrid(): void {
    const points: THREE.Vector3[] = [];
    for (let c = 0; c <= GRID_COLS; c++) {
      points.push(new THREE.Vector3(-GRID_COLS / 2 + c, 0, -GRID_ROWS / 2));
      points.push(new THREE.Vector3(-GRID_COLS / 2 + c, 0, GRID_ROWS / 2));
    }
    for (let r = 0; r <= GRID_ROWS; r++) {
      points.push(new THREE.Vector3(-GRID_COLS / 2, 0, -GRID_ROWS / 2 + r));
      points.push(new THREE.Vector3(GRID_COLS / 2, 0, -GRID_ROWS / 2 + r));
    }
    const grid = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: 0x9fd6a8, transparent: true, opacity: 0.5 }),
    );
    this.scene.add(grid);
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  resize(width: number, height: number): void {
    const aspect = width / height;
    const viewHeight = GRID_ROWS + 2;
    const viewWidth = Math.max(GRID_COLS + 2, viewHeight * aspect);
    this.camera.left = -viewWidth / 2;
    this.camera.right = viewWidth / 2;
    this.camera.top = viewHeight / 2;
    this.camera.bottom = -viewHeight / 2;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  dispose(): void {
    this.renderer.dispose();
  }
}
