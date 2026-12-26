import Reveal from "./Reveal";
import Lineas from "./Lineas";
import { Rincon, Segmento } from "./Segmentos";
import TiltCard from "./TiltCard";
import { FaBolt, FaLeaf, FaGlobe, FaArrowRight } from "react-icons/fa";
import type { IconType } from "react-icons";

const projects: { Icon: IconType; title: string; desc: string; url: string }[] = [
  {
    Icon: FaBolt,
    title: "Iluminate",
    desc: "Aplicación de reportes de fallas eléctricas e infraestructura, diseñada para agilizar la gestión de incidencias técnicas.",
    url: "https://github.com/EstbanIsLife/alumbrado-cali",
  },
  {
    Icon: FaLeaf,
    title: "EcoFondo",
    desc: "Plataforma de crowdfunding e inversión para proyectos de energías renovables con foro colaborativo de iniciativas.",
    url: "https://github.com/EstbanIsLife/EnerFondo",
  },
  {
    Icon: FaGlobe,
    title: "Mi Web Personal",
    desc: "Este mismo portafolio, reconstruido con Next.js, TypeScript, Tailwind CSS y Motion.",
    url: "https://github.com/EstbanIsLife/MiWebPersonal",
  },
];

export default function Projects() {
  return (
    <Segmento id="proyectos" fondo="bg-surface-2" className="justify-center">
      <p className="apoyo mb-5 text-accent-text">
        ({String(projects.length).padStart(2, "0")})
      </p>
      <Lineas
        as="h2"
        className="titular text-[min(12.6vw,20svh)]"
        lineas={["Proyectos"]}
      />
      <div className="relative mt-[5svh] grid gap-6 md:min-h-[36svh] md:grid-cols-3">
        {/* Sentado sobre el borde de la última tarjeta */}
        <Rincon className="-right-5 bottom-full h-[16svh] w-[32vw] translate-y-[4%] sm:-right-8 md:landscape:h-[36svh] md:landscape:w-[34vw]" />
        {projects.map(({ Icon, title, desc, url }, i) => (
          <Reveal key={title} delay={i * 0.1} className="h-full">
            <TiltCard>
              <div className="mb-3 text-3xl text-accent">
                <Icon aria-hidden />
              </div>
              <h3 className="mb-2 text-2xl font-bold">{title}</h3>
              <p className="text-base leading-relaxed text-muted">{desc}</p>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Ver proyecto ${title} en GitHub`}
                className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-accent-text transition-colors hover:text-accent-strong"
              >
                Ver proyecto
                <FaArrowRight
                  className="transition-transform group-hover:translate-x-1"
                  aria-hidden
                />
              </a>
            </TiltCard>
          </Reveal>
        ))}
      </div>
    </Segmento>
  );
}
