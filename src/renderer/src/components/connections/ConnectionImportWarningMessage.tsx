import { ShieldAlert } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Alert, AlertDescription } from "../ui/alert.js";

interface ConnectionImportWarningMessageProps {
  children: ReactNode;
  className?: string;
}

export function ConnectionImportWarningMessage({
  children,
  className,
}: ConnectionImportWarningMessageProps): ReactElement {
  const warningClassName = ["inline-warning", className].filter(Boolean).join(" ");

  return (
    <Alert className={warningClassName}>
      <ShieldAlert aria-hidden="true" />
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}
