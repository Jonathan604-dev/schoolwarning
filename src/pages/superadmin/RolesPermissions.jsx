import { useEffect, useState } from "react";
import { KeyRound, ShieldCheck, Save, RefreshCw, Lock, CheckCircle2, Info } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { settingsAPI } from "@/lib/api";

export default function RolesPermissions() {
  const [rolesMatrix, setRolesMatrix] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadMatrix = async () => {
    setLoading(true);
    try {
      const res = await settingsAPI.get();
      if (res?.success && Array.isArray(res.rolesMatrix)) {
        setRolesMatrix(res.rolesMatrix);
        setCatalog(res.permissionCatalog || []);
      }
    } catch (err) {
      toast.error("Failed to load roles matrix: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMatrix();
  }, []);

  const togglePermission = (roleName, permKey) => {
    setRolesMatrix((prev) =>
      prev.map((r) => {
        if (r.role !== roleName) return r;
        const exists = r.permissions.includes(permKey);
        return {
          ...r,
          permissions: exists
            ? r.permissions.filter((p) => p !== permKey)
            : [...r.permissions, permKey],
        };
      })
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await settingsAPI.update({ rolesMatrix });
      if (res?.success) {
        toast.success("Permissions saved. They work immediately.");
      }
    } catch (err) {
      toast.error("Save failed: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Permissions</h1>
          <p className="text-sm text-muted-foreground">
            Choose what the Head Teacher and the teachers may do.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleSave}
            disabled={saving || loading}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-[color:var(--uk-blue)] px-4 text-xs font-semibold text-white hover:bg-[color:var(--uk-blue)]/90 disabled:opacity-60 cursor-pointer shadow-sm"
          >
            {saving ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            {saving ? "Saving..." : "Save permissions"}
          </button>
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 text-xs">
        <Info className="h-4 w-4 shrink-0 text-primary mt-0.5" />
        <p className="text-muted-foreground leading-relaxed">
          The System Administrator can always do everything. A dash means this action is never available to that role. To limit one person only, open <Link to="/superadmin/user-management" className="font-semibold text-primary hover:underline">User Management</Link>.
        </p>
      </div>

      {/* Role Summary Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        {rolesMatrix.map((roleObj) => (
          <div key={roleObj.role} className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary">
                <KeyRound className="h-3 w-3" /> {roleObj.role}
              </span>
              <span className="text-xs font-semibold text-muted-foreground">
                {roleObj.permissions.length} permissions
              </span>
            </div>
            <h2 className="text-base font-bold text-foreground">{roleObj.label}</h2>
            <p className="text-xs text-muted-foreground leading-relaxed">{roleObj.scope}</p>
          </div>
        ))}
      </div>

      {/* Interactive Permission Matrix */}
      <div className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-5 py-3.5 bg-muted/20">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[color:var(--uk-blue)]" />
            <h3 className="text-sm font-bold text-foreground">What each role may do</h3>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <Lock className="h-3 w-3" /> Checked by the server on every action
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-muted-foreground uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3 font-semibold">Action</th>
                {rolesMatrix.map((r) => (
                  <th key={r.role} className="px-4 py-3 text-center font-semibold">
                    {r.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {catalog.map((perm) => (
                <tr key={perm.key} className="hover:bg-muted/20 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-foreground">{perm.label}</div>
                  </td>
                  {rolesMatrix.map((r) => {
                    if (!perm.roles.includes(r.role)) return <td key={r.role} className="px-4 py-3 text-center text-muted-foreground">-</td>;
                    const checked = r.permissions.includes(perm.key);
                    return (
                      <td key={r.role} className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => togglePermission(r.role, perm.key)}
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                            checked
                              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-600"
                              : "border-border bg-background text-muted-foreground hover:bg-muted"
                          }`}
                          role="checkbox"
                          aria-checked={checked}
                          aria-label={`${perm.label}: ${r.label}`}
                          title={checked ? "Allowed. Click to turn off" : "Turned off. Click to allow"}
                        >
                          {checked ? <CheckCircle2 className="h-4 w-4" /> : <span className="h-2 w-2 rounded-full bg-border" />}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
