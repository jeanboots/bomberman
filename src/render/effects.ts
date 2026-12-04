import * as THREE from 'three';
import { MAX_PARTICLES } from '../systems/effects';
import type { Particle } from '../systems/effects';

/** Hauteur des particules au-dessus du sol (au-dessus des flammes, pas de z-fighting). */
const PARTICLE_Y = 0.3;

/**
 * Shader des particules : sprite circulaire doux, taille et alpha par
 * particule (non disponibles dans `PointsMaterial`). En caméra orthographique
 * le `gl_PointSize` est constant quelle que soit la profondeur — exactement ce
 * qu'on veut en vue de dessus ; `uPixelScale` ramène les tailles CSS en pixels
 * device (le renderer travaille à `devicePixelRatio`).
 */
const VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  uniform float uPixelScale;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    gl_PointSize = aSize * uPixelScale;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision mediump float;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float d2 = dot(c, c);
    if (d2 > 0.25) discard; // sprite circulaire
    float soft = smoothstep(0.25, 0.05, d2); // bord adouci
    gl_FragColor = vec4(vColor, vAlpha * soft);
  }
`;

/**
 * Rendu des particules (BM-16) — Three.js uniquement dans cette couche.
 * Un seul `THREE.Points` avec buffers préalloués (`MAX_PARTICLES`) : chaque
 * frame on y copie les particules actives du système, sans allocation.
 */
export class EffectsView {
  readonly group = new THREE.Group();

  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly points: THREE.Points;

  constructor() {
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES * 3), 3));
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES * 3), 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES), 1));
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES), 1));

    this.material = new THREE.ShaderMaterial({
      uniforms: { uPixelScale: { value: window.devicePixelRatio } },
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    // Les positions évoluent chaque frame : pas de culling par bounding sphere.
    this.points.frustumCulled = false;
    // Dessinées après les flammes (transparentes, renderOrder 0).
    this.points.renderOrder = 2;
    this.group.add(this.points);
  }

  /** Synchronise le buffer de points avec les particules actives (à appeler chaque frame). */
  sync(particles: readonly Particle[]): void {
    const positions = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colors = this.geometry.getAttribute('aColor') as THREE.BufferAttribute;
    const sizes = this.geometry.getAttribute('aSize') as THREE.BufferAttribute;
    const alphas = this.geometry.getAttribute('aAlpha') as THREE.BufferAttribute;

    const posArr = positions.array as Float32Array;
    const colArr = colors.array as Float32Array;
    const sizeArr = sizes.array as Float32Array;
    const alphaArr = alphas.array as Float32Array;

    const count = Math.min(particles.length, MAX_PARTICLES);
    for (let i = 0; i < count; i++) {
      const p = particles[i];
      const lifeT = 1 - p.life / p.maxLife; // 0 à la naissance → 1 à la mort
      const fade = 1 - lifeT;
      // Apparition franche (pas de "pop") puis fondu linéaire.
      const appear = Math.min(1, lifeT * 8);

      const i3 = i * 3;
      posArr[i3] = p.x;
      posArr[i3 + 1] = PARTICLE_Y;
      posArr[i3 + 2] = p.z;
      colArr[i3] = p.r;
      colArr[i3 + 1] = p.g;
      colArr[i3 + 2] = p.b;
      // Les étincelles rétrécissent en mourant (→ moitié de la taille initiale).
      sizeArr[i] = p.size * (1 - 0.5 * lifeT);
      alphaArr[i] = fade * appear;
    }

    this.geometry.setDrawRange(0, count);
    positions.needsUpdate = true;
    colors.needsUpdate = true;
    sizes.needsUpdate = true;
    alphas.needsUpdate = true;
  }

  /** Libère les buffers et le matériau. */
  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
