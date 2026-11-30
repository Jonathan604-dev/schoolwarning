import { TrendingDown, TrendingUp } from "lucide-react";

export default function StatCard({ icon: Icon, label, value, trend, accent = "primary" }) {
  const accentClass = {
    primary: "bg-primary/10 text-primary",
    secondary: "bg-secondary/10 text-secondary",
    success: "bg-[color:var(--risk-low)]/15 text-[color:var(--risk-low)]",
    warning: "bg-[color:var(--risk-medium)]/20 text-[color:var(--risk-medium)]",
    danger: "bg-[color:var(--risk-high)]/15 text-[color:var(--risk-high)]",
  }[accent];

  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-[var(--shadow-card)] transition-transform hover:-translate-y-0.5">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</div>
          <div className="mt-2 text-2xl font-bold tracking-tight text-foreground">{value}</div>
        </div>
        {Icon && (
          <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${accentClass}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
      {trend !== undefined && (
        <div className={`mt-3 flex items-center gap-1 text-xs font-medium ${trend >= 0 ? "text-[color:var(--risk-low)]" : "text-[color:var(--risk-high)]"}`}>
          {trend >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
          {Math.abs(trend)}% vs last month
        </div>
      )}
    </div>
  );
}