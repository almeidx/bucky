import { FormEvent, ReactElement, RefObject, useEffect, useState } from "react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "../../ui/input-group.js";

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

  useEffect(() => {
    setDraft(value);
  }, [value]);

  function submitPath(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void onSubmit(draft);
  }

  return (
    <form className="pathbar min-w-0 flex-1" onSubmit={submitPath}>
      <InputGroup className="h-[38px]">
        <InputGroupInput
          aria-label="Path or S3 URI"
          ref={inputRef}
          value={draft}
          onChange={(event) => setDraft(event.currentTarget.value)}
        />
        <InputGroupAddon>
          <InputGroupText>/</InputGroupText>
        </InputGroupAddon>
      </InputGroup>
    </form>
  );
}
