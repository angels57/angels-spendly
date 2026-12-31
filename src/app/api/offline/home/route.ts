import { sameOrigin } from "@/lib/offline/origin";
import { z } from "zod";
import { makeSnapshot, type HomeRows } from "@/lib/offline/snapshot";
import { toISODate } from "@/lib/parser";
import { currencySchema } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";
import { userNow } from "@/lib/today";

const body = z.object({
  scope: z.object({
    userId: z.uuid(),
    listId: z.uuid(),
    currency: currencySchema,
  }),
  ids: z.array(z.uuid()),
});
const headers = { "Cache-Control": "private, no-store" };
const fail = (status: number) => new Response(null, { status, headers });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail(403);
  try {
    const parsed = body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail(400);
    const { scope, ids } = parsed.data;
    const db = await createClient();
    const verifiedAt = Date.now();
    const {
      data: { user },
      error: authError,
    } = await db.auth.getUser();
    if (
      authError &&
      (authError.status === 429 || (authError.status ?? 503) >= 500)
    )
      return fail(503);
    if (!user) return fail(401);
    if (user.id !== scope.userId) return fail(403);
    const asOf = toISODate(await userNow());
    const { data, error } = await db.rpc("offline_home", {
      p_list: scope.listId,
      p_currency: scope.currency,
      p_today: asOf,
      p_ids: ids,
    });
    if (error || !data) return fail(error?.code === "42501" ? 403 : 503);
    return Response.json(
      { ...makeSnapshot(scope, asOf, data as HomeRows), verifiedAt },
      {
        headers,
      },
    );
  } catch {
    return fail(503);
  }
}
