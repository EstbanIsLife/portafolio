"use client";

import Image from "next/image";
import { useRef, useState, type CSSProperties, type PointerEvent } from "react";

type Lado = { src: string; alt: string; rotulo: string };

/** Dos imágenes con el mismo encuadre y una línea que se arrastra para compararlas. */
export default function Comparador({ antes, despues }: { antes: Lado; despues: Lado }) {
  const caja = useRef<HTMLDivElement>(null);
  const [corte, setCorte] = useState(50);

  const mover = (e: PointerEvent) => {
    if (!caja.current) return;
    const { left, width } = caja.current.getBoundingClientRect();
    setCorte(Math.min(100, Math.max(0, ((e.clientX - left) / width) * 100)));
  };

  return (
    <div>
      <div
        ref={caja}
        style={{ "--corte": `${corte}%` } as CSSProperties}
        className="relative aspect-video w-full cursor-ew-resize touch-pan-y select-none overflow-hidden rounded-2xl bg-surface ring-1 ring-line has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-foreground"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          mover(e);
        }}
        onPointerMove={(e) => {
          // Con mouse basta pasar por encima; con el dedo hay que arrastrar
          if (e.pointerType === "mouse" || e.currentTarget.hasPointerCapture(e.pointerId)) mover(e);
        }}
      >
        <Image
          src={despues.src}
          alt={despues.alt}
          fill
          draggable={false}
          sizes="(min-width: 768px) 60vw, 100vw"
          className="object-cover"
        />
        <Image
          src={antes.src}
          alt={antes.alt}
          fill
          draggable={false}
          sizes="(min-width: 768px) 60vw, 100vw"
          className="object-cover [clip-path:inset(0_calc(100%-var(--corte))_0_0)]"
        />
        <span
          aria-hidden
          className="absolute inset-y-0 left-(--corte) w-0.5 -translate-x-1/2 bg-foreground"
        >
          <span className="absolute left-1/2 top-1/2 grid size-11 -translate-1/2 place-items-center rounded-full bg-accent text-lg font-bold">
            ↔
          </span>
        </span>
        <input
          type="range"
          min={0}
          max={100}
          value={corte}
          onChange={(e) => setCorte(Number(e.target.value))}
          aria-label={`Comparar ${antes.rotulo} con ${despues.rotulo}`}
          className="sr-only"
        />
      </div>
      <p className="dato mt-3 flex justify-between gap-4 text-muted">
        <span>{antes.rotulo}</span>
        <span className="text-right">{despues.rotulo}</span>
      </p>
    </div>
  );
}
