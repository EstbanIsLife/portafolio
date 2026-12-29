import * as THREE from "three";
import { GRABANDO } from "./grabado";
import { glslSombra } from "./sombra";
import type { Tajada } from "./foto";
import { glslVelo, VELO } from "./velo";

/**
 * Pelo por capas: la piel se dibuja varias veces, cada una un poco más afuera,
 * y en cada capa solo sobreviven los puntos donde hay un pelo. Juntas forman
 * mechones que se peinan y reciben la luz como fibras (Kajiya-Kay).
 */
export const LUCES = {
  ...VELO,
  /** Luz del ambiente: 0 = a oscuras, solo brillan los ojos (ver noche.ts). */
  uAmbiente: { value: 1 },
  uLuzDir: {
    value: [
      new THREE.Vector3(-2.2, 3.2, 4).normalize(),
      new THREE.Vector3(3.4, 2.2, -1.6).normalize(),
      new THREE.Vector3(-3.4, 2.4, -1.8).normalize(),
    ],
  },
  uLuzColor: {
    value: [
      new THREE.Color(1.32, 1.27, 1.21),
      new THREE.Color(1.7, 0.1, 0.06),
      new THREE.Color(0.9, 0.05, 0.03),
    ],
  },
};

const vertexShader = /* glsl */ `
  attribute float capa;
  attribute vec3 _peinado;
  attribute vec4 aPelo; // largo, piel, mancha, sombra
  attribute vec3 aRejilla;
  attribute vec4 aTrama; // mechón, raya, contorno oscuro, largo del mechón
  uniform float uCapas;
  uniform float uDesde; // primera capa de esta tajada (ver foto.ts)
  uniform float uAcostado; // 0 pelo suelto, 1 pegado a la piel como el de la cara
  uniform float uTiempo;
  #ifdef COLA
    attribute float _avance;
  #endif
  #ifdef HUESOS
    attribute vec4 aHueso;
    attribute vec4 aPeso;
    uniform mat4 uHuesos[HUESOS];
  #endif
  #ifdef SENTADO
    // La misma malla, amoldada a la pose sentada (0 de pie, 1 sentado)
    attribute vec3 _sentado;
    attribute vec3 _normal_sentado;
    attribute vec3 aPeinadoSentado;
    attribute vec3 _luz_sentado;
    uniform float uSentado;
  #endif
  #ifdef ZARPA
    // Sentado, la delantera derecha y los hombros se mueven aparte
    uniform vec3 uZarpa; // giro del hombro, giro de la muñeca, estirón
    uniform float uInclina;
    vec3 doblar(vec3 p, float a) {
      return vec3(p.x, p.y * cos(a) + p.z * sin(a), p.z * cos(a) - p.y * sin(a));
    }
  #endif
  #ifdef HEBRA
    // Un pelo de verdad: una cinta que nace de la piel y mira siempre a la cámara
    attribute vec2 aHebra; // lado, avance
    attribute vec4 aAzar;
    uniform float uAlto; // del lienzo, en píxeles
    uniform float uGrosor;
    varying float vLado;
    varying float vRadio;
    varying float vPelo;
  #endif
  varying vec3 vRejilla;
  varying float vMechon;
  varying float vRaya;
  varying float vContorno;
  varying vec3 vNormal2;
  varying vec3 vFibra;
  varying vec3 vMira;
  varying float vAltura;
  varying float vPiel;
  varying float vMancha;
  varying float vSombra;
  varying float vLargo;
  varying float vTapada;
  varying vec3 vPuntos;
  #ifndef SILUETA
    #ifdef HEBRA
      #define MUESTRAS 1 // son tantas que el borde de la sombra sale suave igual
    #else
      #define MUESTRAS 4
    #endif
    ${glslSombra}
    #ifdef HEBRA
      #define GIRO_SOMBRA aAzar.w * 6.28
    #else
      #define GIRO_SOMBRA 0.0
    #endif
    uniform vec3 uLuzDir[3];
    // Luces cercanas: velas y fogonazo
    uniform vec3 uPuntoSitio[3];
    uniform vec3 uPuntoColor[3];
  #endif

  void main() {
    #ifdef SILUETA
      float h = SILUETA; // para la sombra basta una capa, a medio pelo
    #elif defined(HEBRA)
      float h = aHebra.y;
    #else
      // De afuera hacia adentro: lo que ya quedó tapado no se vuelve a pintar
      // Más juntas hacia la punta, donde el pelo se acuesta: así no se ve como puntos sueltos
      // La última es la piel, siempre entera: con un redondeo quedaban huecos negros.
      float esta = capa + uDesde;
      float h = esta > uCapas - 1.5 ? 0.0 : sqrt(max(0.0, 1.0 - esta / (uCapas - 1.0)));
    #endif
    float sombra = aPelo.w;
    float tupido = aPelo.x;
    vec3 base = position;
    vec3 norma = normal;
    vec3 peine = _peinado;
    #ifdef COLA
      // Látigo suave: la base no se mueve y la punta va atrasada.
      float s = smoothstep(0.35, 1.0, _avance);
      base.x += sin(uTiempo * 1.3 - _avance * 3.2) * 0.1 * s;
      base.z += cos(uTiempo * ${GRABANDO ? "1.3" : "0.9"} - _avance * 2.6) * 0.06 * s;
    #endif
    #ifdef HUESOS
      mat4 m = uHuesos[int(aHueso.x)] * aPeso.x + uHuesos[int(aHueso.y)] * aPeso.y
             + uHuesos[int(aHueso.z)] * aPeso.z + uHuesos[int(aHueso.w)] * aPeso.w;
      base = (m * vec4(base, 1.0)).xyz;
      norma = normalize(mat3(m) * norma);
      peine = mat3(m) * peine;
    #endif
    #ifdef SENTADO
      base = mix(base, _sentado, uSentado);
      norma = normalize(mix(norma, _normal_sentado, uSentado) + 1e-4);
      peine = mix(peine, aPeinadoSentado, uSentado);
      sombra = mix(sombra, _luz_sentado.x, uSentado);
      // La cabeza le quita luz al cuello
      sombra *= 1.0 - 0.72 * uSentado * smoothstep(1.22, 1.55, _sentado.y);
      tupido = mix(tupido, _luz_sentado.y, uSentado);
    #endif
    #ifdef ZARPA
      float suya = step(5.5, aHueso.z) * step(aHueso.z, 8.5) * (aPeso.z + aPeso.w);
      // Cada tramo gira un poco más que el anterior: la pata se curva sin quebrarse.
      float muneca = uZarpa.y * suya * smoothstep(0.26, 0.1, base.y);
      float hombro = uZarpa.x * suya * smoothstep(0.58, 0.26, base.y);
      vec3 eje = vec3(0.0, 0.16, 0.2);
      base = doblar(base - eje, muneca) + eje;
      eje = vec3(0.0, 0.52, 0.1);
      base.y = eje.y + (base.y - eje.y) * mix(1.0, uZarpa.z, suya * step(base.y, eje.y));
      base = doblar(base - eje, hombro) + eje;
      norma = doblar(norma, muneca + hombro);
      peine = doblar(peine, muneca + hombro);
      // En el aire a la pata le da la luz que en el piso no recibe
      sombra = mix(sombra, 0.9, suya * smoothstep(0.35, 0.8, uZarpa.x) * smoothstep(0.5, 0.2, _sentado.y));
      float alza = smoothstep(0.1, 1.5, base.y);
      base += vec3(0.0, -0.3, 1.0) * uInclina * alza;
    #endif
    tupido *= aTrama.w; // unos mechones más largos que otros
    #ifdef HEBRA
      // Las que nacen del otro lado no se ven: no se gasta en ellas
      vec4 raiz = modelMatrix * vec4(base, 1.0);
      if (dot(mat3(modelMatrix) * norma, normalize(cameraPosition - raiz.xyz)) < -0.35) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
      }
      // Cada una con su largo y su rumbo
      tupido *= 0.8 + 0.55 * aAzar.y * aAzar.y;
      peine += normalize(cross(norma, peine) + 1e-4) * (aAzar.x - 0.5) * 0.75;
    #endif
    float largo = tupido * 0.13;
    // El pelo nace casi recto y se va acostando hacia donde está peinado.
    vec3 p = base + (norma * h * (0.85 - 0.45 * h) * (1.0 - 0.5 * uAcostado) + peine * h * h * (1.05 + 0.75 * uAcostado)) * largo;
    // Una brisa mínima en las puntas
    p.x += sin(uTiempo * ${GRABANDO ? "1.3" : "1.7"} + position.y * 5.0 + position.z * 3.0) * 0.006 * h * h * tupido;
    vec4 mundo = modelMatrix * vec4(p, 1.0);
    mundo.y = max(mundo.y, 0.0); // al cambiar de pose, las patas no atraviesan el piso
    mat3 giro = mat3(modelMatrix);
    vRejilla = aRejilla;
    vMechon = aTrama.x;
    vRaya = aTrama.y;
    vContorno = aTrama.z;
    vNormal2 = normalize(giro * norma);
    vFibra = normalize(giro * (norma * (1.0 - 0.7 * h) + peine * (0.35 + 1.5 * h)));
    vMira = cameraPosition - mundo.xyz;
    vAltura = h;
    vPiel = aPelo.y;
    vMancha = aPelo.z;
    vSombra = sombra;
    vLargo = tupido;
    #ifdef SILUETA
      vTapada = 0.0;
      vPuntos = vec3(0.0);
    #else
      // Por vértice: es suave y no cuesta en cada una de las capas
      vTapada = dot(vNormal2, uLuzDir[0]) < -0.3
        ? 1.0
        : tapada(mundo.xyz + vNormal2 * 0.04, 0.018, 0.004, GIRO_SOMBRA);
      vPuntos = vec3(0.0);
      for (int i = 0; i < 3; i++) {
        vec3 l = uPuntoSitio[i] - mundo.xyz;
        float d2 = dot(l, l);
        float da = clamp(dot(vNormal2, l * inversesqrt(d2)) * 0.8 + 0.2, 0.0, 1.0);
        vPuntos += uPuntoColor[i] * da / (0.25 + d2);
      }
    #endif
    #ifdef HEBRA
      vec3 rumbo = normalize(giro * (norma * (0.88 - 0.8 * h) * (1.0 - 0.5 * uAcostado) + peine * h * (2.1 + 1.5 * uAcostado)));
      float pixel = -(viewMatrix * mundo).z * 2.0 / (projectionMatrix[1][1] * uAlto);
      vRadio = uGrosor * mix(0.0009, 0.0019, aAzar.z) * (1.0 - 0.85 * h * h) / pixel;
      float medio = max(vRadio, 0.5) + 0.5;
      vLado = aHebra.x * medio;
      vPelo = aAzar.w;
      mundo.xyz += normalize(cross(rumbo, vMira)) * vLado * pixel;
    #endif
    gl_Position = projectionMatrix * viewMatrix * mundo;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uLuzDir[3];
  uniform vec3 uLuzColor[3];
  uniform float uAmbiente;
  uniform float uCapas;
  uniform float uTiempo;
  uniform sampler3D uGrietas;
  ${glslVelo}
  varying vec3 vRejilla;
  varying float vMechon;
  varying float vRaya;
  varying float vContorno;
  varying vec3 vNormal2;
  varying vec3 vFibra;
  varying vec3 vMira;
  varying float vAltura;
  varying float vPiel;
  varying float vMancha;
  varying float vSombra;
  varying float vLargo;
  varying float vTapada;
  varying vec3 vPuntos;

  #ifdef HEBRA
    varying float vLado;
    varying float vRadio;
    varying float vPelo;
  #endif

  float azar(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  void main() {
    float cubre = 1.0;
    #ifdef HEBRA
    float pelo = vPelo;
    // Más fina que un píxel: se dibuja de un píxel y más transparente, para que no se corte
    cubre = clamp(max(vRadio, 0.5) + 0.5 - abs(vLado), 0.0, 1.0) * min(1.0, vRadio * 2.0);
    cubre *= smoothstep(1.0, 0.8, vAltura);
    if (cubre < 0.1) discard;
    #else
    vec3 g = vRejilla;
    float pelo = azar(floor(g));
    if (vAltura > 0.0) {
      float punta = (0.3 + 0.7 * pelo) * (0.5 + 0.75 * vMechon);
      float grosor = length(fract(g) - 0.5);
      // El borde de cada pelo se reparte entre las muestras del antialias: puntas suaves
      // Cada píxel mira un poco más arriba o abajo: esconde los escalones entre capas
      float grano = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float falta = punta * (1.12 - grosor * 0.75) - vAltura - (grano - 0.5) / (uCapas * 2.0 * max(vAltura, 0.2));
      cubre = clamp(falta / clamp(fwidth(falta), 0.02, 0.16) + 0.5, 0.0, 1.0);
      if (cubre < 0.12) discard;
    }
    #endif

    vec2 suerte = fract(pelo * vec2(57.31, 113.17)); // más azar del mismo pelo
    vec3 N = normalize(vNormal2);
    vec3 V = normalize(vMira);
    // Cada pelo apunta un poquito distinto: rompe el brillo plástico.
    vec3 T = normalize(vFibra + (vec3(pelo, suerte) - 0.5) * mix(0.16, 0.42, vAltura));

    vec3 blanco = mix(vec3(0.72, 0.68, 0.65), vec3(0.95, 0.93, 0.9), vAltura * (0.6 + 0.4 * pelo));
    vec3 naranja = mix(vec3(0.6, 0.33, 0.145), vec3(0.86, 0.53, 0.26), vAltura * (0.5 + 0.5 * pelo));
    // Cada pelo trae su tono, y las rayas son pelos más oscuros y rojizos
    naranja *= mix(vec3(0.9, 0.86, 0.8), vec3(1.08, 1.06, 1.04), suerte.x);
    naranja *= mix(vec3(1.0), vec3(0.5, 0.32, 0.2), vRaya * (0.78 + 0.22 * pelo));
    blanco *= 0.93 + 0.09 * suerte.x;
    // Entre mechón y mechón hay hondura
    blanco *= mix(vec3(0.8, 0.77, 0.75), vec3(1.03), smoothstep(0.2, 0.65, vMechon));
    naranja *= mix(0.74, 1.05, smoothstep(0.2, 0.65, vMechon));
    // El borde de la mancha se mezcla pelo a pelo, sin línea recortada.
    float mancha = smoothstep(0.42, 0.62, vMancha + (vMechon - 0.5) * 0.3 + (pelo - 0.5) * 0.14);
    vec3 color = mix(blanco, naranja, mancha);
    color = mix(color, vec3(0.9, 0.46, 0.38), vPiel);
    color = mix(color, vec3(0.13, 0.06, 0.045), vContorno);

    // El ninja que hay debajo: pelo azul casi negro, partido por grietas encendidas
    vec2 velo = descubrir((pelo - 0.5) * 0.07 + (vMechon - 0.5) * 0.1);
    vec3 brasa = vec3(0.0);
    if (velo.x + velo.y > 0.0) {
      vec3 noche = mix(vec3(0.014, 0.03, 0.085), vec3(0.006, 0.012, 0.036), mancha);
      noche *= (0.6 + 0.8 * pelo) * mix(1.0, 0.45, vRaya);
      vec3 q = vRejilla / 76.0;
      float lejos = texture(uGrietas, q).r;
      // Unas grietas están más vivas que otras, y la energía las recorre
      float viva = smoothstep(0.1, 0.65, texture(uGrietas, q * 0.31 + 0.4).r);
      viva *= 0.72 + 0.28 * sin(uTiempo * 2.6 + q.x * 5.0 + q.y * 7.0);
      #ifdef COLA
        viva = 1.4;
        noche = mix(noche, vec3(0.02, 0.14, 0.5), 0.6);
      #endif
      viva *= (1.0 - vContorno) * (1.0 - vPiel) * mix(0.55, 1.0, vAltura);
      brasa = vec3(0.01, 0.26, 1.5) * smoothstep(0.24, 0.07, lejos) * viva * 1.5;
      brasa += vec3(0.12, 0.6, 1.0) * smoothstep(0.11, 0.02, lejos) * viva;
      brasa += vec3(0.0, 0.05, 0.22) * smoothstep(0.8, 0.1, lejos) * viva;
      brasa = brasa * velo.x + vec3(0.02, 0.4, 1.5) * velo.y * (0.35 + 0.65 * vAltura);
      color = mix(color, noche, velo.x);
    }
    // Entre las raíces casi no entra luz
    float raiz = mix(1.0, mix(0.42, 1.12, vAltura), clamp(vLargo * 4.0, 0.0, 1.0));
    float sombra = raiz * mix(0.4, 1.0, vSombra);

    vec3 luz = color * vec3(0.23, 0.2, 0.22) * (0.6 + 0.4 * N.y);
    // El piso y la pared rojos devuelven algo de luz por debajo
    luz += color * vec3(0.09, 0.012, 0.009) * (0.5 - 0.5 * N.y) * vSombra;
    luz *= uAmbiente;
    float borde = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.5);
    for (int i = 0; i < 3; i++) {
      vec3 L = uLuzDir[i];
      float NL = dot(N, L);
      // Las rojas solo perfilan el contorno; la clara cubre más.
      float llega = i == 0 ? smoothstep(-0.08, 0.9, NL) : smoothstep(0.12, 1.0, NL);
      // En los rincones, como la base de las orejas, el contorno rojo no entra
      llega *= i == 0 ? 1.0 - 0.82 * vTapada : smoothstep(0.35, 0.85, vSombra);
      float TL = dot(T, L);
      float difuso = sqrt(max(0.0, 1.0 - TL * TL)) * llega;
      vec3 H = normalize(L + V);
      float TH = dot(T, H);
      float fibra = sqrt(max(0.0, 1.0 - TH * TH));
      float f4 = fibra * fibra * fibra * fibra;
      float f12 = f4 * f4 * f4;
      float f24 = f12 * f12;
      float brillo = f24 * f24 * f12 * 0.034 + f12 * 0.009;
      vec3 c = color * difuso + brillo * llega * (1.0 - 0.6 * vPiel);
      // Dos brillos, como en el pelo real: uno blanco en la superficie y otro teñido que sale de adentro
      float r1 = dot(normalize(T + N * 0.14), H);
      float r2 = dot(normalize(T - N * 0.22), H);
      r1 = max(0.0, 1.0 - r1 * r1);
      r2 = max(0.0, 1.0 - r2 * r2);
      r1 *= r1 * r1; r1 *= r1; r1 *= r1; r1 *= r1;
      r2 *= r2 * r2; r2 *= r2;
      c += (vec3(0.05) * r1 * (0.4 + 0.9 * pelo) + color * r2 * 0.1) * llega * vAltura * (1.0 - vPiel);
      // A contraluz las puntas se encienden
      c += borde * smoothstep(-0.4, 0.6, NL) * 0.075 * (0.3 + vAltura);
      luz += uLuzColor[i] * c;
    }
    luz += color * vPuntos;
    gl_FragColor = vec4(luz * sombra * (1.0 - 0.5 * velo.x) + brasa, cubre);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Lo que cambia el pelo de una zona a otra: rayas (0..1), contorno oscuro y largo mínimo. */
export type Dibujo = (
  p: THREE.Vector3,
  n: number,
  i: number,
) => { raya: number; contorno?: number; minimo?: number };

export type Peine = (p: THREE.Vector3, n: THREE.Vector3) => THREE.Vector3;

const parte = (x: number) => x - Math.floor(x);
function azar(x: number, y: number, z: number) {
  const a = parte(x * 0.1031);
  const b = parte(y * 0.1031);
  const c = parte(z * 0.1031);
  const d = a * (c + 31.32) + b * (b + 31.32) + c * (a + 31.32);
  return parte((a + d + b + d) * (c + d));
}
export function ruido(x: number, y: number, z: number) {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const suave = (t: number) => t * t * (3 - 2 * t);
  const [u, v, w] = [suave(x - i), suave(y - j), suave(z - k)];
  const { lerp } = THREE.MathUtils;
  const cara = (n: number) =>
    lerp(
      lerp(azar(i, j, k + n), azar(i + 1, j, k + n), u),
      lerp(azar(i, j + 1, k + n), azar(i + 1, j + 1, k + n), u),
      v,
    );
  return lerp(cara(0), cara(1), w);
}

/** El dibujo del pelo no cambia: se calcula una vez aquí y no en cada cuadro. */
function tramar(g: THREE.BufferGeometry, origen: THREE.BufferGeometry, dibujo: Dibujo) {
  const { position, _largo, _piel, _mancha, _sombra } = origen.attributes;
  const total = position.count;
  const pelo = new Float32Array(total * 4);
  const rejilla = new Float32Array(total * 3);
  const trama = new Float32Array(total * 4);
  // Rejilla de pelos girada y ondulada: así no se notan los cubitos.
  const giro = new THREE.Matrix3().set(0.36, -0.8, 0.48, 0.48, 0.6, 0.64, -0.8, 0, 0.6);
  const p = new THREE.Vector3();
  for (let i = 0; i < total; i++) {
    const { x, y, z } = p.fromBufferAttribute(position, i);
    const { raya, contorno = 0, minimo = 0 } = dibujo(p, ruido(x * 9, y * 9, z * 9), i);
    const onda = (d: number) => 1.6 * ruido(x * 45 + d, y * 45 + d, z * 45 + d);
    p.applyMatrix3(giro).multiplyScalar(160);
    rejilla.set([p.x + onda(0), p.y + onda(9), p.z + onda(21)], i * 3);
    const mechon = ruido(x * 30, y * 13, z * 26);
    trama.set([mechon, raya, contorno, 0.72 + 0.62 * ruido(x * 17 + 3, y * 7, z * 15)], i * 4);
    pelo.set(
      [Math.max(minimo, _largo.getX(i)), _piel.getX(i), _mancha.getX(i), _sombra.getX(i)],
      i * 4,
    );
  }
  g.setAttribute("aPelo", new THREE.BufferAttribute(pelo, 4));
  g.setAttribute("aRejilla", new THREE.BufferAttribute(rejilla, 3));
  g.setAttribute("aTrama", new THREE.BufferAttribute(trama, 4));
}

/** Dirección del pelo en cada vértice, acostada sobre la superficie. */
export function peinar(
  pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  nor: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  peine: Peine,
) {
  const flujo = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i);
    const d = peine(p, n);
    d.addScaledVector(n, -d.dot(n))
      .normalize()
      .toArray(flujo, i * 3);
  }
  return new THREE.BufferAttribute(flujo, 3);
}

/** El borde suave de un pelo no vuelve transparente al gato: lo ya tapado sigue tapado. */
const OPACO = {
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.ZeroFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneFactor,
} as const;

/** Los datos de un atributo en una sola lista: leerlos uno por uno por su interfaz es lento. */
const lista = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => {
  if (a instanceof THREE.BufferAttribute && !a.normalized) return a.array;
  const datos = new Float32Array(a.count * a.itemSize);
  for (let i = 0; i < a.count; i++)
    for (let k = 0; k < a.itemSize; k++) datos[i * a.itemSize + k] = a.getComponent(i, k);
  return datos;
};

const TRAMOS = 4;
/** Las hebras van en gajos, según hacia dónde da la piel: los de atrás no se dibujan. */
const GAJOS = 12;

/**
 * Pelos de verdad, repartidos al azar por la piel. Cada uno copia los datos del punto
 * donde nace, así que se dobla con el cuerpo igual que las capas de abajo.
 */
function crearHebras(g: THREE.InstancedBufferGeometry, pelo: THREE.ShaderMaterial, total: number) {
  // Azar fijo: el gato es el mismo en cada visita.
  let semilla = 11;
  const suerte = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
  const indice = g.index!;
  const { position, aPelo, aTrama } = g.attributes;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const caras = indice.count / 3;
  const area = new Float32Array(caras);
  let suma = 0;
  for (let i = 0; i < caras; i++) {
    const [x, y, z] = [0, 1, 2].map((k) => indice.getX(i * 3 + k));
    a.fromBufferAttribute(position, x);
    b.fromBufferAttribute(position, y).sub(a);
    c.fromBufferAttribute(position, z).sub(a);
    const conPelo =
      Math.min(aPelo.getX(x), aPelo.getX(y), aPelo.getX(z)) > 0.05 &&
      Math.max(aPelo.getY(x), aPelo.getY(y), aPelo.getY(z)) < 0.3 &&
      Math.max(aTrama.getZ(x), aTrama.getZ(y), aTrama.getZ(z)) < 0.3;
    if (conPelo) suma += b.cross(c).length();
    area[i] = suma;
  }
  const nombres = Object.keys(g.attributes).filter(
    (n) => !["capa", "_largo", "_piel", "_mancha", "_sombra", "_pata"].includes(n),
  );
  const copias = nombres.map((nombre) => {
    const de = g.attributes[nombre];
    return { nombre, de: lista(de), n: de.itemSize, a: new Float32Array(total * de.itemSize) };
  });
  const azares = new Float32Array(total * 4);
  // Primero se sortean todas; después se copian ordenadas por gajo
  const cual = new Uint32Array(total);
  const gajo = new Uint8Array(total);
  const uv = new Float32Array(total * 2);
  const suelto = new Float32Array(total * 4);
  const mira = g.attributes._normal_sentado ?? g.attributes.normal;
  for (let i = 0; i < total; i++) {
    const meta = suerte() * suma;
    let desde = 0;
    let hasta = caras - 1;
    while (desde < hasta) {
      const medio = (desde + hasta) >> 1;
      if (area[medio] < meta) desde = medio + 1;
      else hasta = medio;
    }
    let u = suerte();
    let v = suerte();
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    cual[i] = desde;
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
    for (let k = 0; k < 4; k++) suelto[i * 4 + k] = suerte();
    const x = indice.getX(desde * 3);
    const vuelta = Math.atan2(mira.getX(x), mira.getZ(x)) / (Math.PI * 2) + 1;
    gajo[i] = Math.floor(vuelta * GAJOS) % GAJOS;
  }
  const cuantas = new Array<number>(GAJOS).fill(0);
  gajo.forEach((q) => cuantas[q]++);
  const inicio = cuantas.map((_, q) => cuantas.slice(0, q).reduce((s, n) => s + n, 0));
  const sigue = [...inicio];
  const vertices = position.count;
  const toca = new Uint8Array(GAJOS * vertices);
  // Para cada pelo, ya en su orden: los tres vértices donde nace, cuánto pesa cada uno y el más cercano
  const nace = new Uint32Array(total * 4);
  const pesa = new Float32Array(total * 3);
  const orilla = indice.array;
  for (let o = 0; o < total; o++) {
    const q = gajo[o];
    const i = sigue[q]++;
    const u = uv[o * 2];
    const v = uv[o * 2 + 1];
    const w = 1 - u - v;
    const cara = cual[o] * 3;
    const x = orilla[cara];
    const y = orilla[cara + 1];
    const z = orilla[cara + 2];
    toca[q * vertices + x] = toca[q * vertices + y] = toca[q * vertices + z] = 1;
    nace[i * 4] = x;
    nace[i * 4 + 1] = y;
    nace[i * 4 + 2] = z;
    nace[i * 4 + 3] = w > u && w > v ? x : u > v ? y : z;
    pesa[i * 3] = w;
    pesa[i * 3 + 1] = u;
    pesa[i * 3 + 2] = v;
    for (let k = 0; k < 4; k++) azares[i * 4 + k] = suelto[o * 4 + k];
  }
  for (const { nombre, de, n, a: datos } of copias) {
    // Los huesos no se promedian: son números de lista
    const entero = nombre === "aHueso" || nombre === "aPeso";
    for (let k = 0; k < n; k++)
      if (entero) for (let i = 0; i < total; i++) datos[i * n + k] = de[nace[i * 4 + 3] * n + k];
      else
        for (let i = 0; i < total; i++)
          datos[i * n + k] =
            de[nace[i * 4] * n + k] * pesa[i * 3] +
            de[nace[i * 4 + 1] * n + k] * pesa[i * 3 + 1] +
            de[nace[i * 4 + 2] * n + k] * pesa[i * 3 + 2];
  }

  const lados: number[] = [];
  const orden: number[] = [];
  for (let t = 0; t <= TRAMOS; t++) {
    lados.push(-1, t / TRAMOS, 1, t / TRAMOS);
    const k = t * 2;
    if (t < TRAMOS) orden.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  const indiceCinta = new THREE.Uint16BufferAttribute(orden, 1);
  const aHebra = new THREE.Float32BufferAttribute(lados, 2);

  const uAlto = { value: 1 };
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    alphaToCoverage: true,
    ...OPACO,
    side: THREE.DoubleSide,
    defines: { ...pelo.defines, HEBRA: "" },
    uniforms: { ...pelo.uniforms, uAlto, uGrosor: { value: 1 } },
  });
  const medida = new THREE.Vector2();
  const gajos = cuantas.flatMap((n, q) => {
    if (!n) return [];
    const nacen: number[] = [];
    for (let i = 0; i < vertices; i++) if (toca[q * vertices + i]) nacen.push(i);
    const cinta = new THREE.InstancedBufferGeometry();
    cinta.setIndex(indiceCinta);
    cinta.setAttribute("aHebra", aHebra);
    const trozo = (datos: Float32Array, lado: number) =>
      new THREE.InstancedBufferAttribute(
        datos.subarray(inicio[q] * lado, (inicio[q] + n) * lado),
        lado,
      );
    for (const { nombre, n: lado, a: datos } of copias)
      cinta.setAttribute(nombre, trozo(datos, lado));
    cinta.setAttribute("aAzar", trozo(azares, 4));
    cinta.instanceCount = n;
    const malla = new THREE.Mesh(cinta, material);
    malla.frustumCulled = false;
    malla.onBeforeRender = (renderer) => {
      const destino = renderer.getRenderTarget();
      uAlto.value = destino ? destino.height : renderer.getDrawingBufferSize(medida).y;
    };
    return { malla, cinta, total: n, nacen };
  });
  return { gajos, material };
}

/** Convierte una malla del GLB en una malla con pelo. */
export function ponerPelo(
  malla: THREE.Mesh,
  capas: number,
  uTiempo: { value: number },
  dibujo: Dibujo,
  peine?: Peine,
  propios: Record<string, { value: unknown }> = {},
  hebras = 0,
) {
  const origen = malla.geometry;
  origen.computeVertexNormals();
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(origen.index);
  for (const [nombre, a] of Object.entries(origen.attributes)) g.setAttribute(nombre, a);
  tramar(g, origen, dibujo);
  if (peine) {
    const { position, normal } = origen.attributes;
    g.setAttribute("_peinado", peinar(position, normal, peine));
  }
  g.setAttribute(
    "capa",
    new THREE.InstancedBufferAttribute(
      Float32Array.from({ length: capas }, (_, i) => i),
      1,
    ),
  );
  g.instanceCount = capas;

  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    alphaToCoverage: true,
    ...OPACO,
    defines: {
      ...(origen.attributes._avance && { COLA: "" }),
      ...(propios.uHuesos && { HUESOS: (propios.uHuesos.value as unknown[]).length }),
      ...(origen.attributes._normal_sentado && { SENTADO: "" }),
      ...(propios.uZarpa && { ZARPA: "" }),
    },
    uniforms: {
      ...LUCES,
      uTiempo,
      uCapas: { value: capas },
      uDesde: { value: 0 },
      uAcostado: { value: 0 },
      ...propios,
    },
  });
  malla.geometry = g;
  malla.material = material;
  malla.frustumCulled = false;

  // Solo la forma, para dibujar la sombra. Comparte la pose con el pelo.
  const silueta = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader: "void main() { gl_FragColor = vec4(1.0); }",
    defines: { ...material.defines, SILUETA: "0.45" },
    uniforms: material.uniforms,
  });

  // Primero se tapa lo que haya detrás del lienzo, como las letras de la página.
  const contorno = new THREE.InstancedBufferGeometry();
  contorno.setIndex(g.index);
  for (const [nombre, a] of Object.entries(g.attributes)) contorno.setAttribute(nombre, a);
  contorno.instanceCount = 1;
  const fondo = new THREE.Mesh(
    contorno,
    new THREE.ShaderMaterial({
      vertexShader,
      // Color de pelo en sombra: por un hueco nunca se asoma el negro
      fragmentShader: /* glsl */ `
        uniform float uAmbiente;
        ${glslVelo}
        varying float vMancha;
        varying float vSombra;
        void main() {
          vec3 color = mix(vec3(0.5, 0.47, 0.45), vec3(0.42, 0.25, 0.12), vMancha);
          color = mix(color, vec3(0.02, 0.05, 0.13), descubrir(0.0).x);
          gl_FragColor = vec4(color * mix(0.4, 1.0, vSombra) * uAmbiente, 1.0);
        }
      `,
      defines: { ...material.defines, SILUETA: "0.45" },
      uniforms: material.uniforms,
      blending: THREE.NoBlending,
      depthWrite: false,
    }),
  );
  fondo.frustumCulled = false;
  fondo.renderOrder = -1;
  malla.add(fondo);

  const sueltas = hebras ? crearHebras(g, material, hebras) : undefined;
  sueltas?.gajos.forEach((q) => malla.add(q.malla));

  // La sombra necesita el gato entero, aunque en pantalla se dibuje solo una parte
  const forma = new THREE.InstancedBufferGeometry();
  forma.setIndex(origen.index);
  for (const [nombre, a] of Object.entries(g.attributes)) forma.setAttribute(nombre, a);
  forma.instanceCount = 1;

  /** Una malla que no se ve pero tapa lo que tenga detrás, como el pelo. */
  const crearTapa = () => {
    const tapa = new THREE.Mesh(contorno, silueta.clone());
    tapa.material.uniforms = material.uniforms;
    tapa.material.defines.SILUETA = "0.75";
    tapa.material.colorWrite = false;
    tapa.frustumCulled = false;
    tapa.renderOrder = -3;
    malla.add(tapa);
    return tapa;
  };

  return {
    malla,
    silueta,
    crearTapa,
    forma,
    /** Deja solo los triángulos y las hebras que se ven (ver visible.ts). */
    mostrar(visto: Uint8Array, triangulos: Uint16Array, cuantos: number) {
      if (g.index === origen.index) {
        const propio = new THREE.BufferAttribute(triangulos, 1);
        propio.setUsage(THREE.DynamicDrawUsage);
        g.setIndex(propio);
        contorno.setIndex(propio);
      }
      g.index!.needsUpdate = true;
      g.setDrawRange(0, cuantos);
      contorno.setDrawRange(0, cuantos);
      sueltas?.gajos.forEach((q) => (q.malla.visible = q.nacen.some((i) => visto[i])));
    },
    /** Lo reparte en tajadas parecidas: las capas de a trozos y las hebras por gajos. */
    tajadas(deCapas: number, deHebras: number): Tajada[] {
      // La malla lleva colgadas las hebras y el fondo: las capas se mandan en su propia malla
      const trozos = Array.from({ length: deCapas }, (_, i) => {
        const trozo = i ? new THREE.Mesh(g, material) : malla;
        if (i) {
          trozo.frustumCulled = false;
          malla.add(trozo);
        }
        const preparar = () => {
          const total = material.uniforms.uCapas.value;
          const desde = Math.round((total * i) / deCapas);
          material.uniforms.uDesde.value = desde;
          g.instanceCount = Math.round((total * (i + 1)) / deCapas) - desde;
        };
        return { mallas: i ? [trozo] : [trozo, fondo], preparar };
      });
      const mazos = Array.from({ length: deHebras }, () => ({ mallas: [] as THREE.Mesh[], total: 0 }));
      [...(sueltas?.gajos ?? [])]
        .sort((a, b) => b.total - a.total)
        .forEach((q) => {
          const mazo = mazos.reduce((a, b) => (b.total < a.total ? b : a));
          mazo.mallas.push(q.malla);
          mazo.total += q.total;
        });
      return [...trozos, ...mazos];
    },
    /** Cuántos de los pelos sueltos y de las capas de abajo se dibujan (0..1). */
    poblar(fraccion: number, deCapas = 1) {
      g.instanceCount = material.uniforms.uCapas.value = Math.round(capas * deCapas);
      if (!sueltas) return;
      sueltas.gajos.forEach((q) => (q.cinta.instanceCount = Math.round(q.total * fraccion)));
      // Si son menos, cada uno es más grueso: el pelaje cubre lo mismo
      sueltas.material.uniforms.uGrosor.value = 1 / Math.sqrt(fraccion);
    },
  };
}
