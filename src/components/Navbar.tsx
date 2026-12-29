"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { motion, useScroll, useMotionValueEvent } from "motion/react";
import Graficos, { Contador } from "./Graficos";
import { EnlaceTransicion } from "./Transicion";

const links = [
  { id: "habilidades", label: "Habilidades" },
  { id: "proyectos", label: "Proyectos" },
  { id: "contacto", label: "Contacto" },
];

const claseEnlace = (activo: boolean) =>
  `transition-colors hover:text-accent-text ${activo ? "text-accent-text" : "text-muted"}`;

function Subrayado() {
  return (
    <motion.span
      layoutId="nav-underline"
      className="absolute -bottom-1.5 left-0 h-0.5 w-full bg-accent"
      transition={{ type: "spring", stiffness: 350, damping: 30 }}
    />
  );
}

export default function Navbar() {
  const [active, setActive] = useState("");
  const pathname = usePathname();
  const enInicio = pathname === "/";
  const enPerfil = pathname === "/perfil";
  const enFicha = pathname.startsWith("/proyectos/");
  const [hidden, setHidden] = useState(false);
  const [graficos, setGraficos] = useState(false);
  const { scrollY } = useScroll();

  // Oculta la barra al bajar y la muestra al subir.
  useMotionValueEvent(scrollY, "change", (latest) => {
    const previous = scrollY.getPrevious() ?? 0;
    if (latest > previous && latest > 150) setHidden(true);
    else setHidden(false);

    // Resalta el segmento que ocupa la mayor parte de la pantalla.
    const visible = [...document.querySelectorAll("[data-marca]")]
      .filter((m) => m.getBoundingClientRect().top < window.innerHeight / 2)
      .at(-1);
    setActive(visible?.id ?? "");
  });

  return (
    <>
      <motion.nav
        variants={{ visible: { y: 0 }, hidden: { y: "-100%" } }}
        animate={hidden && !graficos ? "hidden" : "visible"}
        transition={{ duration: 0.35, ease: "easeInOut" }}
        className="fixed top-0 z-50 w-full border-b border-accent-dim bg-black/90 backdrop-blur"
        aria-label="Navegación principal"
      >
        <div className="dato flex items-center justify-between gap-4 px-5 max-[23.5rem]:gap-2 py-4 sm:px-8">
          <EnlaceTransicion
            href="/"
            rotulo="Inicio"
            className="whitespace-nowrap transition-colors hover:text-accent-text"
          >
            <span className="sm:hidden">E. Huertas</span>
            <span className="hidden sm:inline">Esteban Huertas</span>
          </EnlaceTransicion>
          <ul className="flex items-center gap-4 max-[23.5rem]:gap-2.5 sm:gap-7">
            <li className="relative">
              <EnlaceTransicion href="/perfil" rotulo="Perfil" className={claseEnlace(enPerfil)}>
                Perfil
              </EnlaceTransicion>
              {enPerfil && <Subrayado />}
            </li>
            {links.map(({ id, label }) => {
              const activo = (enInicio && active === id) || (enFicha && id === "proyectos");
              return (
                // En celular quedan solo los enlaces principales.
                <li
                  key={id}
                  className={`relative ${id === "habilidades" ? "hidden md:block" : ""}`}
                >
                  <EnlaceTransicion href={`/#${id}`} rotulo={label} className={claseEnlace(activo)}>
                    {label}
                  </EnlaceTransicion>
                  {activo && <Subrayado />}
                </li>
              );
            })}
            <li className="hidden md:block">
              {/* Salta a la versión vanilla original alojada como estático. */}
              <a href="/classic" className={claseEnlace(false)}>
                <span aria-hidden="true">🕹️</span> Clásica
              </a>
            </li>
            {/* El gato solo acompaña en el inicio */}
            {enInicio && (
              <li>
                <Graficos abierto={graficos} abrir={setGraficos} />
              </li>
            )}
          </ul>
        </div>
      </motion.nav>
      {enInicio && <Contador />}
    </>
  );
}
