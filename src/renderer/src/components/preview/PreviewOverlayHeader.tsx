import { File, ListFilter, X } from "lucide-react";
import type { Dispatch, ReactElement, RefObject, SetStateAction } from "react";
import { Button } from "#components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "#components/ui/input-group";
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
      <InputGroup className="preview-find">
        <InputGroupInput
          aria-label={model.findInputLabel}
          id="preview-find-input"
          ref={findInputRef}
          value={findQuery}
          onChange={(event) => setFindQuery(event.currentTarget.value)}
          placeholder={model.findInputPlaceholder}
        />
        <InputGroupAddon align="inline-start">
          <ListFilter aria-hidden="true" />
        </InputGroupAddon>
        <InputGroupAddon align="inline-end">
          <InputGroupText aria-live="polite" className="preview-find-count">
            {model.findCountLabel}
          </InputGroupText>
        </InputGroupAddon>
      </InputGroup>
      <Button
        aria-label="Dismiss preview"
        className="absolute top-3 right-3"
        onClick={onClose}
        size="icon-lg"
        type="button"
        variant="outline"
      >
        <X data-icon="inline-start" />
      </Button>
    </header>
  );
}
