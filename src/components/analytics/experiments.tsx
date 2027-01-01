"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  difference,
  evaluateTrial,
  sampleSize,
} from "@/lib/analytics/evaluation";
import type {
  Experiment,
  ExperimentCommand,
} from "@/lib/analytics/experiments";
import { rate, type Filters } from "@/lib/analytics/reports";
import type { RuleAdmin, RuleCommand } from "@/lib/analytics/rule-admin";
import { Card, cell, fieldClass, Loaded, useFormat, useText } from "./parts";
import { reportUrl, useReport } from "./use-report";

type Report = {
  experiments: Experiment[];
  rules: RuleAdmin;
  /** Se registran los errores de los que depende la pausa automática. */
  watched: boolean;
};
const labelClass = "flex min-w-0 flex-col gap-1 font-semibold";

export function Experiments({ filters }: { filters: Filters }) {
  const t = useText().experiments;
  const { report, reload } = useReport<Report>(
    reportUrl("experiments", filters),
  );
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function post(
    path: "experiments" | "rules",
    command: ExperimentCommand | RuleCommand,
  ) {
    setBusy(true);
    setNotice("");
    const response = await fetch(`/api/analytics/${path}`, {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(command),
    }).catch(() => null);
    setBusy(false);
    if (response?.ok) reload();
    else
      setNotice(
        response?.status === 409
          ? t.conflict
          : response?.status === 400
            ? t.invalid
            : t.failed,
      );
  }

  return (
    <Loaded report={report}>
      {({ experiments, rules, watched }) => (
        <div className="flex flex-col gap-4">
          <p role="status" className="font-semibold empty:hidden">
            {notice}
          </p>
          {!watched && <p role="alert">{t.unwatched}</p>}
          <StartForm
            rules={rules}
            busy={
              busy ||
              !watched ||
              experiments.some(({ status }) => status === "running")
            }
            start={(command) => void post("experiments", command)}
          />
          {experiments.map((experiment) => {
            const rule = rules.rules.find((r) => r.id === experiment.rule);
            return (
              <Trial
                key={experiment.id}
                experiment={experiment}
                busy={busy}
                released={rule?.active === experiment.version}
                stop={() =>
                  void post("experiments", { op: "stop", id: experiment.id })
                }
                release={() =>
                  rule &&
                  void post("rules", {
                    op: "activate",
                    id: rule.id,
                    version: experiment.version,
                    revision: rule.revision,
                  })
                }
              />
            );
          })}
        </div>
      )}
    </Loaded>
  );
}

function StartForm({
  rules,
  busy,
  start,
}: {
  rules: RuleAdmin;
  busy: boolean;
  start: (command: ExperimentCommand) => void;
}) {
  const t = useText().experiments;
  const f = useFormat();
  const options = rules.rules.flatMap(({ id, version }) =>
    Array.from({ length: version }, (_, i) => ({ id, version: version - i })),
  );
  const [chosen, setChosen] = useState(0);
  const [baseline, setBaseline] = useState(50);
  const [effect, setEffect] = useState(10);
  const [days, setDays] = useState(14);
  const sample = sampleSize(baseline / 100, effect / 100);
  const option = options[chosen];
  const number = (
    label: string,
    value: number,
    min: number,
    max: number,
    set: (value: number) => void,
  ) => (
    <label className={labelClass}>
      {label}
      <input
        type="number"
        required
        min={min}
        max={max}
        value={value}
        className={fieldClass}
        onChange={(e) => set(e.target.valueAsNumber || 0)}
      />
    </label>
  );
  return (
    <Card title={t.title} hint={t.hint}>
      {!option ? (
        <p>{t.needsRule}</p>
      ) : (
        <form
          className="grid grid-cols-2 items-end gap-3 md:grid-cols-4"
          onSubmit={(e) => {
            e.preventDefault();
            start({
              op: "start",
              rule: option.id,
              version: option.version,
              baseline: baseline / 100,
              minEffect: effect / 100,
              days,
            });
          }}
        >
          <label className={labelClass}>
            {t.rule}
            <select
              className={fieldClass}
              value={chosen}
              onChange={(e) => setChosen(Number(e.target.value))}
            >
              {options.map(({ id, version }, i) => (
                <option key={id + version} value={i}>
                  {id} v{version}
                </option>
              ))}
            </select>
          </label>
          {number(t.baseline, baseline, 1, 98, setBaseline)}
          {number(t.effect, effect, 1, 50, setEffect)}
          {number(t.days, days, 7, 28, setDays)}
          <p className="col-span-2 md:col-span-3">
            {sample ? t.sample(f.number(sample)) : t.invalid}
          </p>
          <Button type="submit" className="h-11" disabled={busy || !sample}>
            {t.start}
          </Button>
        </form>
      )}
    </Card>
  );
}

function Trial({
  experiment: e,
  busy,
  released,
  stop,
  release,
}: {
  experiment: Experiment;
  busy: boolean;
  released: boolean;
  stop: () => void;
  release: () => void;
}) {
  const t = useText().experiments;
  const f = useFormat();
  const groups = e.stats && ([e.stats.a, e.stats.b] as const);
  const [a, b] = (groups ?? []).map(({ exposed, saved = 0 }) => ({
    exposed,
    saved,
  }));
  const closed = e.status === "closed" && a && b;
  const result = closed && evaluateTrial({ sample: e.sample, a, b });
  const gap = closed && difference({ a, b });
  const shown = e.status !== "running";
  return (
    <Card
      title={`${e.rule} v${e.version}`}
      hint={`${f.time(e.startsAt)} – ${f.time(e.endsAt)}`}
    >
      <p className="font-semibold">
        {t.status[e.status]}
        {e.reason && ` · ${t.reasons[e.reason]}`}
      </p>
      <p>{t.sample(f.number(e.sample))}</p>
      {groups && (
        <table className="w-full tabular-nums">
          <thead>
            <tr className="border-b text-muted-foreground">
              {[t.group, t.exposed, ...(shown ? [t.saved, t.errors] : [])].map(
                (label) => (
                  <th key={label} scope="col" className={cell}>
                    {label}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {groups.map((g, i) => (
              <tr key={i} className="border-b last:border-0">
                <th scope="row" className={cell}>
                  {i ? t.b : t.a}
                </th>
                <td className={cell}>{f.number(g.exposed)}</td>
                {shown && (
                  <>
                    <td className={cell}>
                      {f.percent(rate(g.saved ?? 0, g.exposed))}
                    </td>
                    <td className={cell}>
                      {f.percent(rate(g.errors ?? 0, g.exposed))}
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!shown && <p className="text-muted-foreground">{t.hidden}</p>}
      {result && <p className="font-semibold">{t.results[result]}</p>}
      {gap && (
        <p>
          {t.gap(f.percent(gap.value), f.percent(gap.low), f.percent(gap.high))}
        </p>
      )}
      {e.status === "running" && (
        <Button
          variant="outline"
          className="h-11 self-start"
          disabled={busy}
          onClick={stop}
        >
          {t.stop}
        </Button>
      )}
      {result === "B" &&
        (released ? (
          <p>{t.released}</p>
        ) : (
          <Button className="h-11 self-start" disabled={busy} onClick={release}>
            {t.release}
          </Button>
        ))}
    </Card>
  );
}
