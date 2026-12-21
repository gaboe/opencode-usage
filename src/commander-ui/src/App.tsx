import { useState, useEffect, useMemo, useCallback } from "react";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/use-async";
import {
  parseUsageRows,
  formatCost,
  formatCompactNumber,
} from "@/lib/data-utils";
import { HeaderBar } from "@/components/header-bar";
import { UsageSection } from "@/sections/usage-section";
import { AccountsSection } from "@/sections/accounts-section";
import { Wallet, Layers, ArrowDownToLine, Database } from "lucide-react";

type HealthStatus = {
  status: string;
  version: string;
  timestamp: string;
} | null;

function useHealth(intervalMs = 5000) {
  const [health, setHealth] = useState<HealthStatus>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      try {
        const data = await api.health();
        if (!cancelled) {
          setHealth(data);
          setError(false);
        }
      } catch {
        if (!cancelled) setError(true);
      }
    }

    void poll();
    const id = setInterval(() => void poll(), intervalMs);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [intervalMs]);

  return { health, error };
}

type StatCardProps = {
  label: string;
  value: string;
  hint: string;
  icon: React.ReactNode;
  accent?: string;
};

function StatCard({ label, value, hint, icon, accent }: StatCardProps) {
  return (
    <div className="group relative overflow-hidden rounded-xl border border-border/70 bg-card/80 p-4 shadow-sm backdrop-blur-sm transition-colors hover:border-primary/30">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {label}
          </p>
          <p className="mt-1.5 truncate font-mono text-2xl font-semibold tracking-tight tabular-nums">
            {value}
          </p>
          <p className="mt-1 truncate text-[11px] text-muted-foreground">
            {hint}
          </p>
        </div>
        <div
          className={
            accent ??
            "flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
          }
        >
          {icon}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const { health, error: healthError } = useHealth();

  const [provider, setProvider] = useState("all");
  const [days, setDays] = useState("7");
  const [since, setSince] = useState("");
  const [until, setUntil] = useState("");

  const usageParams = useMemo(() => {
    const params: Record<string, string> = {};
    if (provider !== "all") params.provider = provider;
    if (days) params.days = days;
    if (since) params.since = since;
    if (until) params.until = until;
    return params;
  }, [provider, days, since, until]);

  const fetchUsage = useCallback(() => api.usage(usageParams), [usageParams]);

  const usage = useAsync<unknown>(fetchUsage, [usageParams]);

  const dailyRows = useMemo(() => parseUsageRows(usage.data), [usage.data]);

  const overview = useMemo(() => {
    const totals = dailyRows.reduce(
      (acc, row) => {
        acc.cost += row.cost;
        acc.input += row.inputTokens;
        acc.output += row.outputTokens;
        acc.total += row.totalTokens;
        acc.cacheRead += row.cacheRead;
        for (const p of row.providers) acc.providers.add(p);
        return acc;
      },
      {
        cost: 0,
        input: 0,
        output: 0,
        total: 0,
        cacheRead: 0,
        providers: new Set<string>(),
      }
    );
    const cacheRate =
      totals.input + totals.cacheRead > 0
        ? (totals.cacheRead / (totals.input + totals.cacheRead)) * 100
        : 0;
    return { ...totals, cacheRate };
  }, [dailyRows]);

  return (
    <div className="min-h-screen text-foreground">
      <HeaderBar
        health={health}
        healthError={healthError}
        onRefresh={() => usage.refetch()}
      />

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6">
        <section className="space-y-3">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h1 className="text-xl font-semibold tracking-tight">Overview</h1>
              <p className="text-xs text-muted-foreground">
                Usage and spend across your connected providers
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total Spend"
              value={formatCost(overview.cost)}
              hint="Provider-billed cost in range"
              icon={<Wallet className="size-4.5" />}
            />
            <StatCard
              label="Total Tokens"
              value={formatCompactNumber(overview.total)}
              hint={`${formatCompactNumber(overview.input)} in · ${formatCompactNumber(overview.output)} out`}
              icon={<Layers className="size-4.5" />}
            />
            <StatCard
              label="Cache Read"
              value={formatCompactNumber(overview.cacheRead)}
              hint={`${overview.cacheRate.toFixed(1)}% of input context`}
              icon={<Database className="size-4.5" />}
              accent="flex size-9 shrink-0 items-center justify-center rounded-lg bg-chart-2/15 text-chart-2"
            />
            <StatCard
              label="Active Providers"
              value={String(overview.providers.size)}
              hint={
                overview.providers.size > 0
                  ? [...overview.providers].join(", ")
                  : "No usage in range"
              }
              icon={<ArrowDownToLine className="size-4.5" />}
              accent="flex size-9 shrink-0 items-center justify-center rounded-lg bg-chart-3/15 text-chart-3"
            />
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Usage</h2>
              <p className="text-xs text-muted-foreground">
                Daily and monthly token breakdown
              </p>
            </div>
          </div>
          <ErrorBoundary>
            <UsageSection
              dailyRows={dailyRows}
              usageStatus={usage.status}
              usageError={usage.status === "error" ? usage.error : null}
              onRefetch={() => usage.refetch()}
              filters={{ provider, days, since, until }}
              onFilterChange={{
                setProvider,
                setDays,
                setSince,
                setUntil,
              }}
            />
          </ErrorBoundary>
        </section>

        <section className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Accounts</h2>
              <p className="text-xs text-muted-foreground">
                Quota status, connectivity and account controls
              </p>
            </div>
          </div>
          <ErrorBoundary>
            <AccountsSection />
          </ErrorBoundary>
        </section>
      </main>
    </div>
  );
}
