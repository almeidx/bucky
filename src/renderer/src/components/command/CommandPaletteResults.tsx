import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import type { CommandPaletteItem } from "./commandPaletteModel.js";

interface CommandPaletteResultsProps {
  items: CommandPaletteItem[];
  resultsId: string;
  onAction(value: string): Promise<void>;
}

export function CommandPaletteResults({
  items,
  resultsId,
  onAction,
}: CommandPaletteResultsProps): ReactElement {
  return (
    <div aria-live="polite" className="palette-results" id={resultsId}>
      {items.length === 0 ? (
        <output className="palette-empty">No matching commands</output>
      ) : (
        items.map((item) => (
          <Button
            aria-label={item.action.label}
            data-active={item.active ? "true" : undefined}
            id={item.id}
            key={item.action.value}
            onClick={() => void onAction(item.action.value)}
            type="button"
            variant="outline"
          >
            {item.action.label}
          </Button>
        ))
      )}
    </div>
  );
}
