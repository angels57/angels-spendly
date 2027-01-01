"use client";

import Form from "next/form";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { DEVICES, ROUTES } from "@/lib/analytics/catalog";
import type { Filters, Summary } from "@/lib/analytics/reports";
import type { PathNode } from "@/lib/analytics/paths";
import { Experiments } from "./experiments";
import { Heatmap } from "./heatmap";
import { Insights } from "./insights";
import { Overview } from "./overview";
import { fieldClass, Loaded, useText } from "./parts";
import { PathTree } from "./path-tree";
import { RuleEditor } from "./rule-editor";
import { Sessions } from "./sessions";
import { reportUrl, useReport } from "./use-report";

const TABS = [
  "summary",
  "sessions",
  "paths",
  "heatmap",
  "rules",
  "insights",
  "experiments",
] as const;
type Tab = (typeof TABS)[number];

export function AnalyticsPanel({
  filters,
  tab: requested,
  hidden,
}: {
  filters: Filters;
  tab: unknown;
  /** Secciones apagadas. */
  hidden: string[];
}) {
  const t = useText();
  const pathname = usePathname();
  const tabs = TABS.filter((name) => !hidden.includes(name));
  const tab: Tab = tabs.find((name) => name === requested) ?? "summary";
  const key = JSON.stringify(filters);
  return (
    <div data-private className="flex min-w-0 flex-col gap-4 pb-10">
      <h1 className="text-2xl font-extrabold tracking-tight">{t.title}</h1>
      <nav aria-label={t.title} className="flex flex-wrap gap-1">
        {tabs.map((name) => (
          <Link
            key={name}
            href={`${pathname}?${new URLSearchParams({ ...filters, tab: name })}`}
            aria-current={name === tab ? "page" : undefined}
            className="flex min-h-11 items-center rounded-full px-4 text-sm font-semibold hover:bg-muted aria-[current]:bg-primary aria-[current]:text-primary-foreground"
          >
            {t.tabs[name]}
          </Link>
        ))}
      </nav>
      {tab !== "rules" && tab !== "experiments" && (
        <FilterForm key={key + tab} filters={filters} tab={tab} />
      )}
      {tab === "summary" && <SummaryTab filters={filters} />}
      {tab === "sessions" && <Sessions key={key} filters={filters} />}
      {tab === "paths" && <PathsTab filters={filters} />}
      {tab === "heatmap" && <Heatmap filters={filters} />}
      {tab === "insights" && <Insights key={key} filters={filters} />}
      {tab === "experiments" && <Experiments filters={filters} />}
      {tab === "rules" && <RuleEditor filters={filters} />}
    </div>
  );
}

function SummaryTab({ filters }: { filters: Filters }) {
  const { report } = useReport<Summary>(reportUrl("summary", filters));
  return (
    <Loaded report={report}>
      {(summary) => <Overview summary={summary} filters={filters} />}
    </Loaded>
  );
}

function PathsTab({ filters }: { filters: Filters }) {
  const { report } = useReport<PathNode>(reportUrl("paths", filters));
  return <Loaded report={report}>{(root) => <PathTree root={root} />}</Loaded>;
}

function FilterForm({ filters, tab }: { filters: Filters; tab: Tab }) {
  const t = useText();
  const pathname = usePathname();
  const field = "flex min-w-0 flex-col gap-1 text-sm font-semibold";
  return (
    <Form
      action={pathname}
      className="grid grid-cols-2 items-end gap-3 rounded-2xl border bg-card p-4 md:grid-cols-6"
    >
      <input type="hidden" name="tab" value={tab} />
      <label className={field}>
        {t.from}
        <input
          type="date"
          name="from"
          required
          defaultValue={filters.from}
          className={fieldClass}
        />
      </label>
      <label className={field}>
        {t.until}
        <input
          type="date"
          name="until"
          required
          defaultValue={filters.until}
          className={fieldClass}
        />
      </label>
      <label className={field}>
        {t.device}
        <select
          name="device"
          defaultValue={filters.device ?? ""}
          className={fieldClass}
        >
          <option value="">{t.all}</option>
          {DEVICES.map((device) => (
            <option key={device} value={device}>
              {t.devices[device]}
            </option>
          ))}
        </select>
      </label>
      <label className={field}>
        {t.release}
        <input
          name="release"
          defaultValue={filters.release}
          placeholder={t.all}
          pattern="\d+\.\d+\.\d+"
          className={fieldClass}
        />
      </label>
      <label className={field}>
        {t.route}
        <select
          name="route"
          defaultValue={filters.route ?? ""}
          className={fieldClass}
        >
          <option value="">{t.all}</option>
          {ROUTES.map((route) => (
            <option key={route} value={route}>
              {route}
            </option>
          ))}
        </select>
      </label>
      <Button type="submit" className="h-11">
        {t.apply}
      </Button>
    </Form>
  );
}
