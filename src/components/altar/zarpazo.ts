import * as THREE from "three";

const { lerp, smoothstep } = THREE.MathUtils;

/** Dónde cae la zarpa, sobre la losa. */
export const BLANCO = new THREE.Vector3(-0.15, 0, 0.56);
/** Segundos: alza la pata, golpea, la deja apoyada y la recoge. */
const ALZA = 0.15;
export const GOLPE = 0.23;
const SUELTA = 0.4;
const FIN = 0.62;

/** Hombro, muñeca y estirón, con la pata en alto y al caer sobre el blanco. */
const ALTA = new THREE.Vector3(1.25, -1.75, 1);
const ABAJO = new THREE.Vector3(0.42, -0.42, 1.27);
const REPOSO = new THREE.Vector3(0, 0, 1);

/** El zarpazo del gato sentado: mueve solo una pata y echa los hombros adelante. */
export function crearZarpazo() {
  const uZarpa = { value: REPOSO.clone() };
  const uInclina = { value: 0 };
  let t = FIN;

  return {
    uniformes: { uZarpa, uInclina },
    get inclina() {
      return uInclina.value;
    },
    empezar() {
      t = 0;
    },
    /** Avanza y avisa el instante en que la zarpa toca la losa. */
    avanzar(dt: number) {
      const antes = t;
      t = Math.min(FIN, t + dt);
      let inclina = 0;
      if (t < ALZA) {
        const u = smoothstep(t, 0, ALZA);
        uZarpa.value.lerpVectors(REPOSO, ALTA, u);
        // La muñeca cuelga: se dobla antes de que termine de subir
        uZarpa.value.y = ALTA.y * smoothstep(t, 0, ALZA * 0.7);
        inclina = -0.05 * u;
      } else if (t < GOLPE) {
        // Cae acelerando
        const u = ((t - ALZA) / (GOLPE - ALZA)) ** 2;
        uZarpa.value.lerpVectors(ALTA, ABAJO, u);
        inclina = lerp(-0.05, 0.13, u);
      } else {
        const u = 1 - smoothstep(t, SUELTA, FIN);
        uZarpa.value.lerpVectors(REPOSO, ABAJO, u);
        inclina = 0.13 * u;
      }
      uInclina.value = inclina;
      return antes < GOLPE && t >= GOLPE;
    },
  };
}
