import { File, ListFilter, X } from "lucide-react";
import type { Dispatch, ReactElement, RefObject, SetStateAction } from "react";
import { Button } from "#components/ui/button";
import { Input } from "../ui/input.js";
import type { PreviewOverlayHeaderModel } from "./previewOverlayHeaderModel.js";

interface PreviewOverlayHeaderProps {
  findInputRef: RefObject<HTMLInputElement | null>;
  findQuery: string;
  model: PreviewOverlayHeaderModel;
  setFindQuery: Dispatch<SetStateAction<string>>;
  onClose(): void;
}

export function PreviewOverlayHeader({
  findInputRef,
  findQuery,
  model,
  setFindQuery,
  onClose,
}: PreviewOverlayHeaderProps): ReactElement {
  return (
    <header className="preview-popover-header">
      <span aria-hidden="true" className="preview-popover-icon">
        <File />
      </span>
      <div className="preview-popover-title">
        <h2>{model.title}</h2>
        <p>{model.subtitle}</p>
      </div>
      <label className="preview-find" htmlFor="preview-find-input">
        <ListFilter />
        <Input
          aria-label={model.findInputLabel}
          className="h-full border-0 bg-transparent px-0 py-0 shadow-none focus-visible:border-transparent focus-visible:ring-0"
          id="preview-find-input"
          ref={findInputRef}
          value={findQuery}
          onChange={(event) => setFindQuery(event.currentTarget.value)}
          placeholder={model.findInputPlaceholder}
        />
        <span aria-live="polite" className="preview-find-count">
          {model.findCountLabel}
        </span>
      </label>
      <Button
        aria-label="Dismiss preview"
        className="modal-close"
        onClick={onClose}
        type="button"
        variant="outline"
      >
        <X data-icon="inline-start" />
      </Button>
    </header>
  );
}
