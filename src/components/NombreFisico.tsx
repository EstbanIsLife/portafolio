"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";

// Todas las distancias van en "em" para que se sienta igual en cualquier pantalla.
const RIGIDEZ = 110; // fuerza con la que cada letra vuelve a su sitio
const FRENO = 7.5; // más bajo = rebota más
const RADIO = 1.05; // alcance del cursor
const EMPUJE = 85; // cuánto se apartan del cursor
const ARRASTRE = 9; // cuánto las lleva la velocidad del cursor
const RADIO_GOLPE = 4.5; // alcance de la onda al hacer clic
const GOLPE = 17;

type Letra = {
  el: HTMLElement;
  cx: number;
  cy: number;
  x: number;
  y: number;
  giro: number;
  vx: number;
  vy: number;
  vgiro: number;
};

/** Título cuyas letras esquivan el cursor, rebotan y vuelven a su lugar. */
export default function NombreFisico({
  lineas,
  className = "",
}: {
  lineas: string[];
  className?: string;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const titulo = ref.current;
    if (!titulo || reduce) return;

    const letras: Letra[] = [...titulo.querySelectorAll<HTMLElement>("[data-letra]")].map(
      (el) => ({ el, cx: 0, cy: 0, x: 0, y: 0, giro: 0, vx: 0, vy: 0, vgiro: 0 }),
    );
    let em = 1;
    let cuadro = 0;
    let antes = 0;
    let cursor: { x: number; y: number; t: number } | null = null;
    let velX = 0;
    let velY = 0;

    const medir = () => {
      em = parseFloat(getComputedStyle(titulo).fontSize);
      letras.forEach((l) => {
        l.cx = (l.el.offsetLeft + l.el.offsetWidth / 2) / em;
        l.cy = (l.el.offsetTop + l.el.offsetHeight / 2) / em;
      });
    };

    const paso = (dt: number) => {
      let energia = 0;
      for (const l of letras) {
        let ax = -RIGIDEZ * l.x - FRENO * l.vx;
        let ay = -RIGIDEZ * l.y - FRENO * l.vy;
        let agiro = -RIGIDEZ * l.giro - FRENO * l.vgiro;
        if (cursor) {
          const dx = l.cx + l.x - cursor.x;
          const dy = l.cy + l.y - cursor.y;
          const d = Math.hypot(dx, dy) || 0.001;
          if (d < RADIO) {
            const f = (1 - d / RADIO) ** 1.5;
            ax += f * ((dx / d) * EMPUJE + velX * ARRASTRE);
            ay += f * ((dy / d) * EMPUJE + velY * ARRASTRE);
            // Golpear la letra lejos de su centro la hace girar.
            agiro += f * (dx * velY - dy * velX) * -900 + f * (dx / d) * 1100;
          }
        }
        l.vx += ax * dt;
        l.vy += ay * dt;
        l.vgiro += agiro * dt;
        l.x += l.vx * dt;
        l.y += l.vy * dt;
        l.giro += l.vgiro * dt;
        energia = Math.max(
          energia,
          Math.abs(l.x) + Math.abs(l.y) + (Math.abs(l.vx) + Math.abs(l.vy)) / 10,
          (Math.abs(l.giro) + Math.abs(l.vgiro) / 10) / 60,
        );
      }
      return energia;
    };

    const animar = (ahora: number) => {
      const transcurrido = Math.min(0.05, (ahora - antes) / 1000);
      antes = ahora;
      // Dos pasos por cuadro mantienen estable la simulación.
      paso(transcurrido / 2);
      const energia = paso(transcurrido / 2);
      const roce = Math.exp(-transcurrido * 12);
      velX *= roce;
      velY *= roce;

      const quieto = energia < 0.002;
      for (const l of letras) {
        l.el.style.transform = quieto
          ? ""
          : `translate3d(${l.x * em}px, ${l.y * em}px, 0) rotate(${l.giro}deg)`;
        if (quieto) l.x = l.y = l.giro = l.vx = l.vy = l.vgiro = 0;
      }
      // En reposo no gasta batería: despierta con el siguiente movimiento.
      cuadro = quieto ? 0 : requestAnimationFrame(animar);
    };

    const despertar = () => {
      if (cuadro) return;
      antes = performance.now();
      cuadro = requestAnimationFrame(animar);
    };

    const ubicar = (e: PointerEvent) => {
      const caja = titulo.getBoundingClientRect();
      return {
        x: (e.clientX - caja.left) / em,
        y: (e.clientY - caja.top) / em,
        dentro:
          e.clientX > caja.left - em &&
          e.clientX < caja.right + em &&
          e.clientY > caja.top - em &&
          e.clientY < caja.bottom + em,
      };
    };

    const alMover = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const { x, y, dentro } = ubicar(e);
      if (!dentro) {
        cursor = null;
        return;
      }
      if (cursor) {
        const dt = Math.max(0.008, (e.timeStamp - cursor.t) / 1000);
        const tope = (v: number) => Math.max(-22, Math.min(22, v));
        velX = velX * 0.5 + tope((x - cursor.x) / dt) * 0.5;
        velY = velY * 0.5 + tope((y - cursor.y) / dt) * 0.5;
      }
      cursor = { x, y, t: e.timeStamp };
      despertar();
    };

    // Clic (o toque en celular): onda que lanza las letras cercanas.
    const alPresionar = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest("a, button")) return;
      const { x, y, dentro } = ubicar(e);
      if (!dentro) return;
      for (const l of letras) {
        const dx = l.cx + l.x - x;
        const dy = l.cy + l.y - y;
        const d = Math.hypot(dx, dy) || 0.001;
        const f = Math.max(0, 1 - d / RADIO_GOLPE) ** 2;
        l.vx += (dx / d) * f * GOLPE;
        l.vy += (dy / d) * f * GOLPE;
        l.vgiro += (dx / d) * f * 900;
      }
      despertar();
    };

    const alSalir = () => {
      cursor = null;
    };

    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(titulo);
    window.addEventListener("pointermove", alMover, { passive: true });
    window.addEventListener("pointerdown", alPresionar, { passive: true });
    document.documentElement.addEventListener("pointerleave", alSalir);

    return () => {
      cancelAnimationFrame(cuadro);
      observador.disconnect();
      window.removeEventListener("pointermove", alMover);
      window.removeEventListener("pointerdown", alPresionar);
      document.documentElement.removeEventListener("pointerleave", alSalir);
      letras.forEach((l) => (l.el.style.transform = ""));
    };
  }, [reduce]);

  return (
    <h1 ref={ref} className={`titular relative select-none ${className}`}>
      <span className="sr-only">{lineas.join(" ")}</span>
      {lineas.map((linea) => (
        <span key={linea} aria-hidden className="block whitespace-pre">
          {[...linea].map((letra, i) =>
            letra === " " ? (
              " "
            ) : (
              <span key={i} data-letra className="inline-block">
                {letra}
              </span>
            ),
          )}
        </span>
      ))}
    </h1>
  );
}
