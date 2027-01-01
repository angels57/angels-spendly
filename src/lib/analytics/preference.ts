import { z } from "zod";

// Decisión de esta cuenta en este dispositivo. Sin ella no se captura nada
// ni se hace ninguna petición.
const schema = z.object({
  device: z.uuid(),
  version: z.int().min(0),
  enabled: z.boolean(),
  personalization: z.boolean(),
  /** El servidor aún no conoce esta decisión. */
  unsynced: z.boolean().optional(),
});
/** Lo que acepta la ruta. */
export const preferenceBody = z.strictObject({
  device: z.uuid(),
  enabled: z.boolean(),
  personalization: z.boolean(),
});
export type Preference = z.infer<typeof schema>;

const key = (owner: string) => "monai:analytics:" + owner;
const changed = "monai:analytics-preference";

export function rawPreference(owner: string) {
  try {
    return localStorage.getItem(key(owner));
  } catch {
    return null;
  }
}

export function parsePreference(raw: string | null): Preference | null {
  try {
    return schema.parse(JSON.parse(raw ?? ""));
  } catch {
    return null;
  }
}

function write(owner: string, preference: Preference) {
  localStorage.setItem(key(owner), JSON.stringify(preference));
  window.dispatchEvent(new Event(changed));
}

export function subscribePreference(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(changed, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(changed, listener);
  };
}

/**
 * Apagar se aplica al instante, con o sin red. Encender espera a que el
 * servidor lo registre: sin esa confirmación no hay consentimiento.
 */
export async function savePreference(
  owner: string,
  { enabled, personalization }: Pick<Preference, "enabled" | "personalization">,
): Promise<boolean> {
  try {
    const current = parsePreference(rawPreference(owner));
    const device = current?.device ?? crypto.randomUUID();
    if (!enabled || !personalization)
      write(owner, {
        device,
        version: current?.version ?? 0,
        enabled: enabled && !!current?.enabled,
        personalization: false,
        unsynced: true,
      });
    const response = await fetch("/api/analytics/preference", {
      method: "PUT",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ device, enabled, personalization }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) return false;
    write(owner, schema.parse({ device, ...(await response.json()) }));
    return true;
  } catch {
    return false;
  }
}

const OFF = "monai:analytics-off";

/** Último estado conocido de la función, para las páginas sin servidor. */
export function setCaptureOff(off: boolean) {
  try {
    if (off) localStorage.setItem(OFF, "1");
    else localStorage.removeItem(OFF);
  } catch {
    // Sin almacenamiento tampoco hay preferencia: no se captura.
  }
}
export function captureOff() {
  try {
    return localStorage.getItem(OFF) !== null;
  } catch {
    return true;
  }
}
