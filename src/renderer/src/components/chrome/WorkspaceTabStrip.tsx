import { Plus, X } from "lucide-react";
import type { ReactElement } from "react";
import { AppButton } from "../ui/AppButton.js";
import type { WorkspaceTabStripProps } from "./workspaceTopBarTypes.js";

export function WorkspaceTabStrip({
  activeTab,
  tabs,
  onActivateTab,
  onCloseTab,
  onCloseTabAuxClick,
  onNewTab,
}: WorkspaceTabStripProps): ReactElement {
  return (
    <div className="tabs">
      {tabs.map((item) => (
        <div
          className={item.id === activeTab?.id ? "tab active" : "tab"}
          key={item.id}
          onAuxClick={(event) => onCloseTabAuxClick(item, event)}
        >
          <AppButton
            aria-current={item.id === activeTab?.id ? "page" : undefined}
            aria-label={`Activate tab ${item.bucket ?? "New tab"}`}
            className="tab-activate"
            onClick={() => onActivateTab(item)}
            title={
              item.prefix
                ? `${item.bucket ?? "New tab"} · ${item.prefix}`
                : (item.bucket ?? "New tab")
            }
          >
            <span className="tab-title">{item.bucket ?? "New tab"}</span>
          </AppButton>
          <AppButton
            aria-label={`Close tab ${item.bucket ?? "New tab"}`}
            className="tab-close icon-button subtle"
            onClick={() => onCloseTab(item)}
            title="Close tab"
            type="button"
          >
            <X className="size-3.5" />
          </AppButton>
        </div>
      ))}
      <AppButton aria-label="New tab" className="icon-button" onClick={onNewTab} title="New tab">
        <Plus />
      </AppButton>
    </div>
  );
}
