import { useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";
import type { PaletteAction } from "../../commands/paletteActions.js";
import { CommandPaletteInput } from "./CommandPaletteInput.js";
import { CommandPaletteResults } from "./CommandPaletteResults.js";
import { buildCommandPaletteModel } from "./commandPaletteModel.js";

export function CommandPalette({
  actions,
  query,
  setQuery,
  onClose,
  onAction,
}: {
  actions: PaletteAction[];
  query: string;
  setQuery(value: string): void;
  onClose(): void;
  onAction(value: string): Promise<void>;
}): ReactElement {
  const inputRef = useRef<HTMLInputElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, actions.length]);

  const model = buildCommandPaletteModel(actions, activeIndex);

  return (
    <div className="modal-backdrop" onMouseDown={onClose} role="presentation">
      <div className="palette" onMouseDown={(event) => event.stopPropagation()} role="presentation">
        <CommandPaletteInput
          actionCount={actions.length}
          activeActionValue={model.activeAction?.value}
          activeIndex={activeIndex}
          activeResultId={model.activeActionId}
          inputRef={inputRef}
          resultsId={model.resultsId}
          value={query}
          onAction={onAction}
          onActiveIndexChange={setActiveIndex}
          onChange={setQuery}
          onClose={onClose}
        />
        <CommandPaletteResults
          items={model.items}
          resultsId={model.resultsId}
          onAction={onAction}
        />
      </div>
    </div>
  );
}
