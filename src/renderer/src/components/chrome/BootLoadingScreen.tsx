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
    <main className="relative block h-screen w-screen overflow-hidden bg-background text-foreground">
      <div
        data-slot="boot-placeholder"
        className="grid size-full grid-cols-[16rem_minmax(0,1fr)]"
        aria-hidden="true"
      >
        <aside
          data-slot="boot-placeholder-sidebar"
          className="flex min-w-0 flex-col gap-4 border-r border-sidebar-border bg-sidebar px-2 py-3 text-sidebar-foreground"
        >
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex min-h-7 min-w-0 items-center justify-between gap-2.5 px-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="size-7" />
            </div>
            <Skeleton className="h-12 w-full" />
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex min-h-7 min-w-0 items-center justify-between gap-2.5 px-2">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="size-7" />
            </div>
            {SIDEBAR_PLACEHOLDERS.map((placeholder, index) => (
              <div className="flex min-h-10 min-w-0 items-center gap-2.5 px-2" key={placeholder}>
                <Skeleton className="size-4" />
                <Skeleton className={cn("h-4", index === 0 ? "w-28" : "w-32")} />
                <Skeleton className="ml-auto h-4 w-12" />
              </div>
            ))}
          </div>
          <div className="mt-auto flex min-w-0 flex-wrap items-center gap-2.5">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-5 w-28" />
          </div>
        </aside>

        <section className="flex h-full min-w-0 flex-col bg-background">
          <header className="flex min-w-0 flex-col gap-2.5 border-b px-3.5 py-2">
            <div className="flex min-h-9 min-w-0 items-center gap-2.5">
              <Skeleton className="h-8 w-36" />
              <Skeleton className="size-8" />
            </div>
            <div className="flex min-h-11 min-w-0 items-center gap-2.5">
              <Skeleton className="h-8 w-28" />
              <Skeleton className="h-8 min-w-0 flex-1" />
              <Skeleton className="h-8 w-72" />
              <Skeleton className="h-8 w-32" />
            </div>
          </header>

          <div data-slot="boot-placeholder-workspace" className="relative min-h-0 min-w-0 flex-1">
            <div className="grid size-full grid-cols-[minmax(0,3fr)_minmax(18rem,1fr)]">
              <div className="flex min-w-0 flex-col border-r">
                <div className="flex min-h-10 min-w-0 items-center justify-between gap-2.5 border-b px-4">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-4 w-12" />
                  <Skeleton className="h-4 w-16" />
                </div>
                {TABLE_PLACEHOLDERS.map((placeholder, index) => (
                  <div
                    className="flex min-h-10 min-w-0 items-center gap-2.5 border-b px-4"
                    key={placeholder}
                  >
                    <Skeleton className="size-5" />
                    <Skeleton className={cn("h-4", index < 3 ? "w-28" : "w-32")} />
                    <Skeleton className="ml-auto h-4 w-20" />
                  </div>
                ))}
              </div>
              <aside className="flex min-w-0 flex-col items-center gap-3 pt-8">
                <Skeleton className="size-8" />
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-40" />
              </aside>
            </div>
          </div>

          <footer className="flex min-h-17 min-w-0 flex-none flex-col gap-1.5 border-t p-3.5">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-32" />
          </footer>
        </section>
      </div>

      <div className="pointer-events-none absolute inset-y-0 end-0 start-64 grid place-items-center p-8">
        <Card data-boot-loading-status="" className="w-full max-w-84" size="sm">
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
