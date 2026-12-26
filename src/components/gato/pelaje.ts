import * as THREE from "three";
import { glslSombra } from "./sombra";

/**
 * Pelo por capas: la piel se dibuja varias veces, cada una un poco más afuera,
 * y en cada capa solo sobreviven los puntos donde hay un pelo. Juntas forman
 * mechones que se peinan y reciben la luz como fibras (Kajiya-Kay).
 */
export const LUCES = {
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
  attribute vec2 aTrama; // mechón, raya
  uniform float uCapas;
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
  varying vec3 vRejilla;
  varying float vMechon;
  varying float vRaya;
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
    #define MUESTRAS 4
    ${glslSombra}
    uniform vec3 uLuzDir[3];
    // Luces cercanas: velas y fogonazo
    uniform vec3 uPuntoSitio[3];
    uniform vec3 uPuntoColor[3];
  #endif

  void main() {
    #ifdef SILUETA
      float h = 0.45; // para la sombra basta una capa, a medio pelo
    #else
      float h = capa / (uCapas - 1.0);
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
      base.z += cos(uTiempo * 0.9 - _avance * 2.6) * 0.06 * s;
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
    float largo = tupido * 0.13;
    // El pelo nace casi recto y se va acostando hacia donde está peinado.
    vec3 p = base + (norma * h * (0.85 - 0.45 * h) + peine * h * h * 1.05) * largo;
    // Una brisa mínima en las puntas
    p.x += sin(uTiempo * 1.7 + position.y * 5.0 + position.z * 3.0) * 0.006 * h * h * tupido;
    vec4 mundo = modelMatrix * vec4(p, 1.0);
    mundo.y = max(mundo.y, 0.0); // al cambiar de pose, las patas no atraviesan el piso
    mat3 giro = mat3(modelMatrix);
    vRejilla = aRejilla;
    vMechon = aTrama.x;
    vRaya = aTrama.y;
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
        : tapada(mundo.xyz + vNormal2 * 0.04, 0.018, 0.004, 0.0);
      vPuntos = vec3(0.0);
      for (int i = 0; i < 3; i++) {
        vec3 l = uPuntoSitio[i] - mundo.xyz;
        float d2 = dot(l, l);
        float da = clamp(dot(vNormal2, l * inversesqrt(d2)) * 0.8 + 0.2, 0.0, 1.0);
        vPuntos += uPuntoColor[i] * da / (0.25 + d2);
      }
    #endif
    gl_Position = projectionMatrix * viewMatrix * mundo;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uLuzDir[3];
  uniform vec3 uLuzColor[3];
  varying vec3 vRejilla;
  varying float vMechon;
  varying float vRaya;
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

  float azar(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }
  void main() {
    vec3 g = vRejilla;
    float pelo = azar(floor(g));
    if (vAltura > 0.0) {
      float punta = (0.3 + 0.7 * pelo) * (0.5 + 0.75 * vMechon);
      float grosor = length(fract(g) - 0.5);
      if (vAltura > punta * (1.12 - grosor * 0.75)) discard;
    }

    vec3 N = normalize(vNormal2);
    vec3 V = normalize(vMira);
    // Cada pelo apunta un poquito distinto: rompe el brillo plástico.
    vec3 T = normalize(vFibra + (vec3(pelo, azar(floor(g) + 7.0), azar(floor(g) + 13.0)) - 0.5) * mix(0.16, 0.42, vAltura));

    vec3 blanco = mix(vec3(0.72, 0.68, 0.65), vec3(0.95, 0.93, 0.9), vAltura * (0.6 + 0.4 * pelo));
    vec3 naranja = mix(vec3(0.6, 0.33, 0.145), vec3(0.86, 0.53, 0.26), vAltura * (0.5 + 0.5 * pelo));
    naranja *= 1.0 - 0.3 * vRaya;
    // El borde de la mancha se mezcla pelo a pelo, sin línea recortada.
    float mancha = smoothstep(0.42, 0.62, vMancha + (vMechon - 0.5) * 0.3 + (pelo - 0.5) * 0.14);
    vec3 color = mix(blanco, naranja, mancha);
    color = mix(color, vec3(0.9, 0.46, 0.38), vPiel);
    // Entre las raíces casi no entra luz
    float raiz = mix(1.0, mix(0.3, 1.12, vAltura), clamp(vLargo * 4.0, 0.0, 1.0));
    float sombra = raiz * mix(0.4, 1.0, vSombra);

    vec3 luz = color * vec3(0.23, 0.2, 0.22) * (0.6 + 0.4 * N.y);
    float borde = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.5);
    for (int i = 0; i < 3; i++) {
      vec3 L = uLuzDir[i];
      float NL = dot(N, L);
      // Las rojas solo perfilan el contorno; la clara cubre más.
      float llega = i == 0 ? smoothstep(-0.08, 0.9, NL) : smoothstep(0.12, 1.0, NL);
      if (i == 0) llega *= 1.0 - 0.82 * vTapada;
      float TL = dot(T, L);
      float difuso = sqrt(max(0.0, 1.0 - TL * TL)) * llega;
      vec3 H = normalize(L + V);
      float TH = dot(T, H);
      float fibra = sqrt(max(0.0, 1.0 - TH * TH));
      float brillo = pow(fibra, 60.0) * 0.034 + pow(fibra, 12.0) * 0.009;
      vec3 c = color * difuso + brillo * llega * (1.0 - 0.6 * vPiel);
      // A contraluz las puntas se encienden
      c += borde * smoothstep(-0.4, 0.6, NL) * 0.075 * (0.3 + vAltura);
      luz += uLuzColor[i] * c;
    }
    luz += color * vPuntos;
    gl_FragColor = vec4(luz * sombra, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export type Peine = (p: THREE.Vector3, n: THREE.Vector3) => THREE.Vector3;

const parte = (x: number) => x - Math.floor(x);
function azar(x: number, y: number, z: number) {
  const a = parte(x * 0.1031);
  const b = parte(y * 0.1031);
  const c = parte(z * 0.1031);
  const d = a * (c + 31.32) + b * (b + 31.32) + c * (a + 31.32);
  return parte((a + d + b + d) * (c + d));
}
function ruido(x: number, y: number, z: number) {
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
function tramar(g: THREE.BufferGeometry, origen: THREE.BufferGeometry) {
  const { position, _largo, _piel, _mancha, _sombra } = origen.attributes;
  const total = position.count;
  const pelo = new Float32Array(total * 4);
  const rejilla = new Float32Array(total * 3);
  const trama = new Float32Array(total * 2);
  // Rejilla de pelos girada y ondulada: así no se notan los cubitos.
  const giro = new THREE.Matrix3().set(0.36, -0.8, 0.48, 0.48, 0.6, 0.64, -0.8, 0, 0.6);
  const p = new THREE.Vector3();
  const { smoothstep } = THREE.MathUtils;
  for (let i = 0; i < total; i++) {
    const { x, y, z } = p.fromBufferAttribute(position, i);
    const onda = (d: number) => 1.6 * ruido(x * 45 + d, y * 45 + d, z * 45 + d);
    p.applyMatrix3(giro).multiplyScalar(160);
    rejilla.set([p.x + onda(0), p.y + onda(9), p.z + onda(21)], i * 3);
    // Atigrado tenue dentro de lo naranja
    const franja = Math.sin(y * 42 + Math.abs(x) * 16 + ruido(x * 9, y * 9, z * 9) * 5);
    const zona = ruido(x * 7 + 4, y * 7 + 4, z * 7 + 4);
    const raya = smoothstep(franja, 0.35, 0.95) * smoothstep(zona, 0.35, 0.7);
    trama.set([ruido(x * 26, y * 26, z * 26), raya], i * 2);
    pelo.set([_largo.getX(i), _piel.getX(i), _mancha.getX(i), _sombra.getX(i)], i * 4);
  }
  g.setAttribute("aPelo", new THREE.BufferAttribute(pelo, 4));
  g.setAttribute("aRejilla", new THREE.BufferAttribute(rejilla, 3));
  g.setAttribute("aTrama", new THREE.BufferAttribute(trama, 2));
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

/** Convierte una malla del GLB en una malla con pelo. */
export function ponerPelo(
  malla: THREE.Mesh,
  capas: number,
  uTiempo: { value: number },
  peine?: Peine,
  propios: Record<string, { value: unknown }> = {},
) {
  const origen = malla.geometry;
  origen.computeVertexNormals();
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(origen.index);
  for (const [nombre, a] of Object.entries(origen.attributes)) g.setAttribute(nombre, a);
  tramar(g, origen);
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
    defines: { ...material.defines, SILUETA: "" },
    uniforms: material.uniforms,
  });

  return {
    malla,
    silueta,
    /** Cambia la densidad: 1 = todas las capas. */
    densidad(fraccion: number) {
      const n = Math.round(capas * fraccion);
      g.instanceCount = n;
      material.uniforms.uCapas.value = n;
    },
  };
}
