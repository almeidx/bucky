import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "#components/ui/card";
import { Skeleton } from "#components/ui/skeleton";
import { Spinner } from "#components/ui/spinner";
import { cn } from "#lib/utils";
import type { ReactElement } from "react";

const SIDEBAR_PLACEHOLDERS = [
  "connection",
  "bucket-primary",
  "bucket-secondary",
  "bucket-tertiary",
];
const TABLE_PLACEHOLDERS = ["row-1", "row-2", "row-3", "row-4", "row-5"];

export function BootLoadingScreen(): ReactElement {
  return (
    <main className="boot boot-loading">
      <div className="boot-placeholder" aria-hidden="true">
        <aside className="boot-placeholder-sidebar">
          <div className="boot-placeholder-sidebar-section">
            <div className="boot-placeholder-heading">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="size-7" />
            </div>
            <Skeleton className="h-12 w-full" />
          </div>
          <div className="boot-placeholder-sidebar-section">
            <div className="boot-placeholder-heading">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="size-7" />
            </div>
            {SIDEBAR_PLACEHOLDERS.map((placeholder, index) => (
              <div className="boot-placeholder-sidebar-row" key={placeholder}>
                <Skeleton className="size-4" />
                <Skeleton className={cn("h-4", index === 0 ? "w-28" : "w-32")} />
                <Skeleton className="ml-auto h-4 w-12" />
              </div>
            ))}
          </div>
          <div className="boot-placeholder-capabilities">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-5 w-28" />
          </div>
        </aside>

        <section className="boot-placeholder-main">
          <header className="boot-placeholder-toolbar">
            <div className="boot-placeholder-tabs">
              <Skeleton className="h-8 w-36" />
              <Skeleton className="size-8" />
            </div>
            <div className="boot-placeholder-controls">
              <Skeleton className="h-8 w-28" />
              <Skeleton className="h-8 min-w-0 flex-1" />
              <Skeleton className="h-8 w-72" />
              <Skeleton className="h-8 w-32" />
            </div>
          </header>

          <div className="boot-placeholder-workspace">
            <div className="boot-placeholder-browser">
              <div className="boot-placeholder-table">
                <div className="boot-placeholder-table-heading">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-4 w-12" />
                  <Skeleton className="h-4 w-16" />
                </div>
                {TABLE_PLACEHOLDERS.map((placeholder, index) => (
                  <div className="boot-placeholder-table-row" key={placeholder}>
                    <Skeleton className="size-5" />
                    <Skeleton className={cn("h-4", index < 3 ? "w-28" : "w-32")} />
                    <Skeleton className="ml-auto h-4 w-20" />
                  </div>
                ))}
              </div>
              <aside className="boot-placeholder-inspector">
                <Skeleton className="size-8" />
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-40" />
              </aside>
            </div>
          </div>

          <footer className="boot-placeholder-transfer">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-32" />
          </footer>
        </section>
      </div>

      <div className="boot-loading-status-frame">
        <Card className="boot-loading-status" size="sm">
          <CardHeader>
            <CardTitle id="boot-loading-title">Restoring your workspace</CardTitle>
            <CardDescription id="boot-loading-description">
              Loading connections, tabs, and layout.
            </CardDescription>
            <CardAction>
              <Spinner
                aria-busy="true"
                aria-describedby="boot-loading-description"
                aria-labelledby="boot-loading-title"
                aria-live="polite"
                className="size-5"
              />
            </CardAction>
          </CardHeader>
        </Card>
      </div>
    </main>
  );
}
