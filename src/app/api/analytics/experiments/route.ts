import { isAnalyticsAdmin } from "@/lib/analytics/admin";
import { sampleSize } from "@/lib/analytics/evaluation";
import { experimentCommand } from "@/lib/analytics/experiments";
import { featureOn } from "@/lib/analytics/flags";
import { sameOrigin } from "@/lib/offline/origin";
import { createClient } from "@/lib/supabase/server";

const empty = (status: number) => new Response(null, { status });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return empty(403);
  if (!featureOn("experiments") || !(await isAnalyticsAdmin()))
    return empty(404);
  const parsed = experimentCommand.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return empty(400);
  const command = parsed.data;
  const db = await createClient();
  let error: { code: string } | null;
  if (command.op === "start") {
    const sample = sampleSize(command.baseline, command.minEffect);
    if (!sample) return empty(400);
    // La pausa automática necesita ver los errores.
    if (!featureOn("friction")) return empty(409);
    ({ error } = await db.rpc("analytics_experiment_start", {
      p_rule: command.rule,
      p_version: command.version,
      p_baseline: command.baseline,
      p_effect: command.minEffect,
      p_sample: sample,
      p_days: command.days,
    }));
  } else
    ({ error } = await db.rpc("analytics_experiment_stop", {
      p_id: command.id,
    }));
  if (!error) return empty(204);
  if (error.code === "42501") return empty(404);
  if (error.code === "PT409") return empty(409);
  return empty(error.code.startsWith("23") ? 400 : 503);
}
