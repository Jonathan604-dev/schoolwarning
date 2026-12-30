import { Lock } from "lucide-react";
import { Outlet, useLocation } from "react-router-dom";
import { mayOpen } from "@/lib/permissions";
import { useAuthStore } from "@/stores/authStore";

/** The page, or an explanation when the System Administrator turned it off for this person. */
export default function AllowedOutlet() {
  const user = useAuthStore((s) => s.user);
  const { pathname } = useLocation();
  if (mayOpen(user, pathname)) return <Outlet />;
  return (
    <div className="mx-auto mt-10 max-w-md rounded-xl border border-border bg-card p-8 text-center">
      <Lock className="mx-auto h-8 w-8 text-muted-foreground" />
      <h1 className="mt-3 text-lg font-bold text-foreground">This page is turned off for you</h1>
      <p className="mt-1 text-sm text-muted-foreground">Ask the System Administrator if you need it.</p>
    </div>
  );
}
