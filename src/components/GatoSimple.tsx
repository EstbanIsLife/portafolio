"use client";

import { useEffect, useEffectEvent } from "react";
import { useReducedMotion } from "motion/react";
import * as THREE from "three";

import { cuenta } from "./gato/ajustes";
import { abrirArchivo, crearRollo, situarToma, VAIVEN, type Ojos, type Toma } from "./gato/grabado";
import { amanecer } from "./gato/noche";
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
/** Sin tarjeta gráfica, cada píxel lo pone el procesador: 30 cuadros por segundo, como la cola. */
const CADA = 1000 / 30;
const DENSIDAD = 1.5;
/** Lo que dura un parpadeo, en ms. */
const PARPADEO = 230;

/**
 * El gato para navegadores sin aceleración gráfica (sin WebGL): la misma grabación de GatoLite,
 * puesta imagen sobre imagen. Los ojos también van grabados.
 */
export default function GatoSimple({ alFallar }: { alFallar: () => void }) {
  const reduce = useReducedMotion();
  const navegar = useNavegar();
  const abrirAltar = useEffectEvent(() => navegar("/altar", "Altar"));
  const fallar = useEffectEvent(alFallar);

  useEffect(() => {
    amanecer();
    const lienzo = document.createElement("canvas");
    lienzo.className = "pointer-events-none fixed left-0 top-0 z-40";
    lienzo.style.opacity = "0";
    lienzo.setAttribute("aria-hidden", "true");
    document.body.appendChild(lienzo);
    const pincel = lienzo.getContext("2d")!;

    const camara = new THREE.PerspectiveCamera(CAMPO, 1, 0.1, 50);
    const sitio = crearSitio();
    const corte = new AbortController();
    const limpiezas: (() => void)[] = [() => corte.abort()];
    let vivo = true;
    let actual = sitio.dominante();
    let margen = { x: 0, y: 0 };

    const encuadrar = () => {
      const rincon = sitio.rincones[actual];
      const e = rincon && encuadrarEn(camara, rincon, LARGO, false);
      if (!e) return;
      margen = e.margen;
      const densidad = Math.min(DENSIDAD, window.devicePixelRatio);
      lienzo.width = Math.round(e.ancho * densidad);
      lienzo.height = Math.round(e.alto * densidad);
      lienzo.style.width = `${e.ancho}px`;
      lienzo.style.height = `${e.alto}px`;
    };
    const ubicar = () => {
      const r = sitio.rincones[actual]?.getBoundingClientRect();
      if (r) lienzo.style.transform = `translate(${r.left - margen.x}px, ${r.top - margen.y}px)`;
    };
    encuadrar();

    const empezar = async () => {
      const [archivo, deOjos] = await Promise.all([
        abrirArchivo("/modelos/gato-sentado-chico.bin", corte.signal),
        abrirArchivo<Ojos>("/modelos/gato-ojos.bin", corte.signal),
      ]);
      if (!vivo) return;
      const { cuerpo, cola, cabeza } = archivo.indice;
      const { ojos, donde } = deOjos.indice;
      const igual = (i: ImageBitmap) => i;
      const cerrar = (i: ImageBitmap) => i.close();
      const rollos = {
        cuerpo: crearRollo(archivo, cuerpo.cuadros, 1, igual, cerrar),
        cola: crearRollo(archivo, cola.cuadros, 24, igual, cerrar),
        cabeza: crearRollo(archivo, cabeza.cuadros, 40, igual, cerrar),
        ojos: crearRollo(deOjos, ojos.cuadros, 90, igual, cerrar),
      };
      limpiezas.push(() => Object.values(rollos).forEach((r) => r.soltar()));

      const deCabeza = new THREE.Object3D();
      deCabeza.position.fromArray(donde);
      const mirada = crearMirada(lienzo, camara, deCabeza);
      limpiezas.push(mirada.soltar);
      let parpadeo = performance.now() + 2500;
      limpiezas.push(
        crearToques(
          (e) => lienzo.style.opacity !== "0" && sobreElGato(e, sitio.rincones[actual]),
          () => {
            parpadeo = performance.now();
          },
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

      const { columnas, filas } = cabeza;
      const { estados } = ojos;
      const total = cola.cuadros.length;
      const cerca = (v: number, n: number) =>
        THREE.MathUtils.clamp(Math.round(((v + 1) / 2) * (n - 1)), 0, n - 1);
      /** Hacia dónde va la cabeza, -1..1. */
      const giro = { x: 0, y: 0 };
      let reloj = 0;
      let deCola = 0;
      let deCara = -1;
      const llegaron = { cola: false, cabeza: false };

      /** Pone una imagen que ocupa el `marco` de una toma. */
      const poner = (
        imagen: ImageBitmap,
        toma: Toma,
        marco: ArrayLike<number> = [0, 0, 1, 1],
        aire = 1,
      ) => {
        const [x, y, w, h] = situarToma(camara, toma).sitio;
        const { width: W, height: H } = lienzo;
        // Respira a los lados, desde el eje del cuerpo
        const eje = x + (w * -toma[0]) / toma[2];
        const izquierda = eje + (x + marco[0] * w - eje) * aire;
        pincel.drawImage(
          imagen,
          izquierda * W,
          (1 - y - (marco[1] + marco[3]) * h) * H,
          marco[2] * w * aire * W,
          marco[3] * h * H,
        );
      };

      /** Pide lo que falta y dibuja. Devuelve si ya había con qué. */
      const pintar = (ahora: number, dt: number) => {
        llegaron.cola ||= cola.cuadros.every(archivo.llego);
        llegaron.cabeza ||= cabeza.cuadros.every(archivo.llego) && ojos.cuadros.every(deOjos.llego);
        if (llegaron.cola && !reduce) reloj += dt;
        const meta = llegaron.cabeza && !reduce ? mirada.mira : { x: 0, y: 0 };
        giro.x = THREE.MathUtils.damp(giro.x, meta.x, 4.5, dt);
        giro.y = THREE.MathUtils.damp(giro.y, meta.y, 4.5, dt);

        const k = Math.floor(((reloj * VAIVEN) / Math.PI / 2) * total) % total;
        rollos.cuerpo.pedir(0);
        for (let j = 0; j < 4; j++) rollos.cola.pedir((k + j) % total);
        const c = cerca(giro.x, columnas);
        const f = cerca(giro.y, filas);
        const i = f * columnas + c;
        const cara = (n: number) => rollos.cabeza.tiene(n) && rollos.ojos.tiene(n * estados);
        const pedirCara = (n: number) => {
          rollos.cabeza.pedir(n);
          rollos.ojos.pedir(n * estados);
        };
        pedirCara(i);
        if (cara(i)) {
          deCara = i;
          for (let e = 1; e < estados; e++) rollos.ojos.pedir(i * estados + e);
          // Adelanta las de al lado
          if (llegaron.cabeza) {
            if (c > 0) pedirCara(i - 1);
            if (c < columnas - 1) pedirCara(i + 1);
            if (f > 0) pedirCara(i - columnas);
            if (f < filas - 1) pedirCara(i + columnas);
          }
        }
        if (rollos.cola.tiene(k)) deCola = k;
        const fondo = rollos.cuerpo.ver(0);
        const rabo = rollos.cola.ver(deCola);
        if (!fondo || !rabo || deCara < 0) return false;
        const testa = rollos.cabeza.ver(deCara);
        if (ahora > parpadeo + PARPADEO)
          parpadeo = ahora + (Math.random() < 0.15 ? 140 : 2600 + Math.random() * 4200);
        const cierre = ahora > parpadeo ? Math.sin(((ahora - parpadeo) / PARPADEO) * Math.PI) : 0;
        const estado = Math.round(cierre * (estados - 1));
        const cuales = [deCara * estados + estado, deCara * estados];
        const cual = cuales.find(rollos.ojos.tiene);
        const mirando = cual === undefined ? undefined : rollos.ojos.ver(cual);
        if (!testa || !mirando) return false;

        pincel.clearRect(0, 0, lienzo.width, lienzo.height);
        const aire = 1 + Math.sin(reloj * 1.9) * 0.007;
        poner(fondo, cuerpo.toma, cuerpo.cuadros[0].marco, aire);
        poner(rabo, cola.toma);
        // Los ojos van detrás: se ven por los huecos de la cabeza
        poner(mirando, cabeza.toma, ojos.cuadros[cual!].marco);
        poner(testa, cabeza.toma, cabeza.cuadros[deCara].marco);
        return true;
      };

      let relevo: ReturnType<typeof crearRelevo> | undefined;
      let antes = performance.now();
      let cuadro = 0;
      const ciclo = () => {
        cuadro = requestAnimationFrame(ciclo);
        const ahora = performance.now();
        const visible = !relevo || relevo(ahora);
        if (visible) ubicar();
        if (ahora - antes < CADA - 4) return;
        const dt = Math.min(0.1, (ahora - antes) / 1000);
        antes = ahora;
        if (!visible) return;
        mirada.avanzar(ahora);
        if (!pintar(ahora, dt)) return;
        cuenta.gato++;
        relevo ??= crearRelevo(
          lienzo,
          sitio,
          (i) => {
            actual = i;
            alRedimensionar();
            pintar(performance.now(), 0);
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
      lienzo.remove();
    };
  }, [reduce]);

  return null;
}
