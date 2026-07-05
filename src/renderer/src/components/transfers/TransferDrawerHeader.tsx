import { ChevronDown } from "lucide-react";
import type { ReactElement } from "react";
import { AppButton } from "../ui/AppButton.js";

interface TransferDrawerHeaderProps {
  summary: string;
  onToggle(): void;
}

export function TransferDrawerHeader({
  summary,
  onToggle,
}: TransferDrawerHeaderProps): ReactElement {
  return (
    <div className="drawer-header">
      <span>Transfers</span>
      <small>{summary}</small>
      <AppButton
        aria-expanded="true"
        aria-label="Hide transfers"
        className="icon-button subtle"
        onClick={onToggle}
        title="Hide transfers"
        type="button"
      >
        <ChevronDown className="flip" />
      </AppButton>
    </div>
  );
}
