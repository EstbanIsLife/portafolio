"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";

type Props = { src: string; poster: string; alt: string; className?: string };

/** Video sin sonido que corre solo mientras se ve. */
export default function VideoAlVer({ src, poster, alt, className }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const video = ref.current;
    if (!video || reduce) return;
    const observador = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) video.play().catch(() => {});
        else video.pause();
      },
      { threshold: 0.35 },
    );
    observador.observe(video);
    return () => observador.disconnect();
  }, [reduce]);

  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      aria-label={alt}
      controls={!!reduce}
      muted
      loop
      playsInline
      preload="none"
      className={className}
    />
  );
}
