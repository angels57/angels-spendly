import { connection } from "next/server";
import { getSteps, isAnalyticsAdmin } from "@/lib/analytics/admin";
import { withVariants, type Variant } from "@/lib/analytics/experiments";
import { featureOn } from "@/lib/analytics/flags";
import { readFilters } from "@/lib/analytics/reports";
import {
  activeRules,
  parseDraft,
  ruleCommand,
  simulate,
} from "@/lib/analytics/rule-admin";
import { sameOrigin } from "@/lib/offline/origin";
import { createClient } from "@/lib/supabase/server";

const empty = (status: number) => new Response(null, { status });
const json = (body: unknown) =>
  Response.json(body, { headers: { "Cache-Control": "private, no-store" } });
const SIMULATED_DAYS = 30;

/** Solo la configuración publicada, para quien ha iniciado sesión. */
export async function GET() {
  await connection();
  if (!featureOn("rules") || !featureOn("personalization")) return json([]);
  const db = await createClient();
  const { data, error } = await db.rpc("analytics_rules_active");
  if (error) return empty(error.code === "42501" ? 401 : 503);
  const rules = activeRules(data).filter(
    (rule) => !rule.experiment || featureOn("experiments"),
  );
  return json(
    await withVariants(rules, async (experiment) => {
      const { data: variant } = await db
        .rpc("analytics_experiment_assign", { p_experiment: experiment })
        .throwOnError();
      return variant as Variant | null;
    }),
  );
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return empty(403);
  if (!featureOn("rules") || !(await isAnalyticsAdmin())) return empty(404);
  const parsed = ruleCommand.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return empty(400);
  const command = parsed.data;
  const db = await createClient();
  if (command.op === "simulate") {
    const rule = parseDraft(command.id, command.draft);
    if (!rule) return empty(400);
    const from = new Date(Date.now() - SIMULATED_DAYS * 86_400_000);
    try {
      const sessions = await getSteps(
        readFilters({ from: from.toISOString().slice(0, 10) }),
      );
      return json(
        simulate(
          rule,
          sessions.map((steps, n) =>
            steps.map((step) => ({ ...step, sessionId: String(n) })),
          ),
        ),
      );
    } catch {
      return empty(503);
    }
  }
  const { error } =
    command.op === "save"
      ? await db.rpc("analytics_rule_save", {
          p_id: command.id,
          p_draft: command.draft,
          p_revision: command.revision,
        })
      : command.op === "publish"
        ? await db.rpc("analytics_rule_publish", {
            p_id: command.id,
            p_revision: command.revision,
          })
        : command.op === "activate"
          ? await db.rpc("analytics_rule_activate", {
              p_id: command.id,
              p_version: command.version,
              p_revision: command.revision,
            })
          : await db.rpc("analytics_rules_switch", { p_on: command.on });
  if (!error) return json({});
  if (error.code === "42501") return empty(404);
  return empty(
    error.code === "PT409" ? 409 : error.code === "22023" ? 400 : 503,
  );
}
