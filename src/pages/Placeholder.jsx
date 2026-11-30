import { Construction } from "lucide-react";

export default function Placeholder({ title, description }) {
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card p-12 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Construction className="h-7 w-7" />
      </div>
      <h2 className="mt-4 text-xl font-bold">{title}</h2>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        {description || "This page is part of the next iteration. The foundation, design system, auth flow, role routing and Super Admin core are live."}
      </p>
    </div>
  );
}