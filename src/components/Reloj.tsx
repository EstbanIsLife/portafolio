"use client";

import { useSyncExternalStore } from "react";

const formato = new Intl.DateTimeFormat("es-CO", {
  timeZone: "America/Bogota",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const suscribir = (avisar: () => void) => {
  const id = setInterval(avisar, 1000);
  return () => clearInterval(id);
};

/** Hora actual en Colombia. */
export default function Reloj() {
  const hora = useSyncExternalStore(
    suscribir,
    () => formato.format(new Date()),
    () => "--:--:--",
  );
  return <span className="tabular-nums">Colombia_{hora}</span>;
}
