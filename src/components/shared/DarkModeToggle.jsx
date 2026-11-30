import { Moon, Sun } from "lucide-react";
import { useAuthStore } from "@/stores/authStore";

export default function DarkModeToggle() {
  const darkMode = useAuthStore((s) => s.darkMode);
  const toggle = useAuthStore((s) => s.toggleDarkMode);
  return (
    <button
      onClick={toggle}
      className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-card text-foreground transition-colors hover:bg-accent"
      aria-label="Toggle dark mode"
    >
      {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}