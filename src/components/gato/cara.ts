import * as THREE from "three";
import { LUCES } from "./pelaje";
import { glslVelo } from "./velo";

const vertexShader = /* glsl */ `
  varying vec3 vLocal;
  varying vec3 vMiraLocal;
  varying vec3 vNormal2;
  varying vec3 vMira;
  #ifdef PARPADO
    uniform float uGiro;
    varying vec2 vCuenca; // lugar dentro de la cuenca, gire lo que gire el párpado
  #endif
  void main() {
    vLocal = position;
    #ifdef PARPADO
      vCuenca = vec2(position.x, position.y * cos(uGiro) - position.z * sin(uGiro));
    #endif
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
  uniform float uAmbiente;
  ${glslVelo}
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
    float onda = ruido(a * 6.0 + 40.0) * 0.07;
    float fibras = ruido(a * 34.0 + r * 4.0 + 80.0) * 0.5 + ruido(a * 80.0 - r * 7.0 + 300.0) * 0.5;
    // Verde claro afuera, dorado alrededor de la pupila, con bordes irregulares
    vec3 iris = mix(vec3(0.42, 0.46, 0.17), vec3(0.17, 0.25, 0.1), smoothstep(0.3, 0.74, r + onda));
    iris = mix(vec3(0.6, 0.36, 0.05), iris, smoothstep(0.2, 0.46, r + onda * 1.6));
    iris *= 0.42 + 1.0 * fibras;
    // Criptas: hebras claras que cruzan el iris
    iris += vec3(0.3, 0.32, 0.12) * pow(ruido(a * 48.0 + 700.0), 5.0) * smoothstep(0.75, 0.4, r);
    // La luz entra por un lado y enciende el lado opuesto
    iris *= 0.75 + 0.55 * smoothstep(-0.5, 0.6, q.x * 0.6 - q.y);
    iris *= 1.0 - 0.94 * smoothstep(0.62, 0.8, r + onda * 0.6); // anillo oscuro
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
    // Una ventana reflejada en la córnea, con su marco
    vec3 L0 = normalize(vec3(-0.5, 0.62, 0.8));
    vec3 U = normalize(cross(vec3(0.0, 1.0, 0.0), L0));
    vec3 W = cross(L0, U);
    float frente = dot(R, L0);
    vec2 w = vec2(dot(R, U), dot(R, W)) / max(frente, 0.01);
    w.x += w.y * 0.12;
    float ventana = smoothstep(0.25, 0.21, abs(w.x)) * smoothstep(0.31, 0.27, abs(w.y)) * step(0.0, frente);
    ventana *= smoothstep(0.012, 0.026, abs(w.x)) * smoothstep(0.012, 0.026, abs(w.y + 0.03));
    color += vec3(1.0, 0.96, 0.93) * ventana * (0.75 + 0.6 * w.y);
    // Luz suave del cuarto por arriba, y la lágrima que brilla en el borde de abajo
    color += vec3(0.1, 0.085, 0.085) * smoothstep(0.1, 0.9, R.y);
    color += vec3(0.5, 0.45, 0.42) * smoothstep(0.05, 0.0, abs(vLocal.y + 0.56 - 0.16 * vLocal.x * vLocal.x)) * 0.5;
    color += vec3(1.0, 0.5, 0.42) * smoothstep(0.985, 0.995, dot(R, normalize(vec3(0.55, -0.1, 0.9)))) * 0.3;
    float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
    for (int i = 1; i < 3; i++) color += uLuzColor[i] * fresnel * 0.07 * smoothstep(-0.2, 0.6, dot(N, uLuzDir[i]));

    // A oscuras el fondo del ojo devuelve la luz: brilla el iris y la pupila queda negra
    vec3 brillo = vec3(0.16, 0.62, 0.05) * (0.55 + 0.9 * fibras) * smoothstep(0.86, 0.5, r) * (1.0 - pupila);
    color = mix(brillo, color, uAmbiente);
    // Los del ninja son amarillos y tienen luz propia
    vec3 ambar = vec3(1.7, 0.85, 0.05) * (0.45 + 0.9 * fibras) * smoothstep(0.86, 0.5, r) * (1.0 - pupila);
    ambar += vec3(0.9) * ventana * 0.6;
    vec2 velo = descubrir(0.0);
    gl_FragColor = vec4(mix(color, ambar, velo.x) + vec3(0.06, 0.55, 1.5) * velo.y * 0.5, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Párpado con pelo corto pintado, más oscuro hacia la orilla y las pestañas. */
const fragmentoParpado = /* glsl */ `
  uniform vec3 uLuzDir[3];
  uniform vec3 uLuzColor[3];
  uniform float uAmbiente;
  ${glslVelo}
  uniform float uGiro;
  varying vec3 vLocal;
  varying vec3 vNormal2;
  varying vec2 vCuenca;
  float azar(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float ruido(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(azar(i), azar(i + vec2(1, 0)), f.x), mix(azar(i + vec2(0, 1)), azar(i + 1.0), f.x), f.y);
  }
  void main() {
    vec3 N = normalize(vNormal2) * (gl_FrontFacing ? 1.0 : -1.0);
    float a = atan(vLocal.x, vLocal.z);
    float orilla = vLocal.y; // 0 en el borde que baja
    float hebras = ruido(vec2(a * 34.0 + orilla * 5.0, orilla * 7.0)) * 0.6 + ruido(vec2(a * 80.0, orilla * 12.0 + 9.0)) * 0.4;
    vec3 color = mix(vec3(0.3, 0.14, 0.055), vec3(0.74, 0.42, 0.19), hebras);
    // Hundido en la cuenca y con el filo oscuro
    color *= mix(0.3, 1.0, smoothstep(0.02, 0.2, orilla + (hebras - 0.5) * 0.08));
    color *= mix(1.0, 0.16, smoothstep(0.3, 0.8, length(vCuenca * vec2(0.9, 1.15))));
    // Cerrado del todo se ve la línea de las pestañas, curva y más baja que el centro
    float linea = abs(vCuenca.y + 0.26 - 0.3 * vCuenca.x * vCuenca.x);
    color *= mix(1.0, smoothstep(0.03, 0.12, linea + (hebras - 0.5) * 0.05), smoothstep(0.7, 1.2, uGiro));
    color = mix(color, color * vec3(0.05, 0.13, 0.45), descubrir(0.0).x);
    vec3 luz = color * vec3(0.23, 0.2, 0.22) * uAmbiente;
    for (int i = 0; i < 3; i++) luz += uLuzColor[i] * color * 0.6 * smoothstep(i == 0 ? -0.2 : 0.15, 1.0, dot(N, uLuzDir[i]));
    gl_FragColor = vec4(luz, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const rad = THREE.MathUtils.degToRad;
/** Giro del párpado con el ojo abierto. */
const ABIERTO = -42;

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
  const uGiro = { value: 0 };
  const parpado = new THREE.Mesh(
    new THREE.SphereGeometry(1.05, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader: fragmentoParpado,
      defines: { PARPADO: "" },
      uniforms: { ...LUCES, uGiro },
      side: THREE.DoubleSide,
    }),
  );
  const soporte = new THREE.Group();
  soporte.rotation.z = lado * 0.15;
  soporte.add(parpado);
  nodo.add(globo, soporte);
  // En la foto del gato, donde van los ojos queda un hueco (ver grabado.ts)
  const hueco = new THREE.ShaderMaterial({
    vertexShader: "void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "void main() { gl_FragColor = vec4(0.0); }",
    blending: THREE.NoBlending,
    side: THREE.DoubleSide,
  });
  const propios = [material, parpado.material];
  let giroPropio = 0;
  return {
    globo,
    piezas: [globo, parpado],
    /** Cambia el ojo por un hueco, siempre abierto, o lo devuelve. */
    ahuecar(si: boolean) {
      if (si) giroPropio = parpado.rotation.x;
      parpado.rotation.x = si ? rad(ABIERTO) : giroPropio;
      globo.material = si ? hueco : propios[0];
      parpado.material = si ? hueco : propios[1];
    },
    soltar: () => hueco.dispose(),
    /** 0 = abierto, 1 = cerrado */
    cerrar(c: number) {
      parpado.rotation.x = uGiro.value = rad(ABIERTO + 122 * c);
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
  // Los puntos de donde nacen los bigotes
  const poro = new THREE.SphereGeometry(0.0058, 8, 6);
  const oscuro = new THREE.MeshStandardMaterial({ color: 0x4a2a22, roughness: 0.9 });
  for (const s of [1, -1]) {
    for (let i = 0; i < 6; i++) {
      const f = i / 5;
      const fila = i % 2;
      const punto = new THREE.Mesh(poro, oscuro);
      punto.position.set(s * (0.071 + fila * 0.02), 0.166 - f * 0.045, 0.447 - fila * 0.018);
      grupo.add(punto);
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
