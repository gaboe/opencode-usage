import { Command, RefreshCw, Sun, Moon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/lib/use-theme";

type HeaderBarProps = {
  health: { status: string; version: string; timestamp: string } | null;
  healthError: boolean;
  onRefresh: () => void;
};

export function HeaderBar({ health, healthError, onRefresh }: HeaderBarProps) {
  const { theme, toggle } = useTheme();
  const resolved =
    theme === "system"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : theme;

  return (
    <header className="sticky top-0 z-50 border-b border-border/70 bg-background/75 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-xl bg-primary/12 text-primary ring-1 ring-primary/20">
            <Command className="size-4.5" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tracking-tight">
                Commander
              </span>
              {health && (
                <span className="rounded-md border border-border/70 bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  v{health.version}
                </span>
              )}
            </div>
            <span className="text-[11px] text-muted-foreground">
              OpenCode usage &amp; quota control
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            className={
              healthError
                ? "flex items-center gap-1.5 rounded-full border border-destructive/30 bg-destructive/10 px-2.5 py-1 text-[11px] font-medium text-destructive"
                : health
                  ? "flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary"
                  : "flex items-center gap-1.5 rounded-full border border-border bg-muted/50 px-2.5 py-1 text-[11px] text-muted-foreground"
            }
          >
            <span
              className={
                healthError
                  ? "inline-block size-1.5 rounded-full bg-destructive"
                  : health
                    ? "inline-block size-1.5 rounded-full bg-primary shadow-[0_0_0_3px_color-mix(in_oklab,var(--primary)_20%,transparent)]"
                    : "inline-block size-1.5 rounded-full bg-muted-foreground/50"
              }
            />
            {healthError
              ? "Disconnected"
              : health
                ? health.status
                : "Connecting…"}
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={toggle}
            className="size-9 rounded-lg"
            aria-label="Toggle theme"
          >
            {resolved === "dark" ? (
              <Sun className="size-4" />
            ) : (
              <Moon className="size-4" />
            )}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            className="h-9 rounded-lg px-3"
          >
            <RefreshCw className="size-3.5" />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        </div>
      </div>
    </header>
  );
}
