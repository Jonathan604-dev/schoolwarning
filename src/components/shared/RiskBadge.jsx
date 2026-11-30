const map = {
  High: "bg-[color:var(--risk-high)] text-white",
  Medium: "bg-[color:var(--risk-medium)] text-black",
  Low: "bg-[color:var(--risk-low)] text-white",
};

export default function RiskBadge({ level }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${map[level] || "bg-muted"}`}>
      {level} Risk
    </span>
  );
}