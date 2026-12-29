import * as THREE from "three";

/**
 * Cuánto se corre cada punto del gato de una postura a otra. Se dibuja la piel sola, pequeña,
 * anotando su lugar en la postura que tiene y en otras dos: A y B. Con eso GatoLite pasa de
 * una posición grabada de la cabeza a la siguiente, que está a pocos píxeles.
 */

/** Una piel y los valores de su postura. */
export type Molde = {
  malla: THREE.Mesh;
  forma: THREE.BufferGeometry;
  huesos?: THREE.Matrix4[];
  uSentado?: { value: number };
  uTiempo: { value: number };
  acostado: number;
};

/** Píxeles de la página por cada punto del mapa de movimiento. */
const GRANO = 6;
/** Marca de "aquí no hay gato" en el mapa de movimiento. */
const VACIO = 100;

/** La misma postura del pelo (ver pelaje.ts), a media altura, en el momento `m`. */
const lugar = (m: string) => /* glsl */ `
  uniform mat4 uModelo${m};
  uniform float uTiempo${m};
  uniform float uSentado${m};
  #ifdef HUESOS
    uniform mat4 uHuesos${m}[HUESOS];
  #endif
  vec4 lugar${m}() {
    vec3 base = position, norma = normal, peine = _peinado;
    float tupido = aPelo.x;
    #ifdef COLA
      float s = smoothstep(0.35, 1.0, _avance);
      base.x += sin(uTiempo${m} * 1.3 - _avance * 3.2) * 0.1 * s;
      base.z += cos(uTiempo${m} * 0.9 - _avance * 2.6) * 0.06 * s;
    #endif
    #ifdef HUESOS
      mat4 h = uHuesos${m}[int(aHueso.x)] * aPeso.x + uHuesos${m}[int(aHueso.y)] * aPeso.y
             + uHuesos${m}[int(aHueso.z)] * aPeso.z + uHuesos${m}[int(aHueso.w)] * aPeso.w;
      base = (h * vec4(base, 1.0)).xyz;
      norma = normalize(mat3(h) * norma);
      peine = mat3(h) * peine;
    #endif
    #ifdef SENTADO
      base = mix(base, _sentado, uSentado${m});
      norma = normalize(mix(norma, _normal_sentado, uSentado${m}) + 1e-4);
      peine = mix(peine, aPeinadoSentado, uSentado${m});
      tupido = mix(tupido, _luz_sentado.y, uSentado${m});
    #endif
    vec3 p = base + (norma * 0.33 * (1.0 - 0.5 * uAcostado) + peine * 0.25 * (1.05 + 0.75 * uAcostado)) * tupido * aTrama.w * 0.13;
    vec4 mundo = uModelo${m} * vec4(p, 1.0);
    mundo.y = max(mundo.y, 0.0);
    return mundo;
  }
`;

const vertexPlano =
  "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const camaraPlana = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

export function crearMovimiento(renderer: THREE.WebGLRenderer, moldes: Molde[]) {
  const cuadrado = new THREE.PlaneGeometry(2, 2);
  const mapa = (filtro: THREE.MagnificationTextureFilter) =>
    new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      minFilter: filtro,
      magFilter: filtro,
    });
  const [crudo, medio] = [mapa(THREE.NearestFilter), mapa(THREE.NearestFilter)];
  const movimiento = mapa(THREE.LinearFilter);
  const vistas = { A: { value: new THREE.Matrix4() }, B: { value: new THREE.Matrix4() } };

  const pasada = (
    fragmentShader: string,
    uniforms: Record<string, { value: unknown }>,
    defines = {},
  ) => {
    const malla = new THREE.Mesh(
      cuadrado,
      new THREE.ShaderMaterial({
        vertexShader: vertexPlano,
        fragmentShader,
        uniforms,
        defines,
        blending: THREE.NoBlending,
        depthTest: false,
        depthWrite: false,
      }),
    );
    malla.frustumCulled = false;
    return malla;
  };
  // El pelo asoma por fuera de la piel: el movimiento se extiende hacia afuera y se apaga lejos
  const extender = (de: THREE.WebGLRenderTarget, x: number, y: number, fin: string) =>
    pasada(
      /* glsl */ `
      uniform sampler2D uMapa;
      uniform ivec2 uPaso;
      void main() {
        ivec2 aqui = ivec2(gl_FragCoord.xy);
        ivec2 orilla = textureSize(uMapa, 0) - 1;
        vec4 suma = vec4(0.0);
        float peso = 0.0, cerca = 99.0;
        for (int i = -ALCANCE; i <= ALCANCE; i++) {
          vec4 m = texelFetch(uMapa, clamp(aqui + uPaso * i, ivec2(0), orilla), 0);
          if (m.x > ${VACIO / 2}.0) continue;
          float d = abs(float(i));
          // Adentro manda lo más cercano; entre la cola y el cuerpo pasa de a poco de uno a otro
          float w = 1.0 / ((1.0 + d * d) * (1.0 + d * d));
          suma += m * w;
          peso += w;
          cerca = min(cerca, d);
        }
        if (peso == 0.0) gl_FragColor = vec4(FIN);
        else gl_FragColor = suma / peso * smoothstep(float(ALCANCE), float(ALCANCE) * 0.6, cerca);
      }`,
      { uMapa: { value: de.texture }, uPaso: { value: new THREE.Vector2(x, y) } },
      { ALCANCE: 28, FIN: fin },
    );
  const horizontal = extender(crudo, 1, 0, `${VACIO}.0`);
  const vertical = extender(medio, 0, 1, "0.0");

  // La piel en tres posturas: la que se muestra (T) y la de cada foto (A y B)
  const escena = new THREE.Scene();
  escena.matrixWorldAutoUpdate = false;
  const uVista = { value: new THREE.Matrix4() };
  const pieles = moldes.map((m) => {
    const g = m.forma.attributes;
    const uniforms: Record<string, { value: unknown }> = {
      uVista,
      uVistaA: vistas.A,
      uVistaB: vistas.B,
      uAcostado: { value: m.acostado },
    };
    for (const q of ["T", "A", "B"]) {
      uniforms["uModelo" + q] = { value: new THREE.Matrix4() };
      uniforms["uTiempo" + q] = { value: 0 };
      uniforms["uSentado" + q] = { value: 1 };
      if (m.huesos) uniforms["uHuesos" + q] = { value: m.huesos.map((h) => h.clone()) };
    }
    const material = new THREE.ShaderMaterial({
      uniforms,
      defines: {
        ...(g._avance && { COLA: "" }),
        ...(m.huesos && { HUESOS: m.huesos.length }),
        ...(g._normal_sentado && { SENTADO: "" }),
      },
      vertexShader: /* glsl */ `
        attribute vec3 _peinado;
        attribute vec4 aPelo;
        attribute vec4 aTrama;
        #ifdef COLA
          attribute float _avance;
        #endif
        #ifdef HUESOS
          attribute vec4 aHueso;
          attribute vec4 aPeso;
        #endif
        #ifdef SENTADO
          attribute vec3 _sentado;
          attribute vec3 _normal_sentado;
          attribute vec3 aPeinadoSentado;
          attribute vec3 _luz_sentado;
        #endif
        uniform float uAcostado;
        uniform mat4 uVista;
        uniform mat4 uVistaA;
        uniform mat4 uVistaB;
        ${lugar("T")} ${lugar("A")} ${lugar("B")}
        varying vec3 vT;
        varying vec3 vA;
        varying vec3 vB;
        void main() {
          vec4 t = lugarT();
          vT = (uVista * t).xyw;
          vA = (uVistaA * lugarA()).xyw;
          vB = (uVistaB * lugarB()).xyw;
          gl_Position = uVista * t;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vT;
        varying vec3 vA;
        varying vec3 vB;
        void main() {
          vec2 t = vT.xy / vT.z;
          gl_FragColor = vec4(vA.xy / vA.z - t, vB.xy / vB.z - t) * 0.5;
        }`,
      blending: THREE.NoBlending,
    });
    const malla = new THREE.Mesh(m.forma, material);
    malla.frustumCulled = false;
    malla.matrixAutoUpdate = false;
    escena.add(malla);
    return { ...m, uniforms, material };
  });
  /** Anota la postura que tenga puesta el modelo. */
  const anotar = (q: string) =>
    pieles.forEach(({ malla, huesos, uTiempo, uSentado, uniforms }) => {
      (uniforms["uModelo" + q].value as THREE.Matrix4).copy(malla.matrixWorld);
      uniforms["uTiempo" + q].value = uTiempo.value;
      if (uSentado) uniforms["uSentado" + q].value = uSentado.value;
      const copias = uniforms["uHuesos" + q]?.value as THREE.Matrix4[] | undefined;
      copias?.forEach((h, i) => h.copy(huesos![i]));
    });

  return {
    textura: movimiento.texture,
    /** La postura que tiene puesta el modelo queda como la A o la B. */
    fijar(cual: "A" | "B", vista: THREE.Matrix4) {
      vistas[cual].value.copy(vista);
      anotar(cual);
    },
    /**
     * Calcula cuánto se corrió cada punto hasta la postura que tiene puesta el modelo.
     * `vista` encuadra el mapa, de `ancho` x `alto` píxeles de la página.
     */
    calcular(vista: THREE.Matrix4, ancho: number, alto: number) {
      const [w, h] = [Math.ceil(ancho / GRANO), Math.ceil(alto / GRANO)];
      if (crudo.width !== w || crudo.height !== h)
        [crudo, medio, movimiento].forEach((d) => d.setSize(w, h));
      uVista.value.copy(vista);
      anotar("T");
      renderer.setClearColor(new THREE.Color().setRGB(VACIO, 0, 0), 1);
      renderer.setRenderTarget(crudo);
      renderer.render(escena, camaraPlana);
      renderer.setRenderTarget(medio);
      renderer.render(horizontal, camaraPlana);
      renderer.setRenderTarget(movimiento);
      renderer.render(vertical, camaraPlana);
      renderer.setRenderTarget(null);
      renderer.setClearColor(0, 0);
    },
    compilar() {
      const otras = new THREE.Scene();
      otras.add(horizontal, vertical);
      return Promise.all([escena, otras].map((e) => renderer.compileAsync(e, camaraPlana)));
    },
    soltar() {
      [crudo, medio, movimiento].forEach((d) => d.dispose());
      pieles.forEach((p) => p.material.dispose());
      [horizontal, vertical].forEach((m) => m.material.dispose());
      cuadrado.dispose();
    },
  };
}
