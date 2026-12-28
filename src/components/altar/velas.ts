import * as THREE from "three";

/** Hasta dónde apaga el aire que mueve el cursor, en unidades del modelo. */
const ALCANCE = 0.22;
/** Hasta dónde alcanza a menear las llamas: más lejos de lo que las apaga. */
const BRISA = 0.42;
/** Aire que aguanta una llama antes de apagarse: cruzarla por el centro da unos 0.39. */
const AGUANTE = 0.2;
const RESORTE = 90;
const FRENO = 6;
const INCLINACION = 0.26;
/** Segundos que dura el hilo de humo. */
export const HUMO = 2.6;

const { damp, clamp } = THREE.MathUtils;

/**
 * El fuego de cada vela: una masa con resorte que el aire empuja. Si recibe mucho
 * aire seguido se apaga, echa humo y a los segundos vuelve a encender.
 */
export function crearVelas(puntas: THREE.Vector3[]) {
  const velas = puntas.map((punta) => ({
    // El centro de la llama queda un poco por encima de la mecha
    centro: punta.clone().setY(punta.y + 0.09),
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    vida: 1,
    aire: 0,
    apagada: 0,
    humo: HUMO,
  }));
  /** Por vela: vida, inclinación, estiramiento y edad del humo. */
  const estado = new THREE.InstancedBufferAttribute(new Float32Array(puntas.length * 4), 4);
  estado.setUsage(THREE.DynamicDrawUsage);
  /** Para la cera: dónde está cada mecha y qué tan viva está su llama. */
  const uVelas = { value: puntas.map((p) => new THREE.Vector4(p.x, p.y, p.z, 1)) };
  const lugar = new THREE.Vector3();

  const publicar = () => {
    velas.forEach((v, i) => {
      estado.setXYZW(i, v.vida, INCLINACION * Math.tanh(v.x / INCLINACION), v.y, v.humo);
      uVelas.value[i].w = v.vida;
    });
    estado.needsUpdate = true;
  };
  publicar();

  return {
    estado,
    uVelas,
    /**
     * El cursor fue de (x0, y0) a (x1, y1), en píxeles del lienzo. `toque` es aire
     * de más: el dedo que toca una llama sin arrastrarse también la apaga.
     */
    soplar(
      [x0, y0, x1, y1]: [number, number, number, number],
      camara: THREE.PerspectiveCamera,
      ancho: number,
      alto: number,
      toque = 0,
    ) {
      const tan = Math.tan(THREE.MathUtils.degToRad(camara.fov / 2));
      const dx = x1 - x0;
      const dy = y1 - y0;
      const largo2 = dx * dx + dy * dy;
      for (const v of velas) {
        const lejos = -lugar.copy(v.centro).applyMatrix4(camara.matrixWorldInverse).z;
        const escala = alto / 2 / tan / lejos;
        lugar.copy(v.centro).project(camara);
        const cx = ((lugar.x + 1) / 2) * ancho;
        const cy = ((1 - lugar.y) / 2) * alto;
        // Punto del trazo más cercano: un movimiento rápido no se salta ninguna vela
        const u = largo2 ? clamp(((cx - x0) * dx + (cy - y0) * dy) / largo2, 0, 1) : 0;
        const px = (cx - x0 - dx * u) / escala;
        const py = (cy - y0 - dy * u) / escala;
        const lejania = px * px + py * py;
        const brisa = Math.exp(-lejania / BRISA ** 2);
        if (brisa < 0.01) continue;
        const cerca = Math.exp(-lejania / ALCANCE ** 2);
        // De un trazo largo solo cuenta lo que pasa junto a la llama
        const tramo = Math.sqrt(largo2) / escala;
        const parte = (alcance: number) => (tramo ? Math.min(1, (alcance * 1.77) / tramo) : 0);
        const ex = (dx / escala) * parte(BRISA) * brisa;
        const ey = (-dy / escala) * parte(BRISA) * brisa;
        const lado = px < 0 ? -1 : 1;
        v.vx = clamp(v.vx + ex * 9 + lado * (Math.abs(ey) * 4 + toque * brisa * 8), -5, 5);
        v.vy = clamp(v.vy + ey * 8, -4, 4);
        v.aire += tramo * parte(ALCANCE) * cerca + toque * cerca;
      }
    },
    avanzar(dt: number) {
      const pasos = Math.max(1, Math.ceil(dt * 60));
      const h = dt / pasos;
      for (const v of velas) {
        for (let i = 0; i < pasos; i++) {
          v.vx += (-RESORTE * v.x - FRENO * v.vx) * h;
          v.vy += (-RESORTE * v.y - FRENO * 1.5 * v.vy) * h;
          v.x += v.vx * h;
          v.y += v.vy * h;
        }
        v.humo = Math.min(HUMO, v.humo + dt);
        if (v.apagada > 0) {
          v.apagada -= dt;
          v.aire = 0;
          v.vida = damp(v.vida, 0, 7, dt);
        } else {
          v.aire = damp(v.aire, 0, 1.5, dt);
          v.vida = damp(v.vida, 1, 3.5, dt);
          if (v.aire > AGUANTE) {
            // Cada una tarda distinto, para que no enciendan todas a la vez
            v.apagada = 2.4 + Math.random() * 1.8;
            v.humo = 0;
          }
        }
      }
      publicar();
    },
    /** Cuánta luz dan las velas de un lado del altar (-1 izquierda, 1 derecha), de 0 a 1. */
    brillo(lado: number) {
      const suyas = velas.filter((v) => v.centro.x * lado > 0);
      return suyas.reduce((s, v) => s + v.vida, 0) / Math.max(1, suyas.length);
    },
  };
}
