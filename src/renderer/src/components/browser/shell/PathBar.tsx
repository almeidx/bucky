import { FormEvent, ReactElement, RefObject, useState } from "react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "../../ui/input-group.js";
import { Field, FieldGroup, FieldLabel } from "../../ui/field.js";

export function PathBar({
  inputRef,
  value,
  onSubmit,
}: {
  inputRef?: RefObject<HTMLInputElement | null>;
  value: string;
  onSubmit(value: string): Promise<void>;
}): ReactElement {
  const [draft, setDraft] = useState(value);
  const [navigatedValue, setNavigatedValue] = useState(value);

  // Adjust during render rather than in an effect: an effect renders the stale
  // draft once before correcting it, which flashes the previous prefix.
  if (value !== navigatedValue) {
    setNavigatedValue(value);
    setDraft(value);
  }

  function submitPath(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void onSubmit(draft);
  }

  return (
    <form aria-label="Path navigation" className="min-w-0 flex-1" onSubmit={submitPath}>
      <FieldGroup>
        <Field>
          <FieldLabel className="sr-only" htmlFor="workspace-path">
            Path or S3 URI
          </FieldLabel>
          <InputGroup>
            <InputGroupInput
              aria-label="Path or S3 URI"
              id="workspace-path"
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.currentTarget.value)}
            />
            <InputGroupAddon>
              <InputGroupText>/</InputGroupText>
            </InputGroupAddon>
          </InputGroup>
        </Field>
      </FieldGroup>
    </form>
  );
}
