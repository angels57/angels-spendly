import { GO, VioletCard } from "@/components/page-motion";
import { Sparkles, ArrowRight } from "lucide-react";
import Link from "next/link";
import { agenda } from "@/i18n/agenda";
import type { ReactNode } from "react";
export function Overview({
  descriptionId,
  label,
  value,
  note,
  metric,
  amount,
  expense = false,
}: {
  descriptionId?: string;
  label: ReactNode;
  value: string;
  note: ReactNode;
  metric: string;
  amount: string;
  expense?: boolean;
}) {
  return (
    <VioletCard>
      <div className="v4-banner tracking-banner">
        <div>
          <div className="plan-line">{label}</div>
          <strong
            aria-describedby={descriptionId}
            className={expense ? "v4-sum" : ""}
          >
            {value}
          </strong>
          <small>{note}</small>
        </div>
        <div>
          <span>{metric}</span>
          <b>{amount}</b>
        </div>
      </div>
    </VioletCard>
  );
}
export function Suggestion({
  locale,
  title,
  detail,
  action,
  target,
}: {
  locale: keyof typeof agenda;
  title: string;
  detail: string;
  action: string;
  target: string | (() => void);
}) {
  const content = (
    <>
      {action}
      <ArrowRight size={16} />
    </>
  );
  return (
    <article className="spend-advice">
      <div>
        <span>
          <Sparkles size={16} />
          {agenda[locale].suggest}
        </span>
        <h2>{title}</h2>
        <p>{detail}</p>
      </div>
      {typeof target === "string" ? (
        <Link transitionTypes={GO} href={target}>
          {content}
        </Link>
      ) : (
        <button
          type="button"
          className="flex min-h-11 items-center gap-2 font-bold text-primary"
          onClick={target}
        >
          {content}
        </button>
      )}
    </article>
  );
}
