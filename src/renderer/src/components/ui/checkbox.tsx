import { type ChangeEvent, type ComponentProps, type ReactElement } from "react";
import { cn } from "../../lib/utils.js";

export interface CheckboxProps extends Omit<ComponentProps<"input">, "onChange" | "type"> {
  onChange?(event: ChangeEvent<HTMLInputElement>): void;
  onCheckedChange?(checked: boolean): void;
}

export function Checkbox({
  className,
  onChange,
  onCheckedChange,
  ...props
}: CheckboxProps): ReactElement {
  return (
    <input
      className={cn(
        "border-input text-primary focus-visible:border-ring focus-visible:ring-ring/50 size-4 shrink-0 rounded-[4px] border shadow-xs outline-none transition-[color,box-shadow] accent-primary disabled:cursor-not-allowed disabled:opacity-50",
        "focus-visible:ring-[3px]",
        className,
      )}
      data-slot="checkbox"
      type="checkbox"
      onChange={(event) => {
        onChange?.(event);
        onCheckedChange?.(event.currentTarget.checked);
      }}
      {...props}
    />
  );
}
