import type { Metadata } from "next";
import Image from "next/image";
import Navbar from "@/components/Navbar";
import ScrollProgress from "@/components/ScrollProgress";
import Footer from "@/components/Footer";
import Lineas from "@/components/Lineas";
import Reveal from "@/components/Reveal";
import { Segmento, Segmentos } from "@/components/Segmentos";
import Reloj from "@/components/Reloj";
import { EnlaceTransicion } from "@/components/Transicion";

export const metadata: Metadata = {
  title: "Perfil | Esteban Huertas",
  description:
    "Quién es Esteban Huertas: ingeniero informático y desarrollador web en Colombia.",
};

const enlace =
  "underline decoration-accent-dim underline-offset-4 transition-colors hover:text-accent-text";

const contacto = [
  {
    clave: "E:",
    texto: "Estbancolombia@gmail.com",
    url: "mailto:Estbancolombia@gmail.com",
  },
  { clave: "G:", texto: "EstbanIsLife", url: "https://github.com/EstbanIsLife" },
  {
    clave: "L:",
    texto: "esteban-huertas-dev",
    url: "https://www.linkedin.com/in/esteban-huertas-dev/",
  },
];

const creditos = [
  {
    titulo: "Lenguajes",
    items: ["TypeScript", "JavaScript", "Python", "SQL", "HTML5 / CSS3"],
  },
  { titulo: "Herramientas", items: ["React", "Next.js", "Tailwind CSS", "Git"] },
  {
    titulo: "También exploro",
    items: ["Videojuegos en Godot", "Modelado 3D en Blender"],
  },
  { titulo: "Tipografía", items: ["Hanken Grotesk"] },
];

const grande = "titular text-[min(9.6vw,17svh)]";

export default function Perfil() {
  return (
    <>
      <ScrollProgress />
      <Navbar />
      <Segmentos>
        <Segmento className="justify-end">
          <Lineas
            as="h1"
            delay={0.35}
            className={grande}
            lineas={[
              <>
                Hola, soy <span className="text-accent-text">Esteban</span>,
              </>,
              "ingeniero",
              "informático y",
              "desarrollador.",
            ]}
          />
          <div className="dato mt-10 flex flex-wrap justify-between gap-4 text-muted">
            <Reloj />
            <span>(Desliza)</span>
          </div>
        </Segmento>

        <Segmento fondo="bg-surface" className="justify-center">
          <div className="grid gap-12 md:grid-cols-3">
            <Reveal>
              <dl className="dato flex flex-col gap-2">
                {contacto.map(({ clave, texto, url }) => (
                  <div key={clave} className="flex gap-5">
                    <dt className="w-4 shrink-0 text-accent-text">{clave}</dt>
                    <dd className="break-all">
                      <a href={url} className={enlace}>
                        {texto}
                      </a>
                    </dd>
                  </div>
                ))}
              </dl>
            </Reveal>
            <Lineas
              as="h2"
              className="titular text-[clamp(2.4rem,min(7vw,17svh),12rem)] md:col-span-2"
              lineas={["A veces dejo", "la web y hago", "videojuegos", "o modelado 3D."]}
            />
          </div>
        </Segmento>

        <Segmento className="justify-center gap-[6svh]">
          <div className="grid items-end gap-12 md:grid-cols-3">
            <Reveal className="md:col-start-2">
              <p className="dato max-w-xs leading-relaxed text-muted">
                <span className="mr-3 text-accent-text">1</span>
                He construido aplicaciones web en JavaScript puro y también con stacks
                modernos como React y Next.js.
              </p>
            </Reveal>
            <Reveal delay={0.1}>
              <div className="group relative aspect-square max-h-[42svh] w-full overflow-hidden bg-surface">
                <Image
                  src="/Foto_Perfil.jpg"
                  alt="Foto de perfil de Jaime Esteban Huertas Leguizamo"
                  fill
                  sizes="(min-width: 768px) 33vw, 100vw"
                  className="object-cover grayscale transition duration-700 group-hover:scale-105 group-hover:grayscale-0"
                />
              </div>
            </Reveal>
          </div>
          <div className="md:ml-[calc((100%+3rem)/3)]">
            <p className="apoyo mb-5 text-accent-text">(Enfoque)</p>
            <Lineas
              as="h2"
              className="titular text-[clamp(1.7rem,3.8vw,4rem)]"
              lineas={[
                "Cuido el diseño,",
                "la accesibilidad",
                "y la experiencia",
                "de cada usuario.",
              ]}
            />
          </div>
        </Segmento>

        <Segmento fondo="bg-surface-2" className="justify-center gap-[5svh]">
          {creditos.map(({ titulo, items }) => (
            <Reveal key={titulo} className="dato grid grid-cols-2 gap-6">
              <h3 className="text-right text-muted">{titulo}</h3>
              <ul>
                {items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </Reveal>
          ))}
        </Segmento>

        <Segmento className="justify-between">
          <div className="flex flex-1 items-center">
            <EnlaceTransicion
              href="/#contacto"
              rotulo="Contacto"
              className="block transition-colors hover:text-accent-text"
            >
              <Lineas className={grande} lineas={["¿Hablamos? →"]} />
            </EnlaceTransicion>
          </div>
          <Footer />
        </Segmento>
      </Segmentos>
    </>
  );
}
