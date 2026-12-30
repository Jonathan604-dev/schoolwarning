import { Link } from "react-router-dom";
import { mayOpen } from "@/lib/permissions";
import { useAuthStore } from "@/stores/authStore";

/** A link that is not shown when its page is turned off for this person. */
export default function AllowedLink(props) {
  const user = useAuthStore((s) => s.user);
  return mayOpen(user, String(props.to).split("?")[0]) ? <Link {...props} /> : null;
}
