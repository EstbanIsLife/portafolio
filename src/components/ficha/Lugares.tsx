"use client";

import Image from "next/image";
import { useState } from "react";

export type Lugar = { nombre: string; desc: string; imagen: string; alt: string; foco?: string };

/** Franjas con un lugar cada una: la elegida se abre y las demás se encogen. */
export default function Lugares({ lugares }: { lugares: Lugar[] }) {
  const [activo, setActivo] = useState(0);

  return (
    <div>
      <div className="flex h-[52svh] flex-col gap-2 md:landscape:h-[50svh] md:landscape:flex-row md:landscape:gap-3">
        {lugares.map(({ nombre, imagen, alt, foco }, i) => (
          <button
            key={nombre}
            type="button"
            aria-pressed={i === activo}
            aria-label={nombre}
            onClick={() => setActivo(i)}
            onFocus={() => setActivo(i)}
            onPointerEnter={(e) => e.pointerType === "mouse" && setActivo(i)}
            className="group relative min-h-0 min-w-0 flex-1 cursor-pointer overflow-hidden rounded-2xl ring-1 ring-line transition-[flex-grow] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground aria-pressed:grow-[4]"
          >
            <Image
              src={imagen}
              alt={alt}
              fill
              sizes="(min-width: 768px) 70vw, 100vw"
              style={{ objectPosition: foco }}
              className="object-cover brightness-50 grayscale-50 transition duration-700 group-aria-pressed:brightness-100 group-aria-pressed:grayscale-0"
            />
          </button>
        ))}
      </div>
      {/* Todas ocupan la misma celda: al cambiar no se mueve lo de abajo */}
      <div className="mt-[2.5svh] grid" aria-live="polite">
        {lugares.map(({ nombre, desc }, i) => (
          <div
            key={nombre}
            aria-hidden={i !== activo}
            className={`col-start-1 row-start-1 transition-opacity duration-300 ${i === activo ? "" : "opacity-0"}`}
          >
            <h3 className="titular text-[min(7vw,5svh)] md:landscape:text-[min(3.5vw,7svh)]">{nombre}</h3>
            <p className="apoyo mt-[1svh] max-w-[34em] text-muted">{desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
