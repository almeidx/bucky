import { ListFilter } from "lucide-react";
import type { Dispatch, ReactElement, RefObject, SetStateAction } from "react";
import { DialogDescription, DialogHeader, DialogTitle } from "#components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "#components/ui/field";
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
}

export function PreviewOverlayHeader({
  findInputRef,
  findQuery,
  model,
  setFindQuery,
}: PreviewOverlayHeaderProps): ReactElement {
  return (
    <DialogHeader>
      <DialogTitle>{model.title}</DialogTitle>
      <DialogDescription>{model.subtitle}</DialogDescription>
      <FieldGroup className="mt-2 max-w-sm">
        <Field>
          <FieldLabel className="sr-only" htmlFor="preview-find-input">
            {model.findInputLabel}
          </FieldLabel>
          <InputGroup>
            <InputGroupInput
              aria-label={model.findInputLabel}
              id="preview-find-input"
              ref={findInputRef}
              value={findQuery}
              onChange={(event) => setFindQuery(event.currentTarget.value)}
              placeholder={model.findInputPlaceholder}
            />
            <InputGroupAddon align="inline-start">
              <ListFilter data-icon="inline-start" />
            </InputGroupAddon>
            <InputGroupAddon align="inline-end">
              <InputGroupText aria-live="polite">{model.findCountLabel}</InputGroupText>
            </InputGroupAddon>
          </InputGroup>
        </Field>
      </FieldGroup>
    </DialogHeader>
  );
}
