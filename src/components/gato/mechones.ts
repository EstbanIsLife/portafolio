import * as THREE from "three";
import { LUCES, ruido } from "./pelaje";
import { glslSombra } from "./sombra";
import { glslVelo } from "./velo";

/**
 * Pelos largos sueltos de la cabeza, uno por uno: los de adentro de las orejas
 * y las carrilleras, que tapan la unión con el cuello. Cada pelo es una cinta que
 * siempre da la cara a la cámara y se afina hacia la punta.
 */
const vertexShader = /* glsl */ `
  attribute vec3 aRumbo;
  attribute vec3 aTinte;
  attribute vec2 aHebra; // lado, avance
  attribute vec3 aPiel; // hacia dónde mira la piel de la que nace
  uniform float uTiempo;
  uniform float uAlto; // del lienzo, en píxeles
  uniform vec3 uLuzDir[3];
  uniform vec3 uPuntoSitio[3];
  uniform vec3 uPuntoColor[3];
  #define MUESTRAS 4
  ${glslSombra}
  varying vec3 vTinte;
  varying vec3 vFibra;
  varying vec3 vMira;
  varying vec3 vPiel;
  varying vec3 vPuntos;
  varying float vAvance;
  varying float vTapada;
  varying float vLado; // píxeles desde el centro de la hebra
  varying float vRadio; // medio grosor de la hebra, en píxeles
  void main() {
    vec3 p = position;
    p.x += sin(uTiempo * 1.7 + position.y * 9.0 + position.z * 5.0) * 0.005 * aHebra.y * aHebra.y;
    vec4 mundo = modelMatrix * vec4(p, 1.0);
    vFibra = normalize(mat3(modelMatrix) * aRumbo);
    vMira = cameraPosition - mundo.xyz;
    vTinte = aTinte;
    vAvance = aHebra.y;
    vPiel = normalize(mat3(modelMatrix) * aPiel);
    // La sombra de la cabeza se queda en la raíz: las puntas se igualan con el pelo de abajo
    vTapada = tapada(mundo.xyz + vPiel * 0.04, 0.018, 0.004, 0.0) * 0.8 * (1.0 - smoothstep(0.1, 0.9, aHebra.y));
    vPuntos = vec3(0.0);
    for (int i = 0; i < 3; i++) {
      vec3 l = uPuntoSitio[i] - mundo.xyz;
      float d2 = dot(l, l);
      vPuntos += uPuntoColor[i] * clamp(dot(vPiel, l * inversesqrt(d2)) * 0.8 + 0.2, 0.0, 1.0) / (0.25 + d2);
    }
    // Una hebra más fina que un píxel se dibuja de un píxel y más transparente: no se corta.
    float pixel = 2.0 * (viewMatrix * mundo).z * -1.0 / (projectionMatrix[1][1] * uAlto);
    vRadio = 0.0014 * (1.0 - 0.9 * aHebra.y) / pixel;
    float medio = max(vRadio, 0.5) + 0.5;
    vLado = aHebra.x * medio;
    mundo.xyz += normalize(cross(vFibra, vMira)) * vLado * pixel;
    gl_Position = projectionMatrix * viewMatrix * mundo;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uLuzDir[3];
  uniform vec3 uLuzColor[3];
  uniform float uAmbiente;
  ${glslVelo}
  varying vec3 vTinte;
  varying vec3 vFibra;
  varying vec3 vMira;
  varying vec3 vPiel;
  varying vec3 vPuntos;
  varying float vAvance;
  varying float vTapada;
  varying float vLado;
  varying float vRadio;
  void main() {
    vec3 T = normalize(vFibra);
    vec3 V = normalize(vMira);
    vec3 N = normalize(vPiel);
    vec3 tinte = mix(vTinte, vec3(0.03, 0.07, 0.18), descubrir(0.0).x);
    vec3 luz = tinte * vec3(0.23, 0.2, 0.22) * (0.6 + 0.4 * N.y) * uAmbiente;
    for (int i = 0; i < 3; i++) {
      vec3 L = uLuzDir[i];
      float TL = dot(T, L);
      float TH = dot(T, normalize(L + V));
      float NL = dot(N, L);
      float llega = i == 0
        ? smoothstep(-0.3, 0.9, NL) * (1.0 - 0.82 * vTapada)
        : 0.25 * smoothstep(0.12, 1.0, NL);
      luz += uLuzColor[i] * llega * (tinte * sqrt(max(0.0, 1.0 - TL * TL)) + pow(sqrt(max(0.0, 1.0 - TH * TH)), 40.0) * 0.04);
    }
    luz += tinte * vPuntos;
    // Nace y termina difuminada, para que se funda con el pelo de abajo
    float cubre = clamp(max(vRadio, 0.5) + 0.5 - abs(vLado), 0.0, 1.0) * min(1.0, vRadio * 2.0);
    cubre *= smoothstep(0.0, 0.45, vAvance) * smoothstep(1.0, 0.5, vAvance);
    gl_FragColor = vec4(luz * mix(0.75, 1.0, vAvance), cubre);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const TRAMOS = 8;
const BLANCO = new THREE.Color(0.9, 0.87, 0.83);
const NARANJA = new THREE.Color(0.7, 0.39, 0.17);

export function crearMechones(
  cabeza: THREE.BufferGeometry,
  uTiempo: { value: number },
  luces: Record<string, { value: unknown }>,
) {
  const { position, normal, _piel, _mancha } = cabeza.attributes;
  // Azar fijo: el gato es el mismo en cada visita.
  let semilla = 7;
  const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;

  const sitios = { oreja: [] as number[], carrillo: [] as number[] };
  for (let i = 0; i < position.count; i++) {
    const [x, y] = [Math.abs(position.getX(i)), position.getY(i)];
    if (_piel.getX(i) > 0.35 && y < 0.56 && x < 0.19) sitios.oreja.push(i);
    else if (y > 0.06 && y < 0.22 && x > 0.17) sitios.carrillo.push(i);
  }

  const puntos: number[] = [];
  const rumbos: number[] = [];
  const tintes: number[] = [];
  const hebras: number[] = [];
  const pieles: number[] = [];
  const indices: number[] = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const sale = new THREE.Vector3();
  const cae = new THREE.Vector3();
  const c = new THREE.Vector3();
  const rumbo = new THREE.Vector3();
  const tinte = new THREE.Color();

  const sembrar = (
    lista: number[],
    cuantos: number,
    largo: [number, number],
    dirigir: (p: THREE.Vector3) => void,
    color?: THREE.Color,
  ) => {
    for (let k = 0; k < cuantos && lista.length; k++) {
      const i = lista[Math.floor(azar() * lista.length)];
      p.fromBufferAttribute(position, i);
      n.fromBufferAttribute(normal, i);
      p.x += (azar() - 0.5) * 0.014;
      p.y += (azar() - 0.5) * 0.014;
      const l = largo[0] + (largo[1] - largo[0]) * azar();
      dirigir(p);
      // Los vecinos se juntan en mechones; cada hebra se aparta apenas un poco
      cae.x += (ruido(p.x * 24, p.y * 24, p.z * 24) - 0.5) * 0.9 + (azar() - 0.5) * 0.16;
      cae.y += (azar() - 0.5) * 0.12;
      cae.z += (ruido(p.x * 24 + 9, p.y * 24, p.z * 24) - 0.5) * 0.6 + (azar() - 0.5) * 0.16;
      cae.normalize();
      sale.copy(n).lerp(cae, 0.62).normalize();
      tinte.copy(color ?? (_mancha.getX(i) > 0.5 ? NARANJA : BLANCO)).multiplyScalar(0.86 + azar() * 0.2);
      const base = puntos.length / 3;
      for (let t = 0; t <= TRAMOS; t++) {
        const f = t / TRAMOS;
        c.copy(p).addScaledVector(sale, l * f * (1 - f * 0.5)).addScaledVector(cae, l * f * f * 0.5);
        rumbo.copy(sale).multiplyScalar(1 - f).addScaledVector(cae, f).normalize();
        for (const lado of [-1, 1]) {
          c.toArray(puntos, puntos.length);
          rumbo.toArray(rumbos, rumbos.length);
          tinte.toArray(tintes, tintes.length);
          n.toArray(pieles, pieles.length);
          hebras.push(lado, f);
        }
        if (t < TRAMOS) {
          const a = base + t * 2;
          indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
    }
  };

  // Del borde de adentro de la oreja hacia arriba, sin salirse de ella
  sembrar(sitios.oreja, 700, [0.05, 0.115], (q) => cae.set(Math.sign(q.x) * 0.3, 1, 0.12), BLANCO);
  sembrar(sitios.carrillo, 3200, [0.04, 0.1], (q) => cae.set(q.x * 2, -0.7, -0.25));

  const g = new THREE.BufferGeometry();
  const poner = (nombre: string, datos: number[], n: number) =>
    g.setAttribute(nombre, new THREE.Float32BufferAttribute(datos, n));
  poner("position", puntos, 3);
  poner("aRumbo", rumbos, 3);
  poner("aTinte", tintes, 3);
  poner("aHebra", hebras, 2);
  poner("aPiel", pieles, 3);
  g.setIndex(indices);
  const uAlto = { value: 1 };
  const malla = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      side: THREE.DoubleSide,
      uniforms: { ...LUCES, ...luces, uTiempo, uAlto },
      transparent: true,
      depthWrite: false,
    }),
  );
  malla.frustumCulled = false;
  malla.renderOrder = 1; // después de la pared, antes que los bigotes
  const medida = new THREE.Vector2();
  malla.onBeforeRender = (renderer) => {
    uAlto.value = renderer.getDrawingBufferSize(medida).y;
  };
  return malla;
}
