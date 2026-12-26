"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useReducedMotion } from "motion/react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

import { peinar, ponerPelo, type Peine } from "./gato/pelaje";
import { crearBigotes, crearOjo } from "./gato/cara";
import { crearCola, crearEsqueleto, pesar } from "./gato/esqueleto";
import { crearPaseo } from "./gato/paseo";

// Encuadre, en unidades del modelo (el gato mide unos 2,6 de alto).
const ALTO_VISTA = 2.56;
const ANCHO_VISTA = 2.35;
const CENTRO = new THREE.Vector3(0.1, 1.11, 0);
const CAMPO = 22;

const GIRO_MAX = 0.72;
const INCLINACION_MAX = 0.36;
/** Lo que ocupa el gato a cada lado cuando camina, con la cola. */
const LARGO_GATO = 1.5;
/** Avance de otra sección a partir del cual el gato se va. */
const SE_VA = 0.08;
/** Milisegundos que manda una sección antes de que entre: si solo va de paso, no se asoma. */
const ESPERA = 130;

const flujo = new THREE.Vector3();
const NARIZ = new THREE.Vector3(0, 0.17, 0.46);

// Hacia dónde crece el pelo en cada zona.
const peinarCabeza: Peine = (p) => {
  flujo.copy(p).sub(NARIZ).normalize();
  if (p.y > 0.42) flujo.set(p.x * 1.5, 1, -0.2);
  if (p.y < 0.12) flujo.y -= (0.12 - p.y) * 8;
  return flujo;
};
const peinarSentado: Peine = (p) =>
  p.y < 0.14
    ? flujo.set(0, -0.3, 1) // Con remolinos leves: el pelo largo nunca cae perfectamente recto.
    : flujo.set(
        p.x * 0.5 +
          Math.sin(p.y * 8 + p.x * 6) * 0.22 +
          Math.sin(p.y * 19 - p.x * 15) * 0.12,
        -1,
        p.z < -0.2 ? -0.5 : 0.08,
      );
const peinarPie: Peine = (p) =>
  p.y < 0.42
    ? flujo.set(0, -1, p.y < 0.14 ? 0.8 : -0.15)
    : flujo.set(
        Math.sin(p.z * 8 + p.y * 6) * 0.2,
        -0.55 + Math.sin(p.z * 17 - p.x * 12) * 0.12,
        p.z > 0.35 ? -0.35 : -1,
      );

function iluminar(escena: THREE.Scene) {
  // Solo para nariz, párpados y bigotes: el pelo y los ojos calculan su propia luz.
  const luz = (color: number, fuerza: number, x: number, y: number, z: number) => {
    const l = new THREE.DirectionalLight(color, fuerza);
    l.position.set(x, y, z);
    escena.add(l);
  };
  escena.add(new THREE.HemisphereLight(0xffffff, 0x330000, 0.5));
  luz(0xfff0ea, 2.2, -2.2, 3.2, 4);
  luz(0xff1a0c, 5, 3.4, 2.2, -1.6);
  luz(0xff1a0c, 4, -3.4, 2.4, -1.8);
}

/**
 * Gato con pelo que sigue el cursor y acompaña el recorrido: al cambiar de sección
 * sale caminando por la derecha y vuelve a entrar en la nueva. Se sienta en el
 * [data-gato] de cada segmento. El modelo sale de gato-src/gato.py.
 */
export default function Gato3D() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [fallo, setFallo] = useState(false);

  useEffect(() => {
    const caja = ref.current;
    if (!caja) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      const id = setTimeout(() => setFallo(true));
      return () => clearTimeout(id);
    }
    // Se dibuja al doble y se reduce: los pelos finos quedan suaves.
    let escala = 2;
    renderer.setPixelRatio(escala);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const lienzo = renderer.domElement;
    // Fijo sobre las secciones (y debajo del menú): así puede cruzar de una a otra.
    lienzo.className =
      "pointer-events-none fixed left-0 top-0 z-40 opacity-0 transition-opacity duration-1000";
    lienzo.setAttribute("aria-hidden", "true");
    document.body.appendChild(lienzo);

    const escena = new THREE.Scene();
    const camara = new THREE.PerspectiveCamera(CAMPO, 1, 0.1, 50);
    iluminar(escena);
    const segmentos = [...document.querySelectorAll<HTMLElement>("[data-segmento]")];
    const rincones = segmentos.map((s) => s.querySelector<HTMLElement>("[data-gato]"));

    let vivo = true;
    let cuadro = 0;
    /** Sección en la que está el gato. */
    let actual = 0;
    let bordeDerecho = 3;
    const margen = { x: 0, y: 0 };

    /**
     * Encuadra el gato en el rincón de la sección actual. El lienzo es más ancho que
     * el rincón: llega al borde de la pantalla, por donde el gato entra y sale.
     */
    const encuadrar = () => {
      const rincon = rincones[actual];
      const w = rincon?.offsetWidth;
      const h = rincon?.offsetHeight;
      if (!rincon || !w || !h) return;
      const tan = Math.tan(THREE.MathUtils.degToRad(CAMPO / 2));
      const distancia = Math.max(ALTO_VISTA, (ANCHO_VISTA * h) / w) / 2 / tan;
      const unidad = h / (2 * tan * distancia); // píxeles por unidad del modelo
      const { left } = rincon.getBoundingClientRect();
      const derecha = Math.max(w, document.documentElement.clientWidth - left);
      margen.x = Math.ceil(Math.max(0, LARGO_GATO * unidad - w / 2));
      margen.y = Math.ceil(h * 0.08);
      const ancho = Math.ceil(derecha + margen.x);
      const alto = h + margen.y * 2;
      renderer.setSize(ancho, alto);
      camara.aspect = w / h;
      camara.position.set(CENTRO.x, CENTRO.y + 0.35, distancia);
      camara.lookAt(CENTRO);
      camara.setViewOffset(w, h, -margen.x, -margen.y, ancho, alto);
      bordeDerecho = CENTRO.x + (derecha - w / 2) / unidad + LARGO_GATO;
    };

    /** Pega el lienzo al rincón, que puede moverse si la sección es más alta que la pantalla. */
    const ubicar = () => {
      const r = rincones[actual]?.getBoundingClientRect();
      if (r)
        lienzo.style.transform = `translate(${r.left - margen.x}px, ${r.top - margen.y}px)`;
    };

    const avanceDe = (i: number, nombre: string) =>
      Number(segmentos[i]?.style.getPropertyValue(nombre) || 0);
    /** La sección que ocupa más pantalla. */
    const dominante = () => {
      for (let i = segmentos.length - 1; i > 0; i--)
        if (avanceDe(i, "--llegada") > 0.5) return i;
      return 0;
    };
    /** Cuánto le falta (o ya le quitaron) a una sección para ocupar toda la pantalla. */
    const desvio = (i: number) =>
      Math.max(avanceDe(i, "--cubierta"), i ? 1 - avanceDe(i, "--llegada") : 0);
    const aLaVista = (i: number) => {
      const r = rincones[i]?.getBoundingClientRect();
      return !!r && r.top > -r.height && r.bottom < window.innerHeight + r.height * 0.3;
    };

    let alRedimensionar = () => {};
    const observador = new ResizeObserver(() => alRedimensionar());

    // A dónde mira, en el rango -1..1 desde la cabeza.
    const mira = { x: 0, y: 0 };
    let ultimoGesto = -Infinity;
    let cabeza: THREE.Object3D | undefined;
    const enPantalla = new THREE.Vector3();

    const alMover = (e: PointerEvent) => {
      if (!cabeza) return;
      const r = lienzo.getBoundingClientRect();
      cabeza.getWorldPosition(enPantalla).project(camara);
      const cx = r.left + ((enPantalla.x + 1) / 2) * r.width;
      const cy = r.top + ((1 - enPantalla.y) / 2) * r.height - r.height * 0.12;
      const alcance = Math.max(320, window.innerWidth * 0.4);
      mira.x = THREE.MathUtils.clamp((e.clientX - cx) / alcance, -1, 1);
      mira.y = THREE.MathUtils.clamp((e.clientY - cy) / (alcance * 0.75), -1, 1);
      ultimoGesto = performance.now();
    };

    new GLTFLoader().load(
      "/modelos/gato.glb",
      ({ scene: gato }) => {
        if (!vivo) return;
        const nodo = (n: string) => gato.getObjectByName(n)!;
        const cuerpo = nodo("Cuerpo") as THREE.Mesh;
        const craneo = nodo("Cabeza") as THREE.Mesh;
        cabeza = craneo;
        const uTiempo = { value: 0 };
        const uSentado = { value: 1 };
        const esqueleto = crearEsqueleto();
        const mallaCola = nodo("Cola") as THREE.Mesh;
        const cola = crearCola(mallaCola.geometry);
        pesar(cuerpo.geometry);
        const { _sentado, _normal_sentado } = cuerpo.geometry.attributes;
        cuerpo.geometry.setAttribute(
          "aPeinadoSentado",
          peinar(_sentado, _normal_sentado, peinarSentado),
        );
        const ajustarCapas = [
          ponerPelo(cuerpo, 24, uTiempo, peinarPie, {
            uHuesos: { value: esqueleto.matrices },
            uSentado,
          }),
          ponerPelo(mallaCola, 22, uTiempo, undefined, {
            uHuesos: { value: cola.matrices },
          }),
          ponerPelo(craneo, 16, uTiempo, peinarCabeza),
        ];
        const nariz = nodo("Nariz") as THREE.Mesh;
        nariz.geometry.computeVertexNormals();
        nariz.material = new THREE.MeshPhysicalMaterial({
          color: 0xb86a5c,
          roughness: 0.42,
          clearcoat: 0.5,
          clearcoatRoughness: 0.35,
        });
        const ojos = [crearOjo(nodo("OjoL")), crearOjo(nodo("OjoR"))];
        ojos.forEach((o) => o.cerrar(0));
        craneo.add(crearBigotes());
        escena.add(gato);
        const paseo = crearPaseo({
          gato,
          cabeza: craneo,
          uSentado,
          cola,
          esqueleto,
        });
        // Se dibuja una vez, aún invisible: así no se traba al aparecer.
        encuadrar();
        renderer.render(escena, camara);

        const llegar = (i: number, caminando: boolean) => {
          actual = i;
          encuadrar();
          ubicar();
          if (caminando) paseo.entrar(bordeDerecho);
          else paseo.sentar();
        };
        alRedimensionar = () => {
          encuadrar();
          paseo.ponerBorde(bordeDerecho);
          if (paseo.estado !== "fuera") ubicar();
          renderer.render(escena, camara);
        };
        rincones.forEach((r) => r && observador.observe(r));
        window.addEventListener("resize", alRedimensionar);
        const inicio = dominante();
        // En la portada ya está sentado; si la página abre en otra sección, entra.
        if (inicio === 0) llegar(0, false);
        lienzo.style.opacity = "1";

        if (reduce) {
          // Sin caminatas: aparece sentado en la sección que se está viendo.
          const quieto = () => {
            cuadro = requestAnimationFrame(quieto);
            const i = dominante();
            const visible = desvio(i) < 0.01 && !!rincones[i];
            lienzo.style.visibility = visible ? "visible" : "hidden";
            if (!visible) return;
            if (i !== actual || paseo.estado === "fuera") {
              llegar(i, false);
              renderer.render(escena, camara);
            }
            ubicar();
          };
          renderer.render(escena, camara);
          quieto();
          return;
        }

        const { damp } = THREE.MathUtils;
        let antes = performance.now();
        let parpadeo = antes + 2500;
        let distraccion = 0;
        let pupila = 0.2;
        let cuadros = 0;
        let acumulado = 0;
        let nivel = 0;
        const medirDesde = antes + 1500;

        // Si el equipo no da abasto, baja la calidad por pasos.
        const medirRitmo = (ms: number) => {
          // Mientras la página termina de cargar todo va lento: no cuenta.
          if (ms > 250 || nivel >= 3 || antes < medirDesde) return;
          acumulado += ms;
          if (++cuadros < 45) return;
          const promedio = acumulado / cuadros;
          cuadros = acumulado = 0;
          if (promedio < 24) return;
          nivel++;
          escala = [2, 1.5, 1.25, 1][nivel];
          const capas = [1, 0.85, 0.7, 0.55][nivel];
          renderer.setPixelRatio(escala);
          ajustarCapas.forEach((f) => f(capas));
        };

        const dibujar = () => {
          const ahora = performance.now();
          medirRitmo(ahora - antes);
          const dt = Math.min(0.05, (ahora - antes) / 1000);
          const t = ahora / 1000;
          antes = ahora;
          paseo.avanzar(dt);

          // Sin cursor (celular) o tras un rato quieto, mira alrededor.
          if (ahora - ultimoGesto > 5000 && ahora > distraccion) {
            mira.x = Math.random() * 1.6 - 0.9;
            mira.y = Math.random() * 0.8 - 0.3;
            distraccion = ahora + 1800 + Math.random() * 2600;
          }

          // Los ojos llegan primero y la cabeza los sigue.
          uTiempo.value = t % 1000;
          ojos.forEach(({ globo }) => {
            globo.rotation.y = damp(globo.rotation.y, mira.x * 0.34, 14, dt);
            globo.rotation.x = damp(globo.rotation.x, mira.y * 0.2, 14, dt);
          });
          const giro = craneo.rotation;
          // De lado no alcanza a girar del todo hacia el cursor: solo voltea a ver.
          const cuello = THREE.MathUtils.clamp(
            (mira.x * GIRO_MAX - paseo.rumbo * 0.55) * (1 - paseo.correr * 0.85),
            -GIRO_MAX - 0.15,
            GIRO_MAX + 0.15,
          );
          giro.y = damp(giro.y, cuello, 4.5 + paseo.correr * 6, dt);
          giro.x = damp(giro.x, mira.y * INCLINACION_MAX, 4.5, dt);
          giro.z = damp(giro.z, -mira.x * 0.09, 3.5, dt);
          cuerpo.rotation.y = damp(cuerpo.rotation.y, mira.x * 0.06, 3, dt);
          cuerpo.scale.x = cuerpo.scale.z = 1 + Math.sin(t * 1.9) * 0.007;

          // Con el cursor cerca, la pupila se agranda como cuando va a cazar.
          const cerca = 1 - Math.min(1, Math.hypot(mira.x, mira.y) * 1.6);
          pupila = damp(pupila, 0.2 + cerca * 0.14, 3, dt);
          if (ahora > parpadeo + 230) {
            parpadeo = ahora + (Math.random() < 0.15 ? 140 : 2600 + Math.random() * 4200);
          }
          const cierre =
            ahora > parpadeo ? Math.sin(((ahora - parpadeo) / 230) * Math.PI) : 0;
          ojos.forEach((o) => {
            o.cerrar(Math.max(0, cierre));
            o.dilatar(pupila);
          });

          renderer.render(escena, camara);
        };

        let vista = -1;
        let desde = 0;
        /** Si la sección ya llegó a quedar completa con el gato en ella. */
        let instalado = inicio === 0;
        const ciclo = () => {
          cuadro = requestAnimationFrame(ciclo);
          const i = dominante();
          const falta = desvio(i);
          if (i !== vista) {
            vista = i;
            desde = performance.now();
          }
          if (i === actual && falta < 0.02) instalado = true;
          if (i !== actual || (instalado && falta > SE_VA)) paseo.salir();
          // No espera a que la sección termine de subir: llega con ella.
          if (
            paseo.estado === "fuera" &&
            falta < 0.45 &&
            performance.now() - desde > ESPERA &&
            aLaVista(i)
          ) {
            llegar(i, true);
            instalado = false;
          }
          if (paseo.estado !== "saliendo" && paseo.estado !== "fuera") ubicar();
          const visible =
            paseo.estado !== "fuera" && (paseo.estado !== "quieto" || aLaVista(actual));
          lienzo.style.visibility = visible ? "visible" : "hidden";
          if (visible) dibujar();
          else antes = performance.now();
        };
        ciclo();
        window.addEventListener("pointermove", alMover, { passive: true });
        window.addEventListener("pointerdown", alMover, { passive: true });
      },
      undefined,
      () => vivo && setFallo(true),
    );

    return () => {
      vivo = false;
      cancelAnimationFrame(cuadro);
      observador.disconnect();
      window.removeEventListener("resize", alRedimensionar);
      window.removeEventListener("pointermove", alMover);
      window.removeEventListener("pointerdown", alMover);
      escena.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      renderer.dispose();
      renderer.forceContextLoss();
      lienzo.remove();
    };
  }, [reduce]);

  if (fallo) {
    // Sin WebGL queda la foto de siempre.
    return (
      <div className="relative mx-auto aspect-square h-full overflow-hidden rounded-full md:landscape:mt-[12%] md:landscape:h-3/4">
        <Image
          src="/Foto_Perfil.jpg"
          alt="Foto de perfil de Jaime Esteban Huertas Leguizamo"
          fill
          sizes="40vw"
          className="object-cover"
        />
      </div>
    );
  }

  return (
    <div
      ref={ref}
      data-gato
      role="img"
      aria-label="Gato blanco y naranja que sigue el cursor con la mirada y te acompaña por la página"
      className="relative h-full w-full"
    />
  );
}
