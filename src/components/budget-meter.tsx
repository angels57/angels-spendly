export function BudgetMeter({
  label,
  ratio,
  near = false,
}: {
  label: string;
  ratio: number;
  near?: boolean;
}) {
  const percent = Math.min(100, ratio * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      className="h-2 overflow-hidden rounded-full bg-track"
    >
      <div
        className={`bar-fill h-full rounded-full ${ratio > 1 ? "bg-destructive" : near ? "bg-(--pending)" : "bg-primary"}`}
        style={{ "--p": percent } as React.CSSProperties}
      />
    </div>
  );
}
