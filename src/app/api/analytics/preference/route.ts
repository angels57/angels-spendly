import { z } from "zod";
import { featureOn } from "@/lib/analytics/flags";
import { sameOrigin } from "@/lib/offline/origin";
import { createClient } from "@/lib/supabase/server";

const body = z.strictObject({
  device: z.uuid(),
  enabled: z.boolean(),
  personalization: z.boolean(),
});

export async function PUT(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const { device, enabled, personalization } = parsed.data;
  // Retirar el permiso funciona aunque la captura esté apagada.
  if (enabled && !featureOn("capture"))
    return new Response(null, { status: 403 });
  const db = await createClient();
  const { data, error } = await db.rpc("analytics_set_preference", {
    p_device: device,
    p_enabled: enabled,
    p_personalization: personalization && featureOn("personalization"),
  });
  if (error)
    return new Response(null, { status: error.code === "42501" ? 401 : 503 });
  return Response.json(data, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
