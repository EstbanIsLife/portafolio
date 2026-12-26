import { createHash } from "node:crypto";

/**
 * Contador global del altar, en una base Redis (Upstash) conectada desde Vercel.
 * Sin base de datos responde `total: null` y la página cuenta solo los de cada visitante.
 */
const CLAVE = "altar:bugs";
/** Sacrificios por minuto que se le cuentan a una misma conexión. */
const LIMITE = 90;

type Orden = (string | number)[];

async function redis(ordenes: Orden[]): Promise<unknown[] | null> {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  try {
    const r = await fetch(`${url}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(ordenes),
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!r.ok) throw new Error(`Redis respondió ${r.status}`);
    const datos = (await r.json()) as { result?: unknown; error?: string }[];
    const falla = datos.find((d) => d.error);
    if (falla) throw new Error(falla.error);
    return datos.map((d) => d.result);
  } catch (e) {
    console.error("Altar:", e);
    return null;
  }
}

const responder = (total: unknown, status = 200) =>
  Response.json(
    { total: total === null ? null : Number(total) || 0 },
    { status, headers: { "Cache-Control": "no-store" } },
  );

export async function GET() {
  const datos = await redis([["GET", CLAVE]]);
  return responder(datos && (datos[0] ?? 0));
}

export async function POST(request: Request) {
  // Solo cuenta lo que sale de esta misma página.
  const origen = request.headers.get("sec-fetch-site");
  if (origen && origen !== "same-origin") return responder(null, 403);

  // La dirección no se guarda: solo una huella que se borra al minuto.
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const huella = createHash("sha256")
    .update(`${ip}|${process.env.KV_REST_API_TOKEN ?? ""}`)
    .digest("hex")
    .slice(0, 24);
  const freno = `altar:freno:${huella}`;
  const cuenta = await redis([
    ["SET", freno, 0, "EX", 60, "NX"],
    ["INCR", freno],
  ]);
  if (!cuenta) return responder(null);
  if (Number(cuenta[1]) > LIMITE) {
    const datos = await redis([["GET", CLAVE]]);
    return responder(datos && (datos[0] ?? 0), 429);
  }
  const datos = await redis([["INCR", CLAVE]]);
  return responder(datos && datos[0]);
}
