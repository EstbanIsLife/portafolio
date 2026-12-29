"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { animate, useReducedMotion } from "motion/react";

/** Parte de la pantalla que debe avanzar la transición para completarse sola. */
const UMBRAL = 0.25;
/** Milisegundos sin scroll antes de acomodar la pantalla. */
const PAUSA = 130;

const limitar = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Apila segmentos de pantalla completa: cada uno se queda fijo mientras el
 * siguiente sube y lo cubre. Si el scroll se detiene a mitad de camino, la
 * transición se completa (o se devuelve) sola.
 */
export function Segmentos({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const raiz = ref.current;
    if (!raiz) return;
    const segmentos = [...raiz.querySelectorAll<HTMLElement>("[data-segmento]")];
    // Los segmentos son sticky, así que la posición real la da su marca.
    const marcas = segmentos.map((s) => s.previousElementSibling as HTMLElement);

    let cuadro = 0;
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    let ajuste: ReturnType<typeof animate> | undefined;
    let tocando = false;
    let ultimoY = window.scrollY;
    let bajando = true;

    const pintar = () => {
      cuadro = 0;
      const alto = window.innerHeight;
      const avance = marcas.map((m) => limitar(1 - m.getBoundingClientRect().top / alto));
      segmentos.forEach((s, i) => {
        s.style.setProperty("--llegada", String(avance[i]));
        s.style.setProperty("--cubierta", String(avance[i + 1] ?? 0));
      });
    };

    const medir = () => {
      // Si un segmento es más alto que la pantalla, primero se recorre entero.
      segmentos.forEach((s) => {
        s.style.top = `${Math.min(0, window.innerHeight - s.offsetHeight)}px`;
      });
      pintar();
    };

    const soltar = () => {
      clearTimeout(temporizador);
      ajuste?.stop();
      ajuste = undefined;
    };

    const acomodar = () => {
      if (reduce || tocando || document.activeElement?.matches("input, textarea")) return;
      const alto = window.innerHeight;
      const tope = marcas
        .map((m) => m.getBoundingClientRect().top)
        .find((t) => t > 1 && t < alto - 1);
      if (tope === undefined) return;
      const avance = 1 - tope / alto;
      const completar = bajando ? avance > UMBRAL : avance > 1 - UMBRAL;
      const desde = window.scrollY;
      ajuste = animate(desde, desde + (completar ? tope : tope - alto), {
        duration: 0.9,
        ease: [0.22, 1, 0.36, 1],
        onUpdate: (y) => window.scrollTo({ top: y, behavior: "instant" }),
        onComplete: () => {
          ajuste = undefined;
        },
      });
    };

    const programar = () => {
      clearTimeout(temporizador);
      temporizador = setTimeout(acomodar, PAUSA);
    };

    const alDesplazar = () => {
      if (!cuadro) cuadro = requestAnimationFrame(pintar);
      const y = window.scrollY;
      if (y !== ultimoY) bajando = y > ultimoY;
      ultimoY = y;
      if (!ajuste) programar();
    };

    const alTocar = () => {
      tocando = true;
      soltar();
    };
    const alSoltarDedo = () => {
      tocando = false;
      programar();
    };

    // Con el teclado se puede enfocar algo tapado o a medio llegar: se va a él.
    const alEnfocar = (e: FocusEvent) => {
      const destino = e.target as HTMLElement;
      const i = segmentos.findIndex((s) => s.contains(destino));
      const siguiente = marcas[i + 1];
      if (i < 0 || !destino.matches(":focus-visible")) return;
      const tapado =
        siguiente &&
        siguiente.getBoundingClientRect().top < destino.getBoundingClientRect().bottom;
      const aMedioLlegar =
        marcas[i].getBoundingClientRect().top > 1 &&
        segmentos[i].offsetHeight <= window.innerHeight;
      if (tapado || aMedioLlegar) {
        soltar();
        marcas[i].scrollIntoView({ behavior: "instant" });
      }
    };

    const observador = new ResizeObserver(medir);
    segmentos.forEach((s) => observador.observe(s));
    medir();

    const pasivo = { passive: true } as const;
    window.addEventListener("scroll", alDesplazar, pasivo);
    window.addEventListener("resize", medir);
    window.addEventListener("wheel", soltar, pasivo);
    window.addEventListener("keydown", soltar);
    window.addEventListener("pointerdown", soltar);
    window.addEventListener("touchstart", alTocar, pasivo);
    window.addEventListener("touchend", alSoltarDedo);
    window.addEventListener("touchcancel", alSoltarDedo);
    raiz.addEventListener("focusin", alEnfocar);

    return () => {
      soltar();
      cancelAnimationFrame(cuadro);
      observador.disconnect();
      window.removeEventListener("scroll", alDesplazar);
      window.removeEventListener("resize", medir);
      window.removeEventListener("wheel", soltar);
      window.removeEventListener("keydown", soltar);
      window.removeEventListener("pointerdown", soltar);
      window.removeEventListener("touchstart", alTocar);
      window.removeEventListener("touchend", alSoltarDedo);
      window.removeEventListener("touchcancel", alSoltarDedo);
      raiz.removeEventListener("focusin", alEnfocar);
    };
  }, [reduce]);

  return (
    <main ref={ref} className="flex-1">
      {children}
    </main>
  );
}

/** Sitio donde se sienta el gato de la portada (Gato.tsx) al llegar a la sección. */
export function Rincon({ className }: { className: string }) {
  return <div data-gato aria-hidden className={`pointer-events-none absolute ${className}`} />;
}

type SegmentoProps = {
  id?: string;
  /** Clases de fondo del segmento. */
  fondo?: string;
  className?: string;
  children: ReactNode;
};

/** Una pantalla completa dentro de <Segmentos>. */
export function Segmento({ id, fondo = "bg-background", className = "", children }: SegmentoProps) {
  return (
    <>
      <div id={id} data-marca />
      <section data-segmento className="segmento">
        <div className={`segmento-hoja ${fondo}`}>
          <div className={`flex min-h-svh flex-col px-5 pb-8 pt-20 sm:px-8 ${className}`}>
            {children}
          </div>
        </div>
      </section>
    </>
  );
}
