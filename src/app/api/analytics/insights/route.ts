import { z } from "zod";
import { LOCALES } from "@/i18n/config";
import { getSummary, isAnalyticsAdmin } from "@/lib/analytics/admin";
import { featureOn } from "@/lib/analytics/flags";
import {
  aggregate,
  askOpenAI,
  generateInsights,
  insightsSchema,
} from "@/lib/analytics/insights";
import { readFilters } from "@/lib/analytics/reports";
import { sameOrigin } from "@/lib/offline/origin";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

const empty = (status: number) => new Response(null, { status });
const claimed = z.object({
  status: z.enum(["none", "new", "used", "quota"]),
  insights: insightsSchema.nullish().catch(null),
});

/** Consultar nunca llama al proveedor. */
export const GET = (request: Request) => respond(request, false);

export function POST(request: Request) {
  return sameOrigin(request) ? respond(request, true) : empty(403);
}

async function respond(request: Request, generate: boolean) {
  try {
    if (!(await isAnalyticsAdmin()) || !featureOn("insights"))
      return empty(404);
    const params = Object.fromEntries(new URL(request.url).searchParams);
    const filters = readFilters(params);
    const locale = z.enum(LOCALES).catch("en").parse(params.locale);
    const metrics = aggregate(await getSummary(filters));
    const key = process.env.OPENAI_API_KEY;
    const model = process.env.OPENAI_INSIGHTS_MODEL;
    const ready = !!key && !!model && metrics.length > 0;

    const db = await createClient();
    const id = JSON.stringify({ ...filters, locale });
    const limit = Number(process.env.ANALYTICS_INSIGHTS_DAILY || 10);
    const { data } = await db
      .rpc("analytics_insight_claim", {
        p_key: id,
        p_limit: generate && ready ? limit : null,
      })
      .throwOnError();
    const { status, insights: saved } = claimed.parse(data);
    let insights = saved ?? null;
    if (status === "new" && key && model) {
      insights = await generateInsights(
        metrics,
        askOpenAI({ key, model, locale }),
      );
      if (insights)
        await db
          .rpc("analytics_insight_store", { p_key: id, p_insights: insights })
          .throwOnError();
    }
    return Response.json(
      {
        metrics,
        insights,
        state: !metrics.length
          ? "few"
          : !ready
            ? "off"
            : insights
              ? "ready"
              : status === "quota"
                ? "quota"
                : status === "none"
                  ? "available"
                  : "failed",
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("analytics: insights", (error as { code?: string })?.code);
    return empty(503);
  }
}
