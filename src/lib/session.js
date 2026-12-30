import { useEffect } from "react";
import { toast } from "sonner";
import { authAPI } from "@/lib/api";
import { ACTIVITY_KEY, useAuthStore } from "@/stores/authStore";

const CHECK_EVERY_MS = 20_000;

const lastActivity = () => Number(localStorage.getItem(ACTIVITY_KEY)) || 0;
const noteActivity = () => {
  const now = Date.now();
  if (now - lastActivity() > 5_000) localStorage.setItem(ACTIVITY_KEY, String(now));
};

/** Signs people out after a time without activity, and keeps working people signed in. */
export function useSession() {
  const signedInId = useAuthStore((s) => (s.token ? s.user?.id : null));

  useEffect(() => {
    if (!signedInId) return undefined;
    const limitMs = () => (useAuthStore.getState().user?.sessionMinutes || 60) * 60_000;
    let renewedAt = 0;
    let renewing = false;
    let renewAgain = false;

    // One at a time; a change that arrives meanwhile is fetched right after.
    const renew = async () => {
      if (renewing) {
        renewAgain = true;
        return;
      }
      renewing = true;
      renewedAt = Date.now();
      const { token } = useAuthStore.getState();
      try {
        const res = await authAPI.refresh();
        // Someone may have signed out or in while this was on its way.
        if (useAuthStore.getState().token !== token) return;
        useAuthStore.setState({ token: res.token, user: { ...res.user, role: res.user.role.toLowerCase() } });
      } catch {
        // A refused session is ended by the API client; after a lost connection the next check tries again.
        renewedAt = 0;
      } finally {
        renewing = false;
      }
      if (renewAgain) {
        renewAgain = false;
        if (useAuthStore.getState().token) renew();
      }
    };

    const check = () => {
      if (!useAuthStore.getState().token) return;
      if (Date.now() - lastActivity() > limitMs()) {
        useAuthStore.getState().logout();
        toast.info("You were signed out because the page was not used for a while.", { duration: 10_000 });
      } else if (Date.now() - renewedAt > limitMs() / 3 && lastActivity() > renewedAt) {
        renew();
      }
    };

    const onDbChange = (e) => {
      const { type, id } = e.detail || {};
      if (type === "settings_change" || (type === "user_change" && id === signedInId)) renew();
    };

    // No time stored means the person has just signed in.
    if (!lastActivity()) noteActivity();
    check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    const events = ["pointerdown", "keydown", "wheel", "touchmove"];
    // Look at the clock first: the first click after a long pause must not count as "still working".
    const onInput = () => {
      if (Date.now() - lastActivity() > limitMs()) check();
      else noteActivity();
    };
    events.forEach((name) => window.addEventListener(name, onInput, { passive: true }));
    window.addEventListener("GSN_db_change", onDbChange);
    return () => {
      clearInterval(timer);
      events.forEach((name) => window.removeEventListener(name, onInput));
      window.removeEventListener("GSN_db_change", onDbChange);
    };
  }, [signedInId]);
}
