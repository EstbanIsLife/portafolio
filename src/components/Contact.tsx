"use client";

import { useState, type FormEvent } from "react";
import { FaPaperPlane } from "react-icons/fa";
import Footer from "./Footer";
import Lineas from "./Lineas";
import { Rincon, Segmento } from "./Segmentos";
import Reveal from "./Reveal";
import Boton from "./Boton";

const EMAIL = "Estbancolombia@gmail.com";

export default function Contact() {
  const [form, setForm] = useState({ nombre: "", email: "", mensaje: "" });

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const subject = encodeURIComponent(`Mensaje de ${form.nombre}`);
    const body = encodeURIComponent(
      `De: ${form.nombre}\nCorreo: ${form.email}\n\n${form.mensaje}`,
    );
    window.location.href = `mailto:${EMAIL}?subject=${subject}&body=${body}`;
  };

  return (
    <Segmento id="contacto" className="justify-between gap-6">
      <div className="grid flex-1 items-center gap-10 md:grid-cols-2">
        <div>
          <p className="apoyo mb-5 text-accent-text">(Contacto)</p>
          <Lineas
            as="h2"
            className="titular text-[13vw] md:text-[min(7vw,18svh)]"
            lineas={["¿Tienes un", "proyecto en", "mente?"]}
          />
          <p className="apoyo mt-6">¡Hablemos!</p>
        </div>
        <Reveal>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4 text-left">
            <label className="flex flex-col gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
              Tu nombre
              <input
                type="text"
                required
                value={form.nombre}
                onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                placeholder="Tu nombre"
                className="rounded-lg border border-line bg-surface px-4 py-3 text-base font-normal normal-case tracking-normal text-foreground outline-none transition-all focus:border-accent focus:shadow-[0_0_10px_rgba(204,0,0,0.2)]"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
              Tu correo
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="Tu correo electrónico"
                className="rounded-lg border border-line bg-surface px-4 py-3 text-base font-normal normal-case tracking-normal text-foreground outline-none transition-all focus:border-accent focus:shadow-[0_0_10px_rgba(204,0,0,0.2)]"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
              Tu mensaje
              <textarea
                required
                rows={4}
                value={form.mensaje}
                onChange={(e) => setForm({ ...form, mensaje: e.target.value })}
                placeholder="Tu mensaje..."
                className="resize-y rounded-lg border border-line bg-surface px-4 py-3 text-base font-normal normal-case tracking-normal text-foreground outline-none transition-all focus:border-accent focus:shadow-[0_0_10px_rgba(204,0,0,0.2)]"
              />
            </label>
            <div className="mt-1">
              <Boton icono={<FaPaperPlane />}>Enviar mensaje</Boton>
            </div>
          </form>
        </Reveal>
      </div>
      <div className="relative">
        {/* Sentado sobre la línea del pie */}
        <Rincon className="-right-5 bottom-full h-[min(12svh,5.5rem)] w-[32vw] translate-y-[4%] sm:-right-8 md:landscape:h-[21svh] md:landscape:w-[26vw]" />
        <Footer />
      </div>
    </Segmento>
  );
}
