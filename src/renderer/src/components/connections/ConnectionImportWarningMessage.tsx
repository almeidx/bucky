import { ShieldAlert } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Alert, AlertDescription } from "../ui/alert.js";

interface ConnectionImportWarningMessageProps {
  children: ReactNode;
}

export function ConnectionImportWarningMessage({
  children,
}: ConnectionImportWarningMessageProps): ReactElement {
  return (
    <Alert>
      <ShieldAlert data-icon="inline-start" />
      <AlertDescription className="grid gap-2">{children}</AlertDescription>
    </Alert>
  );
}
