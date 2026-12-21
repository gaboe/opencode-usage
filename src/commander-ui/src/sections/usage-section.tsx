import { useState, useMemo, Fragment } from "react";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import {
  type UsageRow,
  type ProviderDetail,
  aggregateMonthly,
  formatNumber,
  formatCompactNumber,
  formatCost,
} from "@/lib/data-utils";
import { RefreshCw, ChevronRight, ChevronDown, BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";

const RANGE_PRESETS = [
  { label: "1D", days: "1" },
  { label: "7D", days: "7" },
  { label: "30D", days: "30" },
  { label: "90D", days: "90" },
] as const;

type UsageSectionProps = {
  dailyRows: UsageRow[];
  usageStatus: string;
  usageError: Error | null;
  onRefetch: () => void;
  filters: {
    provider: string;
    days: string;
    since: string;
    until: string;
  };
  onFilterChange: {
    setProvider: (v: string) => void;
    setDays: (v: string) => void;
    setSince: (v: string) => void;
    setUntil: (v: string) => void;
  };
};

function ProviderRow({ detail }: { detail: ProviderDetail }) {
  const total = detail.input + detail.output;
  return (
    <TableRow className="border-0 bg-muted/20 hover:bg-muted/30">
      <TableCell />
      <TableCell className="pl-7">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {detail.provider}
        </span>
        <span className="ml-2 text-[10px] text-muted-foreground">
          {detail.models.join(", ")}
        </span>
      </TableCell>
      <TableCell className="text-right font-mono text-[11px] tabular-nums text-muted-foreground">
        {formatNumber(detail.input)}
      </TableCell>
      <TableCell className="text-right font-mono text-[11px] tabular-nums text-muted-foreground">
        {formatNumber(detail.output)}
      </TableCell>
      <TableCell className="text-right font-mono text-[11px] tabular-nums text-muted-foreground">
        {formatNumber(total)}
      </TableCell>
      <TableCell className="text-right font-mono text-[11px] tabular-nums text-muted-foreground">
        {formatCost(detail.cost)}
      </TableCell>
    </TableRow>
  );
}

function CacheRow({ row }: { row: UsageRow }) {
  const hasCacheOrReasoning =
    row.cacheWrite > 0 || row.cacheRead > 0 || row.reasoning > 0;
  if (!hasCacheOrReasoning) return null;
  return (
    <TableRow className="border-0 bg-muted/10 hover:bg-muted/20">
      <TableCell />
      <TableCell className="pl-7">
        <span className="text-[10px] italic text-muted-foreground/80">
          {row.cacheWrite > 0 && `cache-write: ${formatNumber(row.cacheWrite)}`}
          {row.cacheWrite > 0 && (row.cacheRead > 0 || row.reasoning > 0)
            ? "  "
            : ""}
          {row.cacheRead > 0 && `cache-read: ${formatNumber(row.cacheRead)}`}
          {row.cacheRead > 0 && row.reasoning > 0 ? "  " : ""}
          {row.reasoning > 0 && `reasoning: ${formatNumber(row.reasoning)}`}
        </span>
      </TableCell>
      <TableCell colSpan={4} />
    </TableRow>
  );
}

function UsageChart({ rows }: { rows: UsageRow[] }) {
  const chartRows = useMemo(() => {
    const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
    return sorted.slice(-14);
  }, [rows]);

  if (chartRows.length === 0) return null;
  const max = Math.max(...chartRows.map((r) => r.totalTokens), 1);

  return (
    <div className="rounded-xl border border-border/60 bg-muted/15 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BarChart3 className="size-3.5 text-primary" />
          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Daily tokens
          </span>
        </div>
        <span className="font-mono text-[10px] text-muted-foreground">
          last {chartRows.length} day{chartRows.length === 1 ? "" : "s"}
        </span>
      </div>
      <div className="flex h-28 items-end gap-1.5">
        {chartRows.map((row) => {
          const height = Math.max((row.totalTokens / max) * 100, 2);
          return (
            <div
              key={row.date}
              className="group relative flex flex-1 flex-col items-center gap-1.5"
              title={`${row.date} · ${formatCompactNumber(row.totalTokens)} tokens · ${formatCost(row.cost)}`}
            >
              <div className="relative flex h-24 w-full items-end">
                <div
                  className="w-full rounded-t-md bg-gradient-to-t from-primary/50 to-primary transition-all group-hover:from-primary/70 group-hover:to-primary"
                  style={{ height: `${height}%` }}
                />
              </div>
              <span className="font-mono text-[9px] text-muted-foreground/70">
                {row.date.slice(5)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function UsageTable({ rows }: { rows: UsageRow[] }) {
  const [expandedDate, setExpandedDate] = useState<string | null>(null);

  if (rows.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border/70 py-10 text-center">
        <p className="text-sm font-medium">No usage data</p>
        <p className="text-xs text-muted-foreground">
          Try widening the date range or clearing the provider filter.
        </p>
      </div>
    );
  }

  const totals = {
    inputTokens: rows.reduce((s, r) => s + r.inputTokens, 0),
    outputTokens: rows.reduce((s, r) => s + r.outputTokens, 0),
    totalTokens: rows.reduce((s, r) => s + r.totalTokens, 0),
    cost: rows.reduce((s, r) => s + r.cost, 0),
  };

  function toggleRow(date: string) {
    setExpandedDate((prev) => (prev === date ? null : date));
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border/60">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/30 hover:bg-muted/30">
            <TableHead>Date</TableHead>
            <TableHead>Models</TableHead>
            <TableHead className="text-right">Input</TableHead>
            <TableHead className="text-right">Output</TableHead>
            <TableHead className="text-right">Total</TableHead>
            <TableHead className="text-right">Cost</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const expanded = expandedDate === row.date;
            const hasDetails = row.providerDetails.length > 0;
            return (
              <Fragment key={row.date}>
                <TableRow
                  className={cn(
                    hasDetails && "cursor-pointer",
                    expanded && "bg-accent/40 hover:bg-accent/40"
                  )}
                  onClick={() => hasDetails && toggleRow(row.date)}
                >
                  <TableCell className="font-mono text-xs">
                    <span className="flex items-center gap-1.5">
                      {hasDetails &&
                        (expanded ? (
                          <ChevronDown className="size-3 text-muted-foreground" />
                        ) : (
                          <ChevronRight className="size-3 text-muted-foreground" />
                        ))}
                      {row.date}
                    </span>
                  </TableCell>
                  <TableCell className="max-w-56 truncate text-xs">
                    {row.models.join(", ")}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">
                    {formatNumber(row.inputTokens)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">
                    {formatNumber(row.outputTokens)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">
                    {formatNumber(row.totalTokens)}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs tabular-nums">
                    {formatCost(row.cost)}
                  </TableCell>
                </TableRow>
                {expanded &&
                  row.providerDetails.map((pd) => (
                    <ProviderRow key={pd.provider} detail={pd} />
                  ))}
                {expanded && <CacheRow row={row} />}
              </Fragment>
            );
          })}
          <TableRow className="border-t-2 border-border bg-muted/30 hover:bg-muted/30">
            <TableCell className="font-mono text-xs font-semibold">
              Total
            </TableCell>
            <TableCell />
            <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
              {formatNumber(totals.inputTokens)}
            </TableCell>
            <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
              {formatNumber(totals.outputTokens)}
            </TableCell>
            <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
              {formatNumber(totals.totalTokens)}
            </TableCell>
            <TableCell className="text-right font-mono text-xs font-semibold tabular-nums">
              {formatCost(totals.cost)}
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  );
}

export function UsageSection({
  dailyRows,
  usageStatus,
  usageError,
  onRefetch,
  filters,
  onFilterChange,
}: UsageSectionProps) {
  const [view, setView] = useState<"daily" | "monthly">("daily");
  const monthlyRows = useMemo(() => aggregateMonthly(dailyRows), [dailyRows]);
  const rows = view === "daily" ? dailyRows : monthlyRows;

  const providers = useMemo(() => {
    const set = new Set<string>(["all"]);
    for (const row of dailyRows) {
      for (const p of row.providers) set.add(p);
    }
    if (set.size === 1) {
      for (const p of ["anthropic", "antigravity", "codex"]) set.add(p);
    }
    return [...set];
  }, [dailyRows]);

  const rangeActive = !filters.since && !filters.until;

  return (
    <Card className="border-border/70 bg-card/80 shadow-sm backdrop-blur-sm">
      <CardContent className="space-y-5 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {RANGE_PRESETS.map((preset) => (
              <Button
                key={preset.days}
                variant={
                  rangeActive && filters.days === preset.days
                    ? "default"
                    : "outline"
                }
                size="sm"
                className="h-8 rounded-lg px-3 text-xs"
                onClick={() => {
                  onFilterChange.setDays(preset.days);
                  onFilterChange.setSince("");
                  onFilterChange.setUntil("");
                }}
              >
                {preset.label}
              </Button>
            ))}
            <div className="ml-1 flex gap-px">
              <Button
                variant={view === "daily" ? "default" : "outline"}
                size="sm"
                className="h-8 rounded-l-lg rounded-r-none px-3 text-xs"
                onClick={() => setView("daily")}
              >
                Daily
              </Button>
              <Button
                variant={view === "monthly" ? "default" : "outline"}
                size="sm"
                className="h-8 rounded-l-none rounded-r-lg px-3 text-xs"
                onClick={() => setView("monthly")}
              >
                Monthly
              </Button>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={onRefetch}
            className="h-8 rounded-lg px-2.5 text-xs"
          >
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
        </div>

        <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              Provider
            </label>
            <Select
              value={filters.provider}
              onValueChange={(v) => v && onFilterChange.setProvider(v)}
            >
              <SelectTrigger className="h-9 w-full rounded-lg">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {providers.map((p) => (
                  <SelectItem key={p} value={p}>
                    {p === "all" ? "All providers" : p}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              Days
            </label>
            <Input
              type="number"
              value={filters.days}
              onChange={(e) => onFilterChange.setDays(e.target.value)}
              className="h-9 rounded-lg tabular-nums"
              min={1}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              Since
            </label>
            <Input
              type="date"
              value={filters.since}
              onChange={(e) => onFilterChange.setSince(e.target.value)}
              className="h-9 rounded-lg"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              Until
            </label>
            <Input
              type="date"
              value={filters.until}
              onChange={(e) => onFilterChange.setUntil(e.target.value)}
              className="h-9 rounded-lg"
            />
          </div>
        </div>

        {usageStatus === "success" && view === "daily" && (
          <UsageChart rows={dailyRows} />
        )}

        {usageStatus === "loading" && (
          <div className="space-y-2">
            {[1, 2, 3, 4, 5].map((k) => (
              <div
                key={k}
                className="flex items-center gap-4 rounded-lg px-3 py-2"
              >
                <Skeleton className="h-3.5 w-20" />
                <Skeleton className="h-3.5 flex-1" />
                <Skeleton className="h-3.5 w-16" />
                <Skeleton className="h-3.5 w-16" />
              </div>
            ))}
          </div>
        )}

        {usageStatus === "error" && usageError && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3">
            <p className="text-xs text-destructive">
              Failed to load usage: {usageError.message}
            </p>
            <Button variant="outline" size="sm" onClick={onRefetch}>
              Retry
            </Button>
          </div>
        )}

        {usageStatus === "success" && <UsageTable rows={rows} />}
      </CardContent>
    </Card>
  );
}
