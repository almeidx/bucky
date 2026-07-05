import { ShieldAlert } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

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
    <div className={warningClassName}>
      <ShieldAlert />
      {children}
    </div>
  );
}
