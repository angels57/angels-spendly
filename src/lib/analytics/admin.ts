import "server-only";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { Layout, Surface } from "./catalog";
import { experimentsSchema } from "./experiments";
import { featureOn } from "./flags";
import { buildTree } from "./paths";
import { ruleAdminSchema } from "./rule-admin";
import {
  countsSchema,
  dayRange,
  heatmapSchema,
  pathsSchema,
  sessionsSchema,
  summary,
  timelineSchema,
  type Filters,
} from "./reports";

export const PAGE = 50;

/** Cada consulta vuelve a comprobar el rol en la base de datos. */
export async function isAnalyticsAdmin() {
  // Antes de leer la configuración: sin esto Next fija la respuesta del build.
  await connection();
  if (!featureOn("admin")) return false;
  const db = await createClient();
  const { data } = await db.rpc("analytics_is_admin");
  return data === true;
}

export async function requireAnalyticsAdmin(): Promise<void> {
  if (!(await isAnalyticsAdmin())) notFound();
}

export function filterArgs({ from, until, release, device, route }: Filters) {
  const range = dayRange(from, until);
  return {
    p_from: range.from,
    p_to: range.to,
    p_release: release ?? null,
    p_device: device ?? null,
    p_route: route ?? null,
  };
}

export async function getSummary(filters: Filters) {
  const db = await createClient();
  const { data } = await db
    .rpc("analytics_summary", filterArgs(filters))
    .throwOnError();
  return summary(countsSchema.parse(data));
}

// La consulta trae una fila de más: indica si hay otra página.
function page<T>(rows: T[]) {
  return { rows: rows.slice(0, PAGE), more: rows.length > PAGE };
}

export async function getSessions(filters: Filters, before?: string) {
  const db = await createClient();
  const { data } = await db
    .rpc("analytics_sessions", {
      ...filterArgs(filters),
      p_before: before ?? null,
    })
    .throwOnError();
  return page(sessionsSchema.parse(data));
}

export async function getTimeline(sessionId: string, after = -1) {
  const db = await createClient();
  const { data } = await db
    .rpc("analytics_timeline", { p_session: sessionId, p_after: after })
    .throwOnError();
  return page(timelineSchema.parse(data));
}

const DEPTH = 8;
export async function getSteps(filters: Filters) {
  const db = await createClient();
  const { data } = await db
    .rpc("analytics_paths", filterArgs(filters))
    .throwOnError();
  return pathsSchema.parse(data);
}

export const getPaths = async (filters: Filters) =>
  buildTree(await getSteps(filters), DEPTH);

export async function getRules() {
  const db = await createClient();
  const { data } = await db.rpc("analytics_rules_admin").throwOnError();
  return ruleAdminSchema.parse(data);
}

export async function getExperiments() {
  const db = await createClient();
  const [{ data }, rules] = await Promise.all([
    db.rpc("analytics_experiments_admin").throwOnError(),
    getRules(),
  ]);
  return {
    experiments: experimentsSchema.parse(data),
    rules,
    watched: featureOn("friction"),
  };
}

export async function getHeatmap(
  filters: Filters,
  surface: Surface,
  layout: Layout,
) {
  const db = await createClient();
  const { data } = await db
    .rpc("analytics_heatmap", {
      ...filterArgs(filters),
      p_surface: surface,
      p_layout: layout,
    })
    .throwOnError();
  return heatmapSchema.parse(data);
}
