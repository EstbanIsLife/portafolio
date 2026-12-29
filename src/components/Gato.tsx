"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useState } from "react";
import { bajarALite, useAjustes, useVersion, version } from "./gato/ajustes";

// Three.js pesa: se descarga aparte, sin frenar la portada, y solo la versión que toca.
const traerLite = () => import("./GatoLite");
const traerMaxima = () => import("./Gato3D");
const GatoLite = dynamic(traerLite, { ssr: false });
const Gato3D = dynamic(traerMaxima, { ssr: false });
// En el navegador se pide de una vez, sin esperar a que React arme la página.
if (typeof window !== "undefined") void (version() === "lite" ? traerLite() : traerMaxima());

/** El gato de la portada, en la versión que se escogió en el menú de gráficos. */
export default function Gato() {
  const ajustes = useAjustes();
  const cual = useVersion();
  const [fallo, setFallo] = useState("");

  if (cual && fallo === cual) {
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

  const auto = ajustes.modo === "auto";
  return (
    <div
      data-gato
      role="img"
      aria-label="Gato blanco y naranja que sigue el cursor con la mirada y te acompaña por la página"
      className="relative h-full w-full"
    >
      {cual === "lite" && <GatoLite alFallar={() => setFallo("lite")} />}
      {cual === "maxima" && (
        <Gato3D
          ajustes={ajustes}
          alIrLento={auto ? bajarALite : undefined}
          alFallar={auto ? bajarALite : () => setFallo("maxima")}
        />
      )}
    </div>
  );
}
