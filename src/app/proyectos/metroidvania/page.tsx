import type { Metadata } from "next";
import Image from "next/image";
import Navbar from "@/components/Navbar";
import ScrollProgress from "@/components/ScrollProgress";
import Footer from "@/components/Footer";
import Lineas from "@/components/Lineas";
import Reveal from "@/components/Reveal";
import { Segmento, Segmentos } from "@/components/Segmentos";
import { EnlaceTransicion } from "@/components/Transicion";
import Comparador from "@/components/ficha/Comparador";
import Lugares, { type Lugar } from "@/components/ficha/Lugares";
import VideoAlVer from "@/components/ficha/VideoAlVer";

export const metadata: Metadata = {
  title: "Metroidvania | Esteban Huertas",
  description:
    "Un gato ninja contra jefes en un Japón de noche. Cómo un juego 2D en Godot pasó a 2.5D sin perder su combate.",
};

const RUTA = "/proyectos/metroidvania";

const ficha = [
  { dato: "Género", valor: "Acción y plataformas" },
  { dato: "Hecho con", valor: "Godot, GDScript y Blender" },
  { dato: "Desde", valor: "Junio de 2026" },
  { dato: "Estado", valor: "En desarrollo" },
];

const avisos = [
  { color: "bg-[#ffc53d]", nombre: "Amarillo", accion: "Desvíalo a tiempo." },
  { color: "bg-[#ff7a1a]", nombre: "Naranja", accion: "Salta por encima." },
  { color: "bg-accent-strong", nombre: "Rojo", accion: "No se bloquea: esquiva." },
];

const lugares: Lugar[] = [
  {
    nombre: "Aldea del Lago",
    desc: "Lluvia, faroles y Ceniza, un gato rival que espera junto a la casa de té.",
    imagen: `${RUTA}/aldea.webp`,
    alt: "El gato ninja frente a Ceniza, su rival, en una calle mojada junto a una casa de té",
    foco: "82% 50%",
  },
  {
    nombre: "Claro del Santuario",
    desc: "Un bosque con niebla que se aparta cuando corres. Lo cuida el Guardián del Claro.",
    imagen: `${RUTA}/claro.webp`,
    alt: "El Guardián del Claro se lanza contra el gato ninja frente a un santuario en el bosque",
  },
  {
    nombre: "Castillo del Tengu",
    desc: "La última azotea. El Tengu dispara desde lejos, y sus balas se pueden devolver.",
    imagen: `${RUTA}/castillo.webp`,
    alt: "El gato ninja golpea al Tengu con la luna llena detrás del castillo",
    foco: "48% 50%",
  },
];

const decisiones = [
  {
    titulo: "Se juega en 2D, se ve en 3D",
    texto: "Los golpes y choques siguen en el plano original. El 3D solo los dibuja, y así los jefes que ya funcionaban se aprovecharon.",
  },
  {
    titulo: "Los modelos salen de código",
    texto: "Personajes, animaciones y escenarios se generan con programas de Python en Blender.",
  },
  {
    titulo: "Los jefes pegan al compás",
    texto: "Sus ataques caen sobre la música de cada pelea. El ritmo ayuda a saber cuándo defenderse.",
  },
  {
    titulo: "Corre en un portátil común",
    texto: "Va a unos 60 cuadros por segundo con gráficos integrados de Intel.",
  },
];

const grande = "titular text-[min(9.6vw,15svh)]";

export default function Metroidvania() {
  return (
    <>
      <ScrollProgress />
      <Navbar />
      <Segmentos>
        <Segmento fondo="bg-black" className="justify-end">
          {/* La pelea queda por encima del título, sin que las letras la tapen */}
          <div className="absolute inset-x-0 top-0 h-[60svh] md:landscape:h-[72svh]">
            <Image
              src={`${RUTA}/castillo.webp`}
              alt="El gato ninja golpea al Tengu frente a su castillo, bajo la luna llena"
              fill
              preload
              sizes="(orientation: portrait) 110vh, 100vw"
              className="object-cover object-[53%_88%]"
            />
            <div
              aria-hidden
              className="absolute inset-x-0 bottom-0 h-1/4 bg-linear-to-t from-black to-transparent"
            />
          </div>
          <div className="relative">
            <p className="apoyo mb-[1.5svh] text-accent-text">(Videojuego)</p>
            <Lineas
              as="h1"
              delay={0.35}
              className="titular text-[min(12.6vw,24svh)] md:landscape:text-[min(14vw,22svh)]"
              lineas={["Metroidvania"]}
            />
            <dl className="dato mt-[3svh] grid grid-cols-2 gap-x-6 gap-y-4 md:landscape:grid-cols-4">
              {ficha.map(({ dato, valor }) => (
                <div key={dato}>
                  <dt className="text-accent-text">{dato}</dt>
                  <dd>{valor}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Segmento>

        <Segmento fondo="bg-surface" className="justify-center">
          <div className="grid items-center gap-[4svh] md:landscape:grid-cols-[minmax(0,1fr)_min(56vw,118svh)] md:landscape:gap-12">
            <div>
              <p className="apoyo mb-5 text-accent-text">(El cambio)</p>
              <Lineas
                as="h2"
                className="titular text-[min(12vw,8svh)] md:landscape:text-[min(5.2vw,13svh)]"
                lineas={["Nació plano.", "Hoy tiene", "fondo."]}
              />
              <Reveal>
                <p className="apoyo mt-[3svh]">
                  La primera versión era 2D. En diciembre pasó a 2.5D: es la misma pelea, con el
                  mismo jefe, en otro mundo.
                </p>
              </Reveal>
            </div>
            <Reveal>
              <Comparador
                antes={{
                  src: `${RUTA}/antes.webp`,
                  alt: "Versión 2D: el gato ninja frente a El Artillero, dibujados en píxeles",
                  rotulo: "Junio: 2D",
                }}
                despues={{
                  src: `${RUTA}/despues.webp`,
                  alt: "Versión 2.5D: el mismo jefe convertido en un tengu frente a su castillo",
                  rotulo: "Diciembre: 2.5D",
                }}
              />
            </Reveal>
          </div>
        </Segmento>

        <Segmento className="justify-center">
          <div className="grid items-center gap-[4svh] md:landscape:grid-cols-[min(54vw,114svh)_minmax(0,1fr)] md:landscape:gap-12">
            <Reveal className="order-2 md:landscape:order-none">
              <VideoAlVer
                src="/proyectos/metroidvania.mp4"
                poster="/proyectos/metroidvania.webp"
                alt="Pelea del gato ninja contra el Guardián del Claro"
                className="aspect-video w-full rounded-2xl bg-surface object-cover ring-1 ring-line"
              />
            </Reveal>
            <div>
              <p className="apoyo mb-5 text-accent-text">(El combate)</p>
              <Lineas
                as="h2"
                className="titular text-[min(12vw,8svh)] md:landscape:text-[min(5.2vw,13svh)]"
                lineas={["El color", "te avisa."]}
              />
              <Reveal>
                <ul className="mt-[4svh] flex flex-col gap-[2svh]">
                  {avisos.map(({ color, nombre, accion }) => (
                    <li key={nombre} className="apoyo flex items-baseline gap-4">
                      <span aria-hidden className={`size-[0.7em] shrink-0 rounded-full ${color}`} />
                      <span>
                        {nombre}. <span className="text-muted">{accion}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="apoyo mt-[4svh]">
                  Si te defiendes a tiempo, le rompes la postura al jefe y queda abierto.
                </p>
              </Reveal>
            </div>
          </div>
        </Segmento>

        <Segmento fondo="bg-surface-2" className="justify-center">
          <Lineas as="h2" className={`mb-[3svh] ${grande}`} lineas={["Tres lugares"]} />
          <Reveal>
            <Lugares lugares={lugares} />
          </Reveal>
        </Segmento>

        <Segmento className="justify-center">
          <p className="apoyo mb-5 text-accent-text">(Cómo está hecho)</p>
          <Lineas as="h2" className={grande} lineas={["Por dentro"]} />
          <div className="mt-[5svh] grid gap-x-12 gap-y-[4svh] md:grid-cols-2">
            {decisiones.map(({ titulo, texto }, i) => (
              <Reveal key={titulo} delay={i * 0.06} className="border-t border-accent-dim pt-4">
                <h3 className="apoyo">{titulo}</h3>
                <p className="mt-2 max-w-[38em] text-[clamp(1rem,1.25vw,1.35rem)] leading-snug text-muted">
                  {texto}
                </p>
              </Reveal>
            ))}
          </div>
          <Reveal>
            <p className="dato mt-[5svh] text-muted">Desarrollado con apoyo de IA.</p>
          </Reveal>
        </Segmento>

        <Segmento fondo="bg-surface" className="justify-between">
          <div className="flex flex-1 flex-col justify-center gap-[3svh]">
            {[
              { href: "/#proyectos", rotulo: "Proyectos", texto: "Más proyectos →" },
              { href: "/#contacto", rotulo: "Contacto", texto: "¿Hablamos? →" },
            ].map(({ href, rotulo, texto }) => (
              <EnlaceTransicion
                key={href}
                href={href}
                rotulo={rotulo}
                className="block self-start transition-colors hover:text-accent-text"
              >
                <Lineas className={grande} lineas={[texto]} />
              </EnlaceTransicion>
            ))}
          </div>
          <Footer />
        </Segmento>
      </Segmentos>
    </>
  );
}
