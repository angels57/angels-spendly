import { z } from "zod";
import {
  getSessions,
  getSummary,
  getTimeline,
  isAnalyticsAdmin,
} from "@/lib/analytics/admin";
import { readFilters } from "@/lib/analytics/reports";

const empty = (status: number) => new Response(null, { status });

export async function GET(request: Request) {
  try {
    if (!(await isAnalyticsAdmin())) return empty(404);
    const params = Object.fromEntries(new URL(request.url).searchParams);
    const filters = readFilters(params);
    let report: unknown;
    if (params.view === "summary") report = await getSummary(filters);
    else if (params.view === "sessions") {
      const before = z.iso.datetime({ offset: true }).optional();
      const cursor = before.safeParse(params.before);
      if (!cursor.success) return empty(400);
      report = await getSessions(filters, cursor.data);
    } else if (params.view === "timeline") {
      const session = z.guid().safeParse(params.session);
      const after = z.coerce.number().int().min(-1).default(-1);
      const cursor = after.safeParse(params.after);
      if (!session.success || !cursor.success) return empty(400);
      report = await getTimeline(session.data, cursor.data);
    } else return empty(400);
    return Response.json(report, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    // Los errores de Postgres no son Error: solo interesa su código.
    console.error("analytics: report", (error as { code?: string })?.code);
    return empty(503);
  }
}
