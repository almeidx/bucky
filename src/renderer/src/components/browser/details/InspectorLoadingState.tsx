import type { ReactElement } from "react";
import { Skeleton } from "#components/ui/skeleton";

interface InspectorLoadingStateProps {
  objectKey: string;
}

export function InspectorLoadingState({ objectKey }: InspectorLoadingStateProps): ReactElement {
  return (
    <output
      aria-label={`Loading details for ${objectKey}`}
      aria-live="polite"
      className="flex flex-col gap-3 p-4"
    >
      <div className="flex items-center gap-3">
        <Skeleton className="size-9 shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Skeleton className="h-3 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      </div>
      <Skeleton className="h-7 w-full" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-16 w-full" />
    </output>
  );
}
