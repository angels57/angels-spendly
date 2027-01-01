"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FLOWS, type FlowAction } from "@/lib/analytics/catalog";
import type { Filters } from "@/lib/analytics/reports";
import type { RuleAdmin, RuleCommand } from "@/lib/analytics/rule-admin";
import { RULE_ACTIONS, type Draft } from "@/lib/analytics/rule-schema";
import { Card, fieldClass, Loaded, useCode, useFormat, useText } from "./parts";
import { reportUrl, useReport } from "./use-report";

// Primera regla del plan: tres fallos de voz seguidos en diez minutos.
const FIRST: Draft = {
  when: {
    action: "voice_failed",
    count: 3,
    minutes: 10,
    reset: ["voice_success", "save_success"],
  },
  then: "suggest_manual",
  priority: 10,
  cooldownMinutes: 1_440,
};

type Rule = RuleAdmin["rules"][number];

export function RuleEditor({ filters }: { filters: Filters }) {
  const t = useText().rules;
  const f = useFormat();
  const { report, reload } = useReport<RuleAdmin>(reportUrl("rules", filters));
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(command: RuleCommand) {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/analytics/rules", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(command),
      });
      if (!response.ok) {
        setNotice(
          response.status === 409
            ? t.conflict
            : response.status === 400
              ? t.invalid
              : t.failed,
        );
        if (response.status === 409) reload();
        return;
      }
      if (command.op === "simulate") {
        const { sessions, reached } = await response.json();
        setNotice(t.simulated(reached, sessions));
      } else reload();
    } catch {
      setNotice(t.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Loaded report={report}>
      {(data) => (
        <div className="flex flex-col gap-4">
          <Card title={t.title} hint={t.hint}>
            <label className="flex min-h-11 items-center justify-between gap-2 font-semibold">
              {t.enabled}
              <input
                type="checkbox"
                className="size-5 accent-primary"
                checked={data.on}
                disabled={busy}
                onChange={(e) =>
                  void send({ op: "switch", on: e.target.checked })
                }
              />
            </label>
            <p role="status" className="min-h-5 font-semibold">
              {notice}
            </p>
          </Card>
          {data.rules.map((rule) => (
            <RuleCard
              key={rule.id + rule.revision}
              rule={rule}
              busy={busy}
              send={send}
            />
          ))}
          <RuleCard key={"new" + data.rules.length} busy={busy} send={send} />
          <Card title={t.history}>
            {data.audit.length === 0 && <p>{t.noHistory}</p>}
            <ul className="divide-y">
              {data.audit.map((row, i) => (
                <li
                  key={i}
                  className="flex flex-wrap justify-between gap-2 py-2"
                >
                  <span>
                    {t.ops[row.op as keyof typeof t.ops] ?? row.op}
                    {row.rule && ` · ${row.rule}`}
                    {row.version && ` v${row.version}`}
                  </span>
                  <span className="text-muted-foreground">
                    {/* Sin autor si esa cuenta ya no existe. */}
                    {[row.mine ? t.you : row.author, f.time(row.at)]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </Loaded>
  );
}

const toLocal = (iso?: string) =>
  iso
    ? new Date(Date.parse(iso) - 5 * 3_600_000).toISOString().slice(0, 16)
    : "";
const fromLocal = (value: string) =>
  value ? new Date(value + ":00-05:00").toISOString() : undefined;

function RuleCard({
  rule,
  busy,
  send,
}: {
  rule?: Rule;
  busy: boolean;
  send: (command: RuleCommand) => Promise<void>;
}) {
  const t = useText().rules;
  const code = useCode();
  const [id, setId] = useState(rule?.id ?? "");
  const [draft, setDraft] = useState<Draft>(rule?.draft ?? FIRST);
  const revision = rule?.revision ?? 0;
  const dirty = JSON.stringify(draft) !== JSON.stringify(rule?.draft);
  const when = (change: Partial<Draft["when"]>) =>
    setDraft({ ...draft, when: { ...draft.when, ...change } });
  const number = (
    label: string,
    value: number,
    [min, max]: [number, number],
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
  const date = (label: string, name: "from" | "until") => (
    <label className={labelClass}>
      {label}
      <input
        type="datetime-local"
        value={toLocal(draft[name])}
        className={fieldClass}
        onChange={(e) =>
          setDraft({ ...draft, [name]: fromLocal(e.target.value) })
        }
      />
    </label>
  );
  const body = (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void send({ op: "save", id, draft, revision });
      }}
    >
      <div className="grid grid-cols-2 items-end gap-3 md:grid-cols-4">
        {!rule && (
          <label className={labelClass + " col-span-2"}>
            {t.id}
            <input
              required
              value={id}
              pattern="[a-z][a-z0-9_]{0,39}"
              placeholder="manual_after_voice"
              className={fieldClass}
              onChange={(e) => setId(e.target.value)}
            />
          </label>
        )}
        <label className={labelClass + " col-span-2"}>
          {t.when}
          <select
            value={draft.when.action}
            className={fieldClass}
            onChange={(e) => when({ action: e.target.value as FlowAction })}
          >
            {FLOWS.map((name) => (
              <option key={name} value={name}>
                {code(name)}
              </option>
            ))}
          </select>
        </label>
        {number(t.count, draft.when.count, [1, 20], (count) => when({ count }))}
        {number(t.minutes, draft.when.minutes, [1, 60], (minutes) =>
          when({ minutes }),
        )}
        <label className={labelClass + " col-span-2"}>
          {t.then}
          <select className={fieldClass} value={draft.then} disabled>
            {RULE_ACTIONS.map((name) => (
              <option key={name} value={name}>
                {t.actions[name]}
              </option>
            ))}
          </select>
        </label>
        {number(t.priority, draft.priority, [0, 100], (priority) =>
          setDraft({ ...draft, priority }),
        )}
        {number(t.cooldown, draft.cooldownMinutes, [0, 10_080], (n) =>
          setDraft({ ...draft, cooldownMinutes: n }),
        )}
        {date(t.from, "from")}
        {date(t.until, "until")}
      </div>
      <fieldset className="flex flex-wrap gap-x-4">
        <legend className="font-semibold">{t.reset}</legend>
        {FLOWS.map((name) => (
          <label key={name} className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              className="size-5 accent-primary"
              checked={draft.when.reset.includes(name)}
              onChange={(e) =>
                when({
                  reset: FLOWS.filter((other) =>
                    other === name
                      ? e.target.checked
                      : draft.when.reset.includes(other),
                  ),
                })
              }
            />
            {code(name)}
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="h-11" disabled={busy || !dirty}>
          {t.save}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11"
          disabled={busy || !id}
          onClick={() => void send({ op: "simulate", id, draft })}
        >
          {t.simulate}
        </Button>
        {rule && (
          <Button
            type="button"
            variant="outline"
            className="h-11"
            // Se publica lo guardado, que es lo que se revisó.
            disabled={busy || dirty}
            onClick={() => void send({ op: "publish", id, revision })}
          >
            {t.publish}
          </Button>
        )}
      </div>
    </form>
  );
  if (!rule)
    return (
      <Card title={t.add}>
        <details>
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">
            {t.addHint}
          </summary>
          {body}
        </details>
      </Card>
    );
  return (
    <Card
      title={rule.id}
      hint={rule.active ? t.active(rule.active) : t.inactive}
    >
      {body}
      {rule.version > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t pt-3">
          <span className="font-semibold">{t.versions}</span>
          {Array.from({ length: rule.version }, (_, i) => i + 1).map((v) => (
            <Button
              key={v}
              type="button"
              variant={v === rule.active ? "default" : "outline"}
              className="h-11"
              disabled={busy || v === rule.active}
              aria-label={t.activate(v)}
              onClick={() =>
                void send({ op: "activate", id, version: v, revision })
              }
            >
              v{v}
            </Button>
          ))}
          {rule.active && (
            <Button
              type="button"
              variant="ghost"
              className="h-11"
              disabled={busy}
              onClick={() =>
                void send({ op: "activate", id, version: null, revision })
              }
            >
              {t.off}
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
const labelClass = "flex min-w-0 flex-col gap-1 font-semibold";
