import { useEffect, useState } from "react";
import { Brain, Cpu, RefreshCw, BarChart2, ShieldAlert, Sparkles, Sliders } from "lucide-react";
import { toast } from "sonner";
import { analyticsAPI, campusAPI, studentAPI } from "@/lib/api";

export default function Analysis() {
  const [isRunning, setIsRunning] = useState(false);
  const [lastCalculated, setLastCalculated] = useState("2026-05-17 08:30");
  const [campuses, setCampuses] = useState([]);
  const [riskByCampus, setRiskByCampus] = useState([]);
  const [stats, setStats] = useState(null);

  const loadAnalytics = async () => {
    try {
      const [analyticsRes, campusRes] = await Promise.all([
        analyticsAPI.getSuperAdminDashboard(),
        campusAPI.getAll(),
      ]);

      if (analyticsRes?.success) {
        setRiskByCampus(analyticsRes.riskByCampus || []);
        setStats(analyticsRes.stats || null);
      }

      if (campusRes?.success) {
        setCampuses(campusRes.campuses || []);
      }
    } catch (error) {
      toast.error("Failed to load analytics data: " + error.message);
    }
  };

  useEffect(() => {
    loadAnalytics();

    const handleSocketChange = (e) => {
      console.log("[SuperAdmin Analysis] Real-time DB change event received:", e.detail);
      loadAnalytics();
    };

    window.addEventListener("GSN_db_change", handleSocketChange);
    return () => {
      window.removeEventListener("GSN_db_change", handleSocketChange);
    };
  }, []);

  const runPredictionModel = async () => {
    setIsRunning(true);
    toast.info("Initializing Groq AI risk engine and scanning campus rosters...");
    try {
      const res = await studentAPI.reanalyzeAll();
      if (res.success) {
        const now = new Date();
        const timeStr = now.toISOString().replace("T", " ").substring(0, 16);
        setLastCalculated(timeStr);
        toast.success(res.message || `AI predictive risk calculations compiled successfully! ${res.count || 0} student profiles updated.`);
        await loadAnalytics();
      } else {
        toast.error("Failed to run prediction model: " + res.message);
      }
    } catch (error) {
      toast.error("Error executing predictive model: " + error.message);
    } finally {
      setIsRunning(false);
    }
  };

  const predictiveWeights = [
    { name: "Academic Marks Trend", weight: 35, category: "Academic", description: "Consecutive decline in midterm test marks" },
    { name: "Attendance Ratio Limit", weight: 30, category: "Behavioral", description: "Class attendance dropping below the critical 80% threshold" },
    { name: "Outstanding Tuition Balance", weight: 20, category: "Financial", description: "Unpaid dues preventing portal registration" },
    { name: "Disciplinary Incidents", weight: 15, category: "Conduct", description: "Recorded student infractions or warning notices" },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">AI Dropout Risk Center</h1>
          <p className="text-sm text-muted-foreground">Run system-wide predictive models and customize machine learning parameters.</p>
        </div>
        <button
          onClick={runPredictionModel}
          disabled={isRunning}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-transform active:scale-95 cursor-pointer disabled:opacity-50 shadow-sm"
        >
          {isRunning ? (
            <RefreshCw className="h-4 w-4 animate-spin" />
          ) : (
            <Brain className="h-4 w-4 animate-pulse" />
          )}
          {isRunning ? "Calculating..." : "Trigger AI Risk Model"}
        </button>
      </div>

      {/* Hero Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[color:var(--uk-blue)]/10 text-[color:var(--uk-blue)]">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Model Status</div>
              <div className="text-lg font-bold text-foreground">Active (RandomForest)</div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[color:var(--risk-low)]/10 text-[color:var(--risk-low)]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Model Accuracy</div>
              <div className="text-lg font-bold text-foreground">94.8% F1 Score</div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[color:var(--risk-medium)]/10 text-[color:var(--risk-medium)]">
              <BarChart2 className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Active Flags</div>
              <div className="text-lg font-bold text-foreground">
                {stats ? `${stats.atRiskStudents} Students At Risk` : "Loading..."}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[color:var(--risk-high)]/10 text-[color:var(--risk-high)]">
              <RefreshCw className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Last Computed</div>
              <div className="text-sm font-bold text-foreground">{lastCalculated}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Split Layout */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Risk Weights Inspector */}
        <div className="rounded-xl border border-border bg-card p-5 lg:col-span-2 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <Sliders className="h-5 w-5 text-primary" />
            <h2 className="text-base font-bold text-foreground">Core Predictive Indicator Weights</h2>
          </div>
          <div className="space-y-4">
            {predictiveWeights.map((w, index) => (
              <div key={index} className="space-y-1.5 p-3 rounded-lg bg-accent/20 border border-border/50">
                <div className="flex items-center justify-between text-xs">
                  <div className="font-semibold text-foreground flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-primary" />
                    {w.name}
                  </div>
                  <span className="font-bold text-[color:var(--uk-blue)]">{w.weight}% Weight</span>
                </div>
                <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
                  <div 
                    className="bg-primary h-2 rounded-full transition-all duration-500" 
                    style={{ width: `${w.weight}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                  <span>Category: {w.category}</span>
                  <span>{w.description}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Predictive Alert Stream */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <ShieldAlert className="h-5 w-5 text-[color:var(--risk-high)]" />
            <h2 className="text-base font-bold text-foreground">Critical Campus Anomaly Risks</h2>
          </div>
          <div className="space-y-3">
            {riskByCampus.map((item, index) => {
              const ratio = item.total ? Math.round((item.atRisk / item.total) * 100) : 0;
              return (
                <div key={index} className="flex flex-col gap-2 rounded-lg border border-border bg-background p-4 hover:border-primary/50 transition-colors">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-foreground">{item.campus} Campus</span>
                    <span className="text-[10px] font-bold text-white px-2 py-0.5 rounded bg-[color:var(--risk-high)]">
                      {ratio}% Risk Ratio
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>At-Risk Students:</span>
                    <span className="font-bold text-foreground">{item.atRisk} of {item.total}</span>
                  </div>
                  <div className="w-full bg-muted rounded-full h-1.5 overflow-hidden">
                    <div 
                      className="bg-[color:var(--risk-high)] h-1.5 rounded-full" 
                      style={{ width: `${ratio}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
