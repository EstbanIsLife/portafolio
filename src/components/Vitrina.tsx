"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useReducedMotion } from "motion/react";
import { FaArrowRight } from "react-icons/fa";
import Boton from "./Boton";
import { Rincon } from "./Segmentos";

export type Proyecto = {
  nombre: string;
  desc: string;
  /** Con qué está hecho. */
  hecho: string;
  imagen: string;
  alt: string;
  video?: string;
  enlace?: { texto: string; url: string };
  /** Página propia del proyecto. */
  ficha?: string;
};

/** Milisegundos sobre un nombre antes de cambiar: deja cruzar la lista hacia el botón. */
const INTENCION = 90;

/** Lista de nombres en grande y una pantalla que muestra el proyecto elegido. */
export default function Vitrina({ proyectos, titulo }: { proyectos: Proyecto[]; titulo: ReactNode }) {
  const [activo, setActivo] = useState(0);
  const [anterior, setAnterior] = useState(0);
  const [aLaVista, setALaVista] = useState(false);
  const pantalla = useRef<HTMLDivElement>(null);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const reduce = useReducedMotion();
  const proyecto = proyectos[activo];

  const elegir = (i: number) => {
    clearTimeout(espera.current);
    if (i === activo) return;
    setAnterior(activo);
    setActivo(i);
  };

  useEffect(() => () => clearTimeout(espera.current), []);

  // Los segmentos quedan fijos debajo del siguiente: también cuenta si ya lo taparon.
  useEffect(() => {
    const caja = pantalla.current;
    if (!caja) return;
    const seccion = caja.closest("[data-segmento]");
    const segmentos = [...document.querySelectorAll("[data-segmento]")];
    const siguiente = segmentos[segmentos.indexOf(seccion!) + 1];
    let visible = false;
    let tapada = false;
    const observador = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) {
          if (e.target === caja) visible = e.isIntersecting;
          else tapada = e.intersectionRect.height > window.innerHeight * 0.9;
        }
        setALaVista(visible && !tapada);
      },
      { threshold: [0, 0.25, 0.5, 0.75, 0.85, 0.9, 0.95, 1] },
    );
    observador.observe(caja);
    if (siguiente) observador.observe(siguiente);
    return () => observador.disconnect();
  }, []);

  // La nueva imagen sube y tapa a la anterior.
  useEffect(() => {
    if (activo === anterior || reduce) return;
    const capa = pantalla.current?.children[activo];
    const animacion = capa?.animate(
      [{ clipPath: "inset(100% 0 0 0)" }, { clipPath: "inset(0 0 0 0)" }],
      { duration: 600, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
    );
    return () => animacion?.cancel();
  }, [activo, anterior, reduce]);

  useEffect(() => {
    const videos = pantalla.current?.querySelectorAll("video") ?? [];
    for (const v of videos) {
      if (aLaVista && !reduce && v.dataset.de === String(activo)) v.play().catch(() => {});
      else v.pause();
    }
  }, [activo, aLaVista, reduce]);

  return (
    <div className="flex flex-1 flex-col gap-[2svh] md:landscape:grid md:landscape:grid-cols-[minmax(0,1fr)_min(42vw,74svh)] md:landscape:grid-rows-[auto_1fr] md:landscape:gap-x-12 md:landscape:gap-y-0">
      <div>{titulo}</div>

      <ul className="order-3 flex flex-col justify-center md:landscape:order-none md:landscape:justify-end">
        {proyectos.map(({ nombre }, i) => (
          <li key={nombre}>
            <button
              type="button"
              aria-pressed={i === activo}
              onClick={() => elegir(i)}
              onFocus={() => elegir(i)}
              onPointerEnter={(e) => {
                if (e.pointerType !== "mouse") return;
                clearTimeout(espera.current);
                espera.current = setTimeout(() => elegir(i), INTENCION);
              }}
              onPointerLeave={() => clearTimeout(espera.current)}
              className="group titular flex min-h-10 cursor-pointer items-center whitespace-nowrap text-left text-[min(7vw,5.2svh)] text-muted outline-offset-4 transition-colors duration-300 hover:text-foreground focus-visible:outline-2 focus-visible:outline-foreground aria-pressed:text-foreground md:landscape:py-[1.5svh] md:landscape:text-[min(3.5vw,8svh)]"
            >
              <span
                aria-hidden
                className="w-0 -translate-x-full overflow-hidden text-[0.7em] text-accent opacity-0 transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-aria-pressed:w-[1.5em] group-aria-pressed:translate-x-0 group-aria-pressed:opacity-100"
              >
                <FaArrowRight />
              </span>
              {nombre}
            </button>
          </li>
        ))}
      </ul>

      <div className="order-2 flex flex-col md:landscape:order-none md:landscape:col-start-2 md:landscape:row-span-2 md:landscape:row-start-1">
        {/* El gato se sienta sobre el borde de la pantalla */}
        <div className="relative md:landscape:min-h-[20svh] md:landscape:flex-1">
          <Rincon className="bottom-0 right-0 h-[12svh] w-[32vw] translate-y-[4%] md:landscape:h-full md:landscape:w-full" />
        </div>
        <div
          ref={pantalla}
          className="relative aspect-video w-full overflow-hidden rounded-2xl bg-surface ring-1 ring-line"
        >
          {proyectos.map((p, i) => (
            <div
              key={p.nombre}
              aria-hidden={i !== activo}
              className="absolute inset-0"
              style={{ zIndex: i === activo ? 2 : i === anterior ? 1 : 0 }}
            >
              <Image
                src={p.imagen}
                alt={p.alt}
                fill
                sizes="(min-width: 768px) 60vw, 100vw"
                className="object-cover"
              />
              {p.video && (
                <video
                  data-de={i}
                  src={p.video}
                  muted
                  loop
                  playsInline
                  preload="none"
                  className="absolute inset-0 size-full object-cover"
                />
              )}
            </div>
          ))}
        </div>
        {/* Altos fijos: si cambiaran con cada proyecto, moverían al gato */}
        <div aria-live="polite">
          <p className="apoyo mt-[2svh] min-h-[2.24em] text-balance">{proyecto.desc}</p>
          <div className="mt-[1svh] flex min-h-11 items-center gap-5 sm:min-h-15">
            {proyecto.ficha && (
              <Boton href={proyecto.ficha} rotulo={proyecto.nombre} icono={<FaArrowRight />}>
                Ver proyecto
              </Boton>
            )}
            {proyecto.enlace && (
              <Boton href={proyecto.enlace.url} externo icono={<FaArrowRight />}>
                {proyecto.enlace.texto}
              </Boton>
            )}
            <span className="dato text-accent-text">{proyecto.hecho}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
