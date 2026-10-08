import { Loader2Icon } from "lucide-react";
/* oxlint-disable jsx-a11y/prefer-tag-over-role -- The registry spinner is an SVG status indicator, not text output. */
import { cn } from "#lib/utils";

function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
	return (
		<Loader2Icon
			data-slot="spinner"
			role="status"
			aria-label="Loading"
			className={cn("size-4 animate-spin", className)}
			{...props}
		/>
	);
}

export { Spinner };
