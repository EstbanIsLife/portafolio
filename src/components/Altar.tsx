"use client";

import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from "react";
import { useReducedMotion } from "motion/react";
import { FaPaw } from "react-icons/fa";
import type { crearEscena } from "./altar/escena";
import Boton from "./Boton";

const BUGS = [
  "Falta un punto y coma",
  "undefined is not a function",
  "En mi máquina sí funciona",
  "Bloqueado por CORS",
  "NaN de NaN",
  "Un div sin centrar",
  "Merge del viernes",
  "El console.log olvidado",
  "z-index: 9999",
  "Bucle infinito",
  "Error 500 sin mensaje",
  "Null donde no era",
];
const MIOS = "altar:mios";
const formato = new Intl.NumberFormat("es-CO");

const leerMios = () => {
  try {
    return Number(localStorage.getItem(MIOS)) || 0;
  } catch {
    return 0;
  }
};

/** El altar donde el gato sacrifica bugs. */
export default function Altar() {
  const caja = useRef<HTMLDivElement>(null);
  const escena = useRef<ReturnType<typeof crearEscena>>(null);
  const reduce = useReducedMotion();
  /** `global` es null mientras no haya base de datos: solo se cuentan los propios. */
  const [cuenta, setCuenta] = useState<{ global: number | null; mios: number; turno: number } | null>(
    null,
  );

  useEffect(() => {
    const control = new AbortController();
    fetch("/api/altar", { signal: control.signal })
      .then((r) => r.json())
      .catch(() => ({ total: null }))
      .then(({ total }: { total: number | null }) => {
        if (!control.signal.aborted) setCuenta({ global: total, mios: leerMios(), turno: 0 });
      });
    return () => control.abort();
  }, []);

  const contar = () => {
    if (!cuenta) return;
    const mios = cuenta.mios + 1;
    try {
      localStorage.setItem(MIOS, String(mios));
    } catch {
      // Sin almacenamiento, la cuenta propia dura lo que dure la visita.
    }
    setCuenta({
      global: cuenta.global === null ? null : cuenta.global + 1,
      mios,
      turno: cuenta.turno + 1,
    });
    fetch("/api/altar", { method: "POST", keepalive: true })
      .then((r) => r.json())
      .then(({ total }: { total: number | null }) => {
        // Otros visitantes también suman: se queda con el mayor.
        if (total !== null)
          setCuenta((c) => c && { ...c, global: Math.max(c.global ?? 0, total) });
      })
      .catch(() => {});
  };
  const alGolpear = useEffectEvent(contar);

  useEffect(() => {
    let vivo = true;
    import("./altar/escena").then(({ crearEscena }) => {
      if (!vivo || !caja.current) return;
      const soltar = () => {
        escena.current?.destruir();
        escena.current = null;
      };
      try {
        escena.current = crearEscena({
          caja: caja.current,
          quieto: !!reduce,
          alGolpear: () => alGolpear(),
          alCargar: () => {},
          alFallar: soltar,
        });
      } catch {
        // Sin WebGL queda el contador.
      }
    });
    return () => {
      vivo = false;
      escena.current?.destruir();
      escena.current = null;
    };
  }, [reduce]);

  const total = cuenta ? (cuenta.global ?? cuenta.mios) : null;
  const texto = total === null ? "…" : formato.format(total);

  return (
    <main className="grid min-h-svh flex-1 grid-rows-[minmax(0,1fr)_auto] gap-x-12 overflow-clip px-5 pb-8 pt-20 sm:px-8 md:landscape:grid-cols-[minmax(0,1fr)_min(52vw,100svh)] md:landscape:grid-rows-1">
      <div
        ref={caja}
        role="img"
        aria-label="El gato sentado sobre un altar de piedra con velas, vigilando un escarabajo"
        className="relative min-h-[38svh] touch-pan-y md:landscape:col-start-2 md:landscape:row-start-1"
      />
      <div className="flex flex-col justify-center md:landscape:row-start-1">
        <h1 className="apoyo text-accent-text">El altar del gato</h1>
        <p
          key={cuenta?.turno ?? -1}
          className={`titular mt-[1svh] whitespace-nowrap text-[min(20vw,calc(140vw/var(--n)),30svh)] tabular-nums md:landscape:text-[min(20vw,calc(60vw/var(--n)),30svh)] ${cuenta?.turno ? "salto" : ""}`}
          style={{ "--n": texto.length } as CSSProperties}
        >
          {texto}
        </p>
        <p className="titular text-[min(8vw,5svh)] md:landscape:text-[min(3.6vw,8svh)]">
          {total === 1 ? "Bug sacrificado" : "Bugs sacrificados"}
        </p>
        <p className="apoyo mt-[3svh]" aria-live="polite">
          <span className="block text-accent-text">Ofrenda:</span>
          {BUGS[(cuenta?.turno ?? 0) % BUGS.length]}
        </p>
        <div className="mt-[2.5svh] flex flex-wrap items-center gap-x-6 gap-y-3">
          <Boton
            icono={<FaPaw />}
            onClick={() => {
              if (escena.current && !reduce) escena.current.golpear();
              else contar();
            }}
          >
            Sacrificar bug
          </Boton>
          {cuenta && (
            <p className="dato">
              {cuenta.global === null
                ? "Por ahora solo cuenta los tuyos"
                : `Entre todos los visitantes. Tú: ${formato.format(cuenta.mios)}`}
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
