import { ChevronDown } from "lucide-react";
import { type ComponentProps, type ReactElement } from "react";
import { cn } from "../../lib/utils.js";

export function NativeSelect({
  children,
  className,
  ...props
}: ComponentProps<"select">): ReactElement {
  return (
    <div className="relative block w-full" data-slot="native-select">
      <select
        className={cn(
          "border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 flex h-9 w-full min-w-0 appearance-none rounded-md border px-3 py-1 pr-9 text-base shadow-xs outline-none transition-[color,box-shadow] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
          "focus-visible:ring-[3px]",
          className,
        )}
        data-slot="native-select-control"
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2"
      />
    </div>
  );
}
