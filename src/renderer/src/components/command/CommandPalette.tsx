import { useCommandState } from "cmdk";
import { useEffect, useRef } from "react";
import type { ReactElement, RefObject } from "react";
import type { PaletteAction } from "../../commands/paletteActions.js";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "../ui/command.js";

function CommandActiveDescendantSync({
  inputRef,
  resultSetKey,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  resultSetKey: string;
}): null {
  const selectedItemId = useCommandState((state) => state.selectedItemId);
  const selectedValue = useCommandState((state) => state.value);

  useEffect(() => {
    // cmdk 1.1.1 can select its initial item without initializing
    // selectedItemId, leaving the combobox's active descendant unset.
    const timeoutId = window.setTimeout(() => {
      const input = inputRef.current;
      const listId = input?.getAttribute("aria-controls");
      if (!input || !listId) {
        return;
      }

      const selectedItem = document
        .getElementById(listId)
        ?.querySelector<HTMLElement>("[cmdk-item][aria-selected='true']");
      if (selectedItem) {
        input.setAttribute("aria-activedescendant", selectedItem.id);
      } else {
        input.removeAttribute("aria-activedescendant");
      }
    });

    return () => window.clearTimeout(timeoutId);
  }, [inputRef, resultSetKey, selectedItemId, selectedValue]);

  return null;
}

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
  const resultSetKey = JSON.stringify([query, actions.map((action) => action.value)]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => inputRef.current?.focus());
    return () => window.clearTimeout(timeoutId);
  }, []);

  return (
    <CommandDialog
      description="Search for a command to run."
      open
      title="Command palette"
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <Command label="Command palette" loop shouldFilter={false} vimBindings={false}>
        <CommandInput ref={inputRef} value={query} onValueChange={setQuery} />
        <CommandList label="Command results">
          <CommandEmpty>
            <output>No matching commands</output>
          </CommandEmpty>
          <CommandGroup key={resultSetKey}>
            {actions.map((action) => (
              <CommandItem
                key={action.value}
                value={action.value}
                onSelect={() => void onAction(action.value)}
              >
                {action.label}
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
        <CommandActiveDescendantSync inputRef={inputRef} resultSetKey={resultSetKey} />
      </Command>
    </CommandDialog>
  );
}
