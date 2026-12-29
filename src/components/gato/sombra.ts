import * as THREE from "three";

/** Capa de three.js en la que están los objetos que dan sombra. */
const CAPA = 1;
const LADO = 2048;

/** Cuánto tapa la luz principal en un punto: 0 iluminado, 1 en sombra. */
export const glslSombra = /* glsl */ `
  #ifndef MUESTRAS
    #define MUESTRAS 8
  #endif
  uniform sampler2D uSombra;
  uniform mat4 uSombraMatriz;
  float tapada(vec3 punto, float radio, float margen, float giro) {
    vec3 q = (uSombraMatriz * vec4(punto, 1.0)).xyz * 0.5 + 0.5;
    if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 || q.z > 1.0) return 0.0;
    float suma = 0.0;
    // Espiral de muestras: el borde queda difuso, como con una lámpara grande
    for (int i = 0; i < MUESTRAS; i++) {
      float f = float(i) + 0.5;
      float a = f * 2.39996 + giro;
      vec2 d = vec2(cos(a), sin(a)) * sqrt(f / float(MUESTRAS)) * radio;
      suma += step(textureLod(uSombra, q.xy + d, 0.0).r + margen, q.z);
    }
    return suma / float(MUESTRAS);
  }
`;

/**
 * Sombra de la luz principal. Se dibuja la escena desde la luz guardando solo la
 * distancia; después cada material pregunta si algo se le atraviesa.
 */
export function crearSombra(
  renderer: THREE.WebGLRenderer,
  escena: THREE.Scene,
  alcance: number,
) {
  const crear = () => {
    const destino = new THREE.WebGLRenderTarget(LADO, LADO);
    destino.depthTexture = new THREE.DepthTexture(LADO, LADO, THREE.UnsignedIntType);
    return { destino, matriz: new THREE.Matrix4() };
  };
  // Casi siempre basta uno; dos si el gato se dibuja por partes (ver foto.ts)
  const mapas = [crear()];
  const luz = new THREE.OrthographicCamera(-alcance, alcance, alcance, -alcance, 0.1, 14);
  luz.layers.set(CAPA);
  const simple = new THREE.MeshBasicMaterial();
  const objetos: { malla: THREE.Mesh; silueta: THREE.Material; forma?: THREE.BufferGeometry }[] = [];
  const uniformes = {
    uSombra: { value: mapas[0].destino.depthTexture },
    uSombraMatriz: { value: new THREE.Matrix4() },
  };

  return {
    uniformes,
    /**
     * `silueta`: material que repite la deformación de la malla, si la tiene.
     * `forma`: la geometría para la sombra, si no es la misma que se ve.
     */
    proyecta(malla: THREE.Mesh, silueta: THREE.Material = simple, forma?: THREE.BufferGeometry) {
      malla.layers.enable(CAPA);
      objetos.push({ malla, silueta, forma });
    },
    /** Sin sombras: todo punto queda fuera del mapa. */
    apagar() {
      uniformes.uSombraMatriz.value.makeTranslation(9, 9, 9);
    },
    /** Pone la sombra que se pintó en ese mapa. */
    usar(cual: number) {
      uniformes.uSombra.value = mapas[cual].destino.depthTexture;
      uniformes.uSombraMatriz.value.copy(mapas[cual].matriz);
    },
    /** Dibuja la sombra vista desde `direccion`, alrededor de `centro`, en el mapa `cual`.
     * `solo`: el único objeto que la da, por su orden. */
    pintar(direccion: THREE.Vector3, centro: THREE.Vector3, cual = 0, solo = -1) {
      const { destino, matriz } = (mapas[cual] ??= crear());
      luz.position.copy(centro).addScaledVector(direccion, 7);
      luz.lookAt(centro);
      luz.updateMatrixWorld();
      matriz.multiplyMatrices(luz.projectionMatrix, luz.matrixWorldInverse);
      this.usar(cual);
      const dan = (n: number) => solo < 0 || n === solo;
      objetos.forEach(({ malla }, n) => dan(n) || malla.layers.disable(CAPA));
      const propios = objetos.map(({ malla }) => [malla.material, malla.geometry] as const);
      objetos.forEach(({ malla, silueta, forma }) => {
        malla.material = silueta;
        if (forma) malla.geometry = forma;
      });
      renderer.setRenderTarget(destino);
      renderer.clear();
      renderer.render(escena, luz);
      renderer.setRenderTarget(null);
      objetos.forEach(({ malla }, i) => {
        [malla.material, malla.geometry] = propios[i];
        malla.layers.enable(CAPA);
      });
    },
    /** Manda a compilar los programas de unas mallas como se usan aquí, sin dibujarlas. */
    preparar(mallas: THREE.Object3D) {
      renderer.setRenderTarget(mapas[0].destino);
      renderer.compile(mallas, luz);
      renderer.setRenderTarget(null);
    },
    soltar() {
      mapas.forEach(({ destino }) => {
        destino.depthTexture?.dispose();
        destino.dispose();
      });
      simple.dispose();
      objetos.forEach(({ silueta, forma }) => {
        silueta.dispose();
        forma?.dispose();
      });
    },
  };
}

type Sala = {
  sombra: ReturnType<typeof crearSombra>["uniformes"];
  color: THREE.ColorRepresentation;
  /** Centro y radios del círculo de luz en la pared. */
  centro: THREE.Vector2;
  radio: THREE.Vector2;
  /** Distancia de la pared detrás del gato. */
  pared: number;
  conPiso: boolean;
};

/**
 * Círculo de luz sobre la pared y el piso, con la sombra del gato. Solo suma luz a la
 * página y se desvanece antes de sus bordes: no tapa lo que haya debajo.
 */
export function crearSala({ sombra, color, centro, radio, pared, conPiso }: Sala) {
  const uFuerza = { value: 0 };
  const material = (piso: boolean) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      defines: piso ? { PISO: "" } : {},
      uniforms: {
        ...sombra,
        uFuerza,
        uColor: { value: new THREE.Color(color) },
        uCentro: { value: centro },
        uRadio: { value: radio },
      },
      vertexShader: /* glsl */ `
        varying vec3 vSitio;
        void main() {
          vSitio = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(vSitio, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vSitio;
        uniform float uFuerza;
        uniform vec3 uColor;
        uniform vec2 uCentro;
        uniform vec2 uRadio;
        ${glslSombra}
        void main() {
          float azar = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          #ifdef PISO
            float r = length((vSitio.xz - vec2(uCentro.x, 0.0)) / vec2(uRadio.x, 1.15));
            float luz = pow(smoothstep(1.0, 0.0, r), 1.3);
            float s = tapada(vSitio, 0.012, 0.004, azar * 6.283);
            // Donde el cuerpo se apoya casi no entra luz
            float junto = smoothstep(0.75, 0.2, length(vSitio.xz * vec2(0.9, 1.0) - vec2(0.0, 0.02)));
            float oscuro = max(s * 0.85, junto * 0.9);
            vec3 c = uColor * 1.5 * luz * (1.0 - oscuro);
            float a = oscuro * luz * 0.7;
          #else
            float r = length((vSitio.xy - uCentro) / uRadio);
            float luz = pow(smoothstep(1.0, 0.0, r), 1.5);
            float s = tapada(vSitio, 0.03, 0.004, azar * 6.283);
            vec3 c = uColor * luz * (1.0 - s * 0.88);
            float a = 0.0;
          #endif
          // El grano evita que el degradado oscuro se vea en franjas
          c = max(vec3(0.0), c * uFuerza + (azar - 0.5) / 255.0 * luz);
          gl_FragColor = vec4(c, a * uFuerza);
        }`,
    });
  const grupo = new THREE.Group();
  const fondo = new THREE.Mesh(new THREE.PlaneGeometry(radio.x * 2, radio.y * 2), material(false));
  fondo.position.set(centro.x, centro.y, -pared);
  fondo.renderOrder = -2;
  grupo.add(fondo);
  if (conPiso) {
    const piso = new THREE.Mesh(new THREE.PlaneGeometry(radio.x * 2, 2.3), material(true));
    piso.rotation.x = -Math.PI / 2;
    piso.position.set(centro.x, 0, 0);
    piso.renderOrder = -1;
    grupo.add(piso);
  }
  return { grupo, uFuerza };
}
