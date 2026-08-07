import { Alert, AlertAction, AlertDescription, AlertTitle } from "#components/ui/alert";
import { Button } from "#components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "#components/ui/tooltip";
import { ShieldAlert, TriangleAlert, X } from "lucide-react";
import { useId, useRef, type ReactElement } from "react";

export type StatusWarningKind = "http" | "runtime" | "tls";

export interface StatusWarning {
  key: string;
  kind: StatusWarningKind;
  message: string;
}

interface StatusWarningStackProps {
  warnings: readonly StatusWarning[];
  onDismiss(key: string): void;
}

export function StatusWarningStack({
  warnings,
  onDismiss,
}: StatusWarningStackProps): ReactElement | undefined {
  const dismissButtons = useRef(new Map<string, HTMLButtonElement>());

  if (warnings.length === 0) {
    return undefined;
  }

  const dismissAndPreserveFocus = (key: string): void => {
    const index = warnings.findIndex((warning) => warning.key === key);
    const nextFocusKey = warnings[index + 1]?.key ?? warnings[index - 1]?.key;
    onDismiss(key);
    if (nextFocusKey) {
      queueMicrotask(() => dismissButtons.current.get(nextFocusKey)?.focus());
    }
  };

  return (
    <section
      aria-label="Workspace warnings"
      className="warning-stack max-h-48 min-w-0 gap-1 overflow-y-auto overscroll-contain px-2 py-1.5 [scrollbar-gutter:stable]"
    >
      {warnings.map((warning) => (
        <StatusWarningItem
          dismissButtonRef={(element) => {
            if (element) {
              dismissButtons.current.set(warning.key, element);
            } else {
              dismissButtons.current.delete(warning.key);
            }
          }}
          key={warning.key}
          warning={warning}
          onDismiss={dismissAndPreserveFocus}
        />
      ))}
    </section>
  );
}

interface StatusWarningItemProps {
  dismissButtonRef(element: HTMLButtonElement | null): void;
  warning: StatusWarning;
  onDismiss(key: string): void;
}

function StatusWarningItem({
  dismissButtonRef,
  warning,
  onDismiss,
}: StatusWarningItemProps): ReactElement {
  const descriptionId = useId();
  const titleId = useId();
  const presentation = warningPresentation[warning.kind];
  const Icon = presentation.icon;

  return (
    <Alert
      aria-describedby={descriptionId}
      aria-labelledby={titleId}
      className="min-w-0"
      data-warning-kind={warning.kind}
      variant="destructive"
    >
      <Icon />
      <AlertTitle className="min-w-0 wrap-anywhere" id={titleId}>
        {presentation.title}
      </AlertTitle>
      <AlertDescription className="min-w-0 wrap-anywhere" id={descriptionId}>
        {warning.message}
      </AlertDescription>
      <AlertAction>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                aria-label={`Dismiss warning: ${warning.message}`}
                onClick={() => onDismiss(warning.key)}
                ref={dismissButtonRef}
                size="icon-xs"
                type="button"
                variant="ghost"
              />
            }
          >
            <X data-icon="inline-start" />
          </TooltipTrigger>
          <TooltipContent>Dismiss warning</TooltipContent>
        </Tooltip>
      </AlertAction>
    </Alert>
  );
}

const warningPresentation: Record<StatusWarningKind, { icon: typeof ShieldAlert; title: string }> =
  {
    http: { icon: ShieldAlert, title: "Unencrypted credential transport" },
    runtime: { icon: TriangleAlert, title: "Runtime warning" },
    tls: { icon: ShieldAlert, title: "TLS verification disabled" },
  };
