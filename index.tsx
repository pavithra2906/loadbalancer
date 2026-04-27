import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, Database, Gauge, Network, Pause, Play, Server } from "lucide-react";
import {
  chooseNode,
  createInitialNodes,
  emptyStats,
  recordDecision,
  updateNode,
  type DBStats,
  type NodeState,
  type RoutingDecision,
} from "@/lib/loadbalancer";
import { NodeCard } from "@/components/dashboard/NodeCard";
import { MetricsChart } from "@/components/dashboard/MetricsChart";
import { DecisionsLog } from "@/components/dashboard/DecisionsLog";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Predictive Load Balancer — OS Metrics + ML" },
      {
        name: "description",
        content:
          "Real-time predictive system load balancing dashboard using OS metrics, ML forecasting, DBMS analytics, and weighted routing algorithms.",
      },
    ],
  }),
  component: Index,
});

function Stat({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div
      className="rounded-xl border border-border p-4"
      style={{ background: "var(--gradient-surface)", boxShadow: "var(--shadow-card)" }}
    >
      <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className="mt-2 font-mono text-2xl font-semibold text-foreground tabular-nums">{value}</div>
      {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

function Index() {
  const [nodes, setNodes] = useState<NodeState[]>(() => createInitialNodes());
  const [stats, setStats] = useState<DBStats>(() => emptyStats());
  const [running, setRunning] = useState(true);
  const [target, setTarget] = useState<string | null>(null);
  const tickRef = useRef(0);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      tickRef.current += 1;
      setNodes((prev) => {
        const updated = prev.map((n, i) => updateNode(n, tickRef.current, i * 13));
        // Simulate 1-3 incoming requests per tick → balancer routes them
        const reqCount = 1 + Math.floor(Math.random() * 3);
        let working = updated;
        let lastChosen: string | null = null;
        setStats((s) => {
          let next = s;
          for (let r = 0; r < reqCount; r++) {
            const decision = chooseNode(working);
            lastChosen = decision.chosen;
            const latency = 12 + Math.random() * 40 + working.find((n) => n.id === decision.chosen)!.forecast.load * 0.4;
            next = recordDecision(next, decision, latency);
            // bump chosen node's last sample slightly to reflect added load
            working = working.map((n) =>
              n.id === decision.chosen
                ? {
                    ...n,
                    history: n.history.map((h, idx, arr) =>
                      idx === arr.length - 1 ? { ...h, cpu: Math.min(100, h.cpu + 1.2), rps: h.rps + 1 } : h,
                    ),
                  }
                : n,
            );
          }
          return next;
        });
        if (lastChosen) setTarget(lastChosen);
        return working;
      });
    }, 800);
    return () => clearInterval(id);
  }, [running]);

  const totalLoad = useMemo(() => {
    if (nodes.length === 0) return 0;
    return nodes.reduce((a, n) => a + n.forecast.load, 0) / nodes.length;
  }, [nodes]);

  const healthy = nodes.filter((n) => n.status === "healthy").length;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-sidebar/60 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-lg"
              style={{ background: "var(--gradient-primary)", boxShadow: "var(--shadow-glow)" }}
            >
              <Network className="h-5 w-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="font-mono text-base font-semibold text-foreground">PredictiveLB</h1>
              <p className="text-xs text-muted-foreground">
                ML-driven load balancing · OS metrics · DBMS analytics
              </p>
            </div>
          </div>
          <button
            onClick={() => setRunning((r) => !r)}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
          >
            {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {running ? "Pause" : "Resume"}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-6 py-6">
        {/* Top stats */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Stat
            icon={<Server className="h-3.5 w-3.5" />}
            label="Healthy nodes"
            value={`${healthy}/${nodes.length}`}
            hint="cluster status"
          />
          <Stat
            icon={<Gauge className="h-3.5 w-3.5" />}
            label="Avg predicted load"
            value={`${totalLoad.toFixed(1)}%`}
            hint="next-tick forecast"
          />
          <Stat
            icon={<Activity className="h-3.5 w-3.5" />}
            label="Avg latency"
            value={`${stats.avgLatencyMs.toFixed(1)} ms`}
            hint="rolling mean"
          />
          <Stat
            icon={<Database className="h-3.5 w-3.5" />}
            label="Routed requests"
            value={stats.totalRequests.toLocaleString()}
            hint="persisted in DBMS"
          />
        </div>

        {/* Chart */}
        <section
          className="rounded-xl border border-border p-5"
          style={{ background: "var(--gradient-surface)", boxShadow: "var(--shadow-card)" }}
        >
          <div className="mb-4 flex items-end justify-between">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-foreground">
                CPU utilization · live + forecast
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Solid = observed OS metrics · Dashed = ML 5-tick forecast (EWMA + linear regression)
              </p>
            </div>
            <div className="flex gap-3 text-xs text-muted-foreground">
              {nodes.map((n, i) => (
                <span key={n.id} className="flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: `var(--chart-${i + 1})` }}
                  />
                  {n.name}
                </span>
              ))}
            </div>
          </div>
          <MetricsChart nodes={nodes} />
        </section>

        {/* Nodes grid */}
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-foreground">
            Node telemetry
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {nodes.map((n) => (
              <NodeCard key={n.id} node={n} isTarget={target === n.id} />
            ))}
          </div>
        </section>

        {/* Routing + analytics */}
        <section className="grid gap-4 lg:grid-cols-3">
          <div
            className="rounded-xl border border-border p-5 lg:col-span-2"
            style={{ background: "var(--gradient-surface)", boxShadow: "var(--shadow-card)" }}
          >
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-foreground">
              Balancer decisions
            </h2>
            <p className="mb-4 text-xs text-muted-foreground">
              Weighted predictive least-load: <span className="font-mono">score = (0.5·CPÛ + 0.3·RAM̂ + 0.2·IO) × (100/capacity)</span>
            </p>
            <div className="max-h-96 overflow-y-auto pr-1">
              <DecisionsLog decisions={stats.decisions} nodes={nodes} />
            </div>
          </div>

          <div
            className="rounded-xl border border-border p-5"
            style={{ background: "var(--gradient-surface)", boxShadow: "var(--shadow-card)" }}
          >
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-foreground">
              DBMS analytics
            </h2>
            <p className="mb-4 text-xs text-muted-foreground">
              Aggregated from in-memory request log
            </p>
            <div className="space-y-3">
              {nodes.map((n) => {
                const row = stats.perNode[n.id] ?? { count: 0, avgScore: 0 };
                const share = stats.totalRequests
                  ? (row.count / stats.totalRequests) * 100
                  : 0;
                return (
                  <div key={n.id}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-mono text-foreground">{n.name}</span>
                      <span className="font-mono text-muted-foreground tabular-nums">
                        {row.count} req · {share.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${share}%`,
                          background: "var(--gradient-primary)",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <footer className="pb-6 pt-2 text-center text-xs text-muted-foreground">
          Simulated cluster · {nodes.length} nodes · model: EWMA + linear-regression slope · algo: weighted predictive least-load
        </footer>
      </main>
    </div>
  );
}
