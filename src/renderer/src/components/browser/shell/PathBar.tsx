import { FormEvent, ReactElement, RefObject, useEffect, useState } from "react";
import { Input } from "../../ui/input.js";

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
    <form className="pathbar" onSubmit={submitPath}>
      <span>/</span>
      <Input
        aria-label="Path or S3 URI"
        className="h-full border-0 bg-transparent px-0 py-0 shadow-none focus-visible:border-transparent focus-visible:ring-0"
        ref={inputRef}
        value={draft}
        onChange={(event) => setDraft(event.currentTarget.value)}
      />
    </form>
  );
}
