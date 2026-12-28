import * as THREE from "three";
import { HUMO } from "./velas";

// Suma luz y solo tapa la página en la medida en que brilla: sin recuadros oscuros.
const comun = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
};

/**
 * Llama de vela: un plano que mira a la cámara con la gota dibujada en el shader.
 * `estado`: lo que hace cada una (ver velas.ts).
 */
export function crearLlamas(puntas: THREE.Vector3[], estado: THREE.InstancedBufferAttribute) {
  const uTiempo = { value: 0 };
  const uFuria = { value: 0 };
  const g = new THREE.InstancedBufferGeometry();
  g.index = new THREE.PlaneGeometry(1, 1).index;
  g.setAttribute("position", new THREE.PlaneGeometry(1, 1).attributes.position);
  g.setAttribute(
    "aPunta",
    new THREE.InstancedBufferAttribute(new Float32Array(puntas.flatMap((p) => p.toArray())), 3),
  );
  g.setAttribute("aEstado", estado);
  g.instanceCount = puntas.length;
  const material = new THREE.ShaderMaterial({
    ...comun,
    uniforms: { uTiempo, uFuria },
    vertexShader: /* glsl */ `
      attribute vec3 aPunta;
      attribute vec4 aEstado;
      uniform float uFuria;
      varying vec2 vUv2;
      varying float vCual;
      varying vec4 vEstado;
      void main() {
        vEstado = aEstado;
        vUv2 = position.xy + vec2(0.0, 0.5);
        vCual = aPunta.x * 7.0 + aPunta.z * 3.0;
        vec4 p = viewMatrix * vec4(aPunta, 1.0);
        // El plano es más grande que la llama para que quepa su resplandor
        p.xy += vec2(position.x * 0.9, position.y * 0.9 + 0.1) * (1.0 + uFuria * 0.5);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTiempo;
      uniform float uFuria;
      varying vec2 vUv2;
      varying float vCual;
      varying vec4 vEstado;
      void main() {
        float vida = vEstado.x;
        vec2 q = vec2(vUv2.x, (vUv2.y - 0.36) / (1.0 + uFuria * 0.45)) * 0.9;
        float t = uTiempo * 5.0 + vCual;
        float h = clamp(q.y / 0.3, 0.0, 1.0);
        q.x += (sin(t + q.y * 14.0) * 0.012 + sin(t * 1.7 + q.y * 24.0) * 0.007) * h;
        // El aire la acuesta: la punta se va más que la base, y la llama no se alarga
        float dobla = vEstado.y;
        q.x -= dobla * pow(clamp(q.y / 0.22, 0.0, 1.3), 1.5);
        float alto = 0.25 + 0.025 * sin(t * 1.3) + 0.015 * sin(t * 2.9);
        alto *= (1.0 - 1.3 * abs(dobla)) * clamp(1.0 + vEstado.z * 2.0, 0.55, 1.45);
        alto *= max(0.02, vida);
        float y = q.y / alto;
        float ancho = 0.052 * sqrt(max(0.0, y)) * (1.0 - y) * 2.3 * sqrt(vida);
        float llama = y > 0.0 && y < 1.0 ? smoothstep(ancho, ancho * 0.35, abs(q.x)) : 0.0;
        float nucleo = llama * smoothstep(0.75, 0.15, y);
        vec3 color = mix(vec3(1.0, 0.24, 0.03), vec3(1.0, 0.72, 0.32), nucleo) * llama * 1.5;
        color = mix(color, vec3(0.12, 0.2, 0.7) * llama, smoothstep(0.16, 0.0, y) * 0.7);
        float halo = exp(-dot(q - vec2(0.0, 0.1), q - vec2(0.0, 0.1)) * 32.0);
        halo *= smoothstep(0.5, 0.2, length(vUv2 - vec2(0.0, 0.5)));
        color *= smoothstep(0.0, 0.12, vida);
        color += vec3(1.0, 0.2, 0.04) * halo * (0.2 + uFuria * 0.5) * vida;
        // Recién apagada, la mecha queda roja un momento
        float mecha = smoothstep(0.022, 0.004, length(vUv2 * 0.9 - vec2(0.0, 0.33)));
        color += vec3(1.0, 0.16, 0.02) * mecha * (1.0 - vida) * exp(-vEstado.w * 1.3);
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
        gl_FragColor.a = clamp(max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)), 0.0, 1.0);
      }`,
  });
  const malla = new THREE.Mesh(g, material);
  malla.frustumCulled = false;
  return { malla, uTiempo, uFuria };
}

/** El hilo de humo que sube de una vela recién apagada. */
export function crearHumo(puntas: THREE.Vector3[], estado: THREE.InstancedBufferAttribute) {
  const plano = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = plano.index;
  g.setAttribute("position", plano.attributes.position);
  g.setAttribute(
    "aPunta",
    new THREE.InstancedBufferAttribute(new Float32Array(puntas.flatMap((p) => p.toArray())), 3),
  );
  g.setAttribute("aEstado", estado);
  g.instanceCount = puntas.length;
  const material = new THREE.ShaderMaterial({
    ...comun,
    vertexShader: /* glsl */ `
      attribute vec3 aPunta;
      attribute vec4 aEstado;
      varying vec2 vLugar;
      varying float vEdad;
      varying float vCual;
      varying float vDobla;
      void main() {
        vLugar = vec2(position.x, position.y + 0.5);
        vEdad = aEstado.w;
        vDobla = aEstado.y;
        vCual = aPunta.x * 7.0 + aPunta.z * 3.0;
        vec4 p = viewMatrix * vec4(aPunta, 1.0);
        p.xy += vec2(position.x * 0.5, vLugar.y * 0.95);
        // Sin humo no se dibuja nada
        gl_Position = vEdad < ${HUMO.toFixed(1)} ? projectionMatrix * p : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vLugar;
      varying float vEdad;
      varying float vCual;
      varying float vDobla;
      void main() {
        float y = vLugar.y * 0.95;
        float x = vLugar.x * 0.5;
        // Sube derecho y arriba se enreda
        float t = vEdad * 2.4 + vCual;
        x -= vDobla * smoothstep(0.0, 0.4, y) * 0.7;
        x -= (sin(y * 7.0 - t * 1.3) * 0.045 + sin(y * 13.0 - t * 1.9) * 0.014) * smoothstep(0.03, 0.6, y);
        float grueso = 0.008 + y * 0.05 + vEdad * 0.006;
        float hilo = exp(-x * x / (grueso * grueso)) * 0.012 / (grueso + 0.004);
        float punta = vEdad * 0.62;
        hilo *= smoothstep(punta, punta - 0.18, y) * smoothstep(0.95, 0.6, y);
        // Se corta desde abajo cuando la mecha deja de humear
        hilo *= smoothstep(vEdad * 0.75 - 1.15, vEdad * 0.75 - 0.75, y);
        hilo *= smoothstep(${HUMO.toFixed(1)}, ${(HUMO * 0.5).toFixed(1)}, vEdad);
        gl_FragColor = vec4(vec3(0.3, 0.27, 0.26) * hilo * 0.5, 1.0);
        #include <colorspace_fragment>
        gl_FragColor.a = clamp(gl_FragColor.r, 0.0, 1.0);
      }`,
  });
  const malla = new THREE.Mesh(g, material);
  malla.frustumCulled = false;
  return malla;
}

const CHISPAS = 110;

/** Brasas que saltan del bug y suben con el calor. Se calculan en la tarjeta gráfica. */
export function crearChispas(origen: THREE.Vector3) {
  const uEdad = { value: 9 };
  const uEscala = { value: 1 };
  const azar = (n: number) => Float32Array.from({ length: CHISPAS * n }, Math.random);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(azar(3), 3));
  g.setAttribute("aAzar", new THREE.BufferAttribute(azar(3), 3));
  const material = new THREE.ShaderMaterial({
    ...comun,
    // Tapan lo que tienen detrás: sobre el pelo blanco siguen viéndose rojas
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uEdad, uEscala, uOrigen: { value: origen } },
    vertexShader: /* glsl */ `
      attribute vec3 aAzar;
      uniform float uEdad;
      uniform float uEscala;
      uniform vec3 uOrigen;
      varying float vVida;
      void main() {
        float dura = 0.45 + aAzar.x * 0.85;
        vVida = 1.0 - uEdad / dura;
        float a = position.x * 6.2832;
        float sale = (0.35 + position.y * 1.3) * (1.0 - exp(-uEdad * 3.2)) / 2.2;
        vec3 p = uOrigen + vec3(cos(a) * sale, 0.05, sin(a) * sale * 0.7);
        p.y += position.z * 1.5 * uEdad - 0.55 * uEdad * uEdad * (1.0 - aAzar.y);
        p.x += sin(uEdad * 7.0 + aAzar.z * 20.0) * 0.05 * uEdad;
        p.y = max(p.y, 0.015);
        vec4 v = viewMatrix * vec4(p, 1.0);
        gl_Position = vVida > 0.0 ? projectionMatrix * v : vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = uEscala * (0.014 + aAzar.z * 0.026) * (0.4 + 0.6 * vVida) / -v.z;
      }`,
    fragmentShader: /* glsl */ `
      varying float vVida;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float b = smoothstep(1.0, 0.0, d);
        vec3 color = mix(vec3(0.9, 0.06, 0.01), vec3(1.0, 0.5, 0.12), vVida * vVida);
        gl_FragColor = vec4(color * b * min(1.0, vVida * 3.0), 1.0);
        #include <colorspace_fragment>
        gl_FragColor.a = clamp(max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)), 0.0, 1.0);
      }`,
  });
  const puntos = new THREE.Points(g, material);
  puntos.frustumCulled = false;
  return { puntos, uEdad, uEscala };
}
