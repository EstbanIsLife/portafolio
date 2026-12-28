import Lineas from "./Lineas";
import { Segmento } from "./Segmentos";
import Vitrina, { type Proyecto } from "./Vitrina";

const proyectos: Proyecto[] = [
  {
    nombre: "Cálculo con sentido",
    desc: "Aprende cálculo con gráficas vivas y ejercicios paso a paso.",
    hecho: "JavaScript · PWA",
    imagen: "/proyectos/calculo.webp",
    alt: "Laboratorio de la app con la gráfica de una parábola y su recta tangente",
    enlace: { texto: "Abrir la app", url: "https://estbanislife.github.io/calculo-con-sentido/" },
  },
  {
    nombre: "Iluminate",
    desc: "Reporta postes dañados en Cali con una foto que lee la IA.",
    hecho: "React Native · Firebase · Gemini",
    imagen: "/proyectos/iluminate.webp",
    alt: "Tres pantallas de la app: inicio, nuevo reporte y panel de administración",
  },
  {
    nombre: "Metroidvania",
    desc: "Juego 2.5D de un gato ninja contra jefes. En desarrollo.",
    hecho: "Godot · GDScript",
    imagen: "/proyectos/metroidvania.webp",
    video: "/proyectos/metroidvania.mp4",
    ficha: "/proyectos/metroidvania",
    alt: "El gato ninja pelea contra el Guardián del Claro en un bosque con neblina",
  },
  {
    nombre: "EnerFondo",
    desc: "Prototipo para invertir en energía renovable en comunidad.",
    hecho: "React · TypeScript",
    imagen: "/proyectos/enerfondo.webp",
    alt: "Panel de control con las métricas de una cartera de energía renovable",
    enlace: { texto: "Ver código", url: "https://github.com/EstbanIsLife/EnerFondo" },
  },
  {
    nombre: "Biodigestor",
    desc: "Modelo 3D de un biodigestor con medidor mecánico de nivel.",
    hecho: "Blender",
    imagen: "/proyectos/biodigestor.webp",
    video: "/proyectos/biodigestor.mp4",
    alt: "Corte de un biodigestor tubular con sus partes señaladas",
  },
];

export default function Projects() {
  return (
    <Segmento id="proyectos" fondo="bg-surface-2">
      <Vitrina
        proyectos={proyectos}
        titulo={
          <Lineas
            as="h2"
            className="titular text-[min(11vw,8svh)] md:landscape:text-[min(8.4vw,16svh)]"
            lineas={["Proyectos"]}
          />
        }
      />
    </Segmento>
  );
}
