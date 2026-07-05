import { type ComponentProps, type ReactElement } from "react";
import { cn } from "../../lib/utils.js";

export function Textarea({ className, ...props }: ComponentProps<"textarea">): ReactElement {
  return (
    <textarea
      className={cn(
        "border-input bg-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 flex min-h-16 w-full rounded-md border px-3 py-2 text-base shadow-xs outline-none transition-[color,box-shadow] field-sizing-content disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        "focus-visible:ring-[3px]",
        className,
      )}
      data-slot="textarea"
      {...props}
    />
  );
}
