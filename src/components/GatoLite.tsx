"use client";

import { useEffect, useEffectEvent } from "react";
import { useReducedMotion } from "motion/react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

import { cuenta } from "./gato/ajustes";
import { iluminar, vestirGato } from "./gato/gato";
import { abrirArchivo, cargarGrabado, GRABANDO } from "./gato/grabado";
import { amanecer } from "./gato/noche";
import { crearPaseo } from "./gato/paseo";
import {
  CAMPO,
  crearMirada,
  crearRelevo,
  crearSitio,
  crearToques,
  encuadrarEn,
  sobreElGato,
} from "./gato/sitio";
import { useNavegar } from "./Transicion";

/** Lo que ocupa la grabación a cada lado del gato, en unidades del modelo. */
const LARGO = 1.7;
/** Píxeles por unidad del modelo desde los que hace falta la grabación grande. */
const GRANDE = 270;
/** El lienzo no lleva más píxeles que estos por punto de la página. */
const DENSIDAD = 2;

/**
 * El gato de la versión Lite: una grabación del de Gato3D, sentado, que sigue el cursor con la
 * mirada. No camina: al cambiar de sección se borra y aparece en la siguiente.
 */
type Props = {
  alFallar: () => void;
  /** Se llama si el navegador no tiene aceleración gráfica. */
  sinGrafica: () => void;
};

export default function GatoLite({ alFallar, sinGrafica }: Props) {
  const reduce = useReducedMotion();
  const navegar = useNavegar();
  const abrirAltar = useEffectEvent(() => navegar("/altar", "Altar"));
  const fallar = useEffectEvent(alFallar);
  const rendirse = useEffectEvent(sinGrafica);

  useEffect(() => {
    amanecer();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: false,
        failIfMajorPerformanceCaveat: true,
      });
    } catch {
      const id = setTimeout(() => rendirse());
      return () => clearTimeout(id);
    }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const lienzo = renderer.domElement;
    // Fijo sobre las secciones (y debajo del menú): pasa de una a otra sin volver a armarse
    lienzo.className = "pointer-events-none fixed left-0 top-0 z-40";
    lienzo.style.opacity = "0";
    lienzo.setAttribute("aria-hidden", "true");
    document.body.appendChild(lienzo);

    const escena = new THREE.Scene();
    const camara = new THREE.PerspectiveCamera(CAMPO, 1, 0.1, 50);
    iluminar(escena);
    const sitio = crearSitio();
    const corte = new AbortController();
    const limpiezas: (() => void)[] = [() => corte.abort()];
    let vivo = true;
    let actual = sitio.dominante();
    let margen = { x: 0, y: 0 };
    let unidad = 0;

    const encuadrar = () => {
      const rincon = sitio.rincones[actual];
      const e = rincon && encuadrarEn(camara, rincon, LARGO, false);
      if (!e) return;
      ({ margen, unidad } = e);
      renderer.setPixelRatio(Math.min(DENSIDAD, window.devicePixelRatio));
      renderer.setSize(e.ancho, e.alto);
    };
    const ubicar = () => {
      const r = sitio.rincones[actual]?.getBoundingClientRect();
      if (r) lienzo.style.transform = `translate(${r.left - margen.x}px, ${r.top - margen.y}px)`;
    };
    encuadrar();

    const empezar = async () => {
      const nitidez = unidad * Math.min(DENSIDAD, window.devicePixelRatio);
      const ruta = `/modelos/gato-sentado${nitidez > GRANDE ? "" : "-chico"}.bin`;
      const [{ scene: gato }, archivo] = await Promise.all([
        new GLTFLoader().loadAsync("/modelos/gato.glb"),
        abrirArchivo(ruta, corte.signal),
      ]);
      if (!vivo) return;
      // Se viste casi sin pelo: solo hacen falta la piel de la cabeza y los ojos
      const cuerpo = vestirGato(
        gato,
        {
          uniformes: { uSombra: { value: null! }, uSombraMatriz: { value: new THREE.Matrix4() } },
          proyecta: () => {},
        },
        undefined,
        undefined,
        1e-4,
      );
      escena.add(gato);
      crearPaseo(cuerpo).sentar();
      const grabado = await cargarGrabado(archivo, renderer, escena, cuerpo);
      if (!vivo) return grabado.soltar();
      limpiezas.push(() => grabado.soltar());

      const mirada = crearMirada(lienzo, camara, cuerpo.cabeza);
      limpiezas.push(mirada.soltar);
      limpiezas.push(
        crearToques(
          (e) => lienzo.style.opacity !== "0" && sobreElGato(e, sitio.rincones[actual]),
          cuerpo.parpadear,
          () => abrirAltar(),
        ),
      );
      const alRedimensionar = () => {
        encuadrar();
        ubicar();
      };
      const observador = new ResizeObserver(alRedimensionar);
      sitio.rincones.forEach((r) => r && observador.observe(r));
      window.addEventListener("resize", alRedimensionar);
      limpiezas.push(() => {
        observador.disconnect();
        window.removeEventListener("resize", alRedimensionar);
      });
      const alPerder = () => fallar();
      lienzo.addEventListener("webglcontextlost", alPerder);
      limpiezas.push(() => lienzo.removeEventListener("webglcontextlost", alPerder));

      if (GRABANDO) {
        // Lo llama gato-src/grabar.mjs
        const donde = cuerpo.cabeza.getWorldPosition(new THREE.Vector3()).toArray();
        return void Object.assign(window, { ojear: grabado.ojear, donde });
      }

      const alFrente = { x: 0, y: 0 };
      let relevo: ReturnType<typeof crearRelevo> | undefined;
      let antes = performance.now();
      let cuadro = 0;
      const ciclo = () => {
        cuadro = requestAnimationFrame(ciclo);
        const ahora = performance.now();
        const dt = Math.min(0.1, (ahora - antes) / 1000);
        antes = ahora;
        if (relevo && !relevo(ahora)) return;
        mirada.avanzar(ahora);
        const sigue = grabado.completa && !reduce;
        cuerpo.animar(ahora, dt, sigue ? mirada.mira : alFrente);
        if (!grabado.preparar(reduce ? 0 : dt)) return;
        ubicar();
        grabado.dibujar(camara, ahora, renderer.getPixelRatio());
        cuenta.gato++;
        relevo ??= crearRelevo(
          lienzo,
          sitio,
          (i) => {
            actual = i;
            alRedimensionar();
          },
          actual,
        );
        if (lienzo.dataset.listo) return;
        lienzo.dataset.listo = "1";
        lienzo.style.transition = "opacity 700ms";
        lienzo.style.opacity = "1";
      };
      ciclo();
      limpiezas.push(() => cancelAnimationFrame(cuadro));
    };
    empezar().catch((e) => {
      if (!vivo) return;
      console.warn(e);
      fallar();
    });

    return () => {
      vivo = false;
      limpiezas.forEach((f) => f());
      escena.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      });
      renderer.dispose();
      renderer.forceContextLoss();
      lienzo.remove();
    };
  }, [reduce]);

  return null;
}
