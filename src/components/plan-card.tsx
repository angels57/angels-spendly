import Link from "next/link";
import { ChartPie, CreditCard, PiggyBank, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
export function PlanCard({
  href,
  title,
  type,
  children,
}: {
  href: string;
  title: string;
  type: "budget" | "credits" | "savings";
  children: ReactNode;
}) {
  const Icon = { budget: ChartPie, credits: CreditCard, savings: PiggyBank }[
    type
  ];
  return (
    <Link
      href={href}
      className={"plan-card " + (type === "budget" ? "plan-purple" : "")}
    >
      <div className="plan-line">
        <i>
          <Icon size={21} />
        </i>
        <h2>{title}</h2>
        <ChevronRight size={17} className="ml-auto" />
      </div>
      {children}
    </Link>
  );
}
export function Meter({ value, target }: { value: number; target: number }) {
  return (
    <div className="plan-meter" aria-hidden>
      <i
        style={{
          width:
            Math.max(
              0,
              Math.min(
                100,
                target ? (100 * value) / target : value > 0 ? 100 : 0,
              ),
            ) + "%",
        }}
      />
    </div>
  );
}
