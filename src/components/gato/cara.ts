import * as THREE from "three";
import { LUCES } from "./pelaje";

const vertexShader = /* glsl */ `
  varying vec3 vLocal;
  varying vec3 vMiraLocal;
  varying vec3 vNormal2;
  varying vec3 vMira;
  void main() {
    vLocal = position;
    vec4 mundo = modelMatrix * vec4(position, 1.0);
    vMira = cameraPosition - mundo.xyz;
    vMiraLocal = transpose(mat3(modelMatrix)) * vMira;
    vNormal2 = mat3(modelMatrix) * normal;
    gl_Position = projectionMatrix * viewMatrix * mundo;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uLuzDir[3];
  uniform vec3 uLuzColor[3];
  uniform float uPupila;
  varying vec3 vLocal;
  varying vec3 vMiraLocal;
  varying vec3 vNormal2;
  varying vec3 vMira;

  float azar(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float ruido(float x) {
    float i = floor(x), f = fract(x);
    return mix(azar(i), azar(i + 1.0), f * f * (3.0 - 2.0 * f));
  }

  void main() {
    vec3 N = normalize(vNormal2);
    vec3 V = normalize(vMira);
    vec3 v = normalize(vMiraLocal);
    // El iris está detrás de la córnea: se desplaza al mirarlo de lado.
    vec2 q = normalize(vLocal).xy - v.xy * 0.16;
    float r = length(q);
    float a = atan(q.y, q.x);

    // Fibras del iris
    float fibras = ruido(a * 22.0 + r * 3.0 + 80.0) * 0.6 + ruido(a * 55.0 - r * 5.0 + 200.0) * 0.4;
    vec3 iris = mix(vec3(0.66, 0.66, 0.2), vec3(0.3, 0.42, 0.14), smoothstep(0.16, 0.72, r));
    iris *= 0.5 + 0.85 * fibras;
    iris += vec3(0.2, 0.17, 0.02) * smoothstep(0.34, 0.1, r) * fibras;
    iris *= 1.0 - smoothstep(0.7, 0.88, r); // anillo oscuro
    vec3 color = iris;

    // Pupila vertical
    float alto = 0.62;
    float ancho = uPupila * sqrt(max(0.0, 1.0 - (q.y * q.y) / (alto * alto)));
    float pupila = 1.0 - smoothstep(ancho - 0.025, ancho + 0.03, abs(q.x));
    pupila *= 1.0 - smoothstep(alto - 0.04, alto, abs(q.y));
    color = mix(color, vec3(0.0), pupila);

    // El párpado de arriba hace sombra
    color *= mix(0.25, 1.0, smoothstep(0.72, 0.3, vLocal.y));
    color *= 1.35;

    // Reflejos húmedos
    vec3 R = reflect(-V, N);
    color += vec3(1.0, 0.95, 0.92) * smoothstep(0.972, 0.985, dot(R, normalize(vec3(-0.5, 0.62, 0.8)))) * 0.95;
    color += vec3(1.0, 0.5, 0.42) * smoothstep(0.985, 0.995, dot(R, normalize(vec3(0.55, -0.1, 0.9)))) * 0.3;
    float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
    for (int i = 1; i < 3; i++) color += uLuzColor[i] * fresnel * 0.07 * smoothstep(-0.2, 0.6, dot(N, uLuzDir[i]));

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const rad = THREE.MathUtils.degToRad;

/** Globo ocular que gira y párpado que lo cubre, dentro del nodo del modelo. */
export function crearOjo(nodo: THREE.Object3D) {
  // El borde del párpado sube hacia afuera, como en los felinos.
  const lado = Math.sign(nodo.position.x);
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { ...LUCES, uPupila: { value: 0.13 } },
  });
  const globo = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material);
  const parpado = new THREE.Mesh(
    new THREE.SphereGeometry(1.05, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0xc79a68,
      roughness: 0.75,
      side: THREE.DoubleSide,
    }),
  );
  const soporte = new THREE.Group();
  soporte.rotation.z = lado * 0.15;
  soporte.add(parpado);
  nodo.add(globo, soporte);
  return {
    globo,
    /** 0 = abierto, 1 = cerrado */
    cerrar(c: number) {
      parpado.rotation.x = rad(-42 + 122 * c);
    },
    dilatar(p: number) {
      material.uniforms.uPupila.value = p;
    },
  };
}

/** Bigotes y cejas: pelos largos, curvos y afinados hacia la punta. */
export function crearBigotes() {
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.4,
    transparent: true,
    opacity: 0.85,
  });
  const grupo = new THREE.Group();
  const pelo = (de: THREE.Vector3, a: THREE.Vector3, caida: number, grueso: number) => {
    const medio = de.clone().lerp(a, 0.5);
    medio.y += caida;
    const curva = new THREE.QuadraticBezierCurve3(de, medio, a);
    const tramos = 18;
    const g = new THREE.TubeGeometry(curva, tramos, grueso, 5);
    const pos = g.attributes.position;
    const p = new THREE.Vector3();
    for (let i = 0; i <= tramos; i++) {
      const c = curva.getPointAt(i / tramos);
      for (let j = 0; j <= 5; j++) {
        const k = i * 6 + j;
        p.fromBufferAttribute(pos, k).sub(c);
        p.multiplyScalar(1 - 0.85 * (i / tramos)).add(c);
        pos.setXYZ(k, p.x, p.y, p.z);
      }
    }
    grupo.add(new THREE.Mesh(g, material));
  };
  for (const s of [1, -1]) {
    for (let i = 0; i < 6; i++) {
      const f = i / 5;
      const fila = i % 2;
      pelo(
        new THREE.Vector3(
          s * (0.066 + fila * 0.018),
          0.165 - f * 0.045,
          0.44 - fila * 0.02,
        ),
        new THREE.Vector3(
          s * (0.47 + 0.07 * Math.sin(i * 2.3)),
          0.25 - f * 0.29,
          0.34 - fila * 0.07,
        ),
        0.045 - f * 0.01,
        0.0034,
      );
    }
    for (let i = 0; i < 3; i++) {
      pelo(
        new THREE.Vector3(s * (0.09 + i * 0.018), 0.36, 0.32),
        new THREE.Vector3(s * (0.13 + i * 0.07), 0.6 - i * 0.03, 0.36),
        0.02,
        0.0024,
      );
    }
  }
  return grupo;
}
