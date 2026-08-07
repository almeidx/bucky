import { useCommandState } from "cmdk";
import { SearchXIcon } from "lucide-react";
import { Fragment, useEffect, useId, useRef } from "react";
import type { ReactElement, RefObject } from "react";
import type { PaletteAction } from "../../commands/paletteActions.js";
import {
  paletteActionDescription,
  paletteActionGroup,
  paletteActionShortcut,
  paletteActionThemeMode,
  PALETTE_ACTION_GROUPS,
} from "../../commands/paletteActionPresentation.js";
import { useThemeMode, type ThemeMode } from "../../state/themeModeStore.js";
import { ThemeModeIcon } from "../theme/ThemeModeIcon.js";
import { Badge } from "../ui/badge.js";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "../ui/command.js";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "../ui/empty.js";
import { ItemContent, ItemDescription, ItemTitle } from "../ui/item.js";
import { Separator } from "../ui/separator.js";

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

function CommandPaletteResult({
  action,
  themeMode,
  onAction,
}: {
  action: PaletteAction;
  themeMode: ThemeMode;
  onAction(value: string): Promise<void>;
}): ReactElement {
  const descriptionId = useId();
  const description = paletteActionDescription(action);
  const shortcut = paletteActionShortcut(action.value, navigator.platform);
  const actionThemeMode = paletteActionThemeMode(action.value);
  const currentTheme = actionThemeMode === themeMode;

  return (
    <CommandItem
      aria-describedby={descriptionId}
      aria-current={currentTheme ? "true" : undefined}
      aria-label={action.label}
      data-checked={currentTheme || undefined}
      value={action.value}
      onSelect={() => void onAction(action.value)}
    >
      {actionThemeMode && <ThemeModeIcon aria-hidden="true" mode={actionThemeMode} />}
      <ItemContent className="min-w-0 gap-0.5">
        <ItemTitle>{action.label}</ItemTitle>
        <ItemDescription id={descriptionId} className="line-clamp-1">
          {description}
        </ItemDescription>
      </ItemContent>
      {shortcut && <CommandShortcut aria-hidden="true">{shortcut}</CommandShortcut>}
    </CommandItem>
  );
}

function CommandPaletteFooter({ resultCount }: { resultCount: number }): ReactElement {
  return (
    <>
      <Separator />
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-2 px-3 py-2 text-muted-foreground">
        <output aria-live="polite">
          {resultCount} {resultCount === 1 ? "result" : "results"}
        </output>
        <div aria-hidden="true" className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <Badge variant="outline">↑↓</Badge>
            Navigate
          </span>
          <span className="flex items-center gap-1.5">
            <Badge variant="outline">↵</Badge>
            Run
          </span>
          <span className="flex items-center gap-1.5">
            <Badge variant="outline">Esc</Badge>
            Close
          </span>
        </div>
        <p id="command-palette-keyboard-help" className="sr-only">
          Use Up and Down Arrow to navigate results, Enter to run the active command, and Escape to
          close the command palette.
        </p>
      </div>
    </>
  );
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
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const themeMode = useThemeMode();
  const resultSetKey = JSON.stringify([query, actions.map((action) => action.value)]);
  const groupedActions = PALETTE_ACTION_GROUPS.map((group) => ({
    actions: actions.filter((action) => paletteActionGroup(action.value) === group),
    group,
  })).filter((entry) => entry.actions.length > 0);

  useEffect(() => {
    const activeElement = document.activeElement;
    if (activeElement instanceof HTMLElement && activeElement !== document.body) {
      restoreFocusRef.current = activeElement;
    }
    const timeoutId = window.setTimeout(() => inputRef.current?.focus());
    return () => window.clearTimeout(timeoutId);
  }, []);

  const closeAndRestoreFocus = (): void => {
    onClose();
    window.setTimeout(() => {
      const target = restoreFocusRef.current;
      if (target?.isConnected) {
        target.focus();
      }
    });
  };

  return (
    <CommandDialog
      className="sm:max-w-xl"
      description="Search for a command to run."
      open
      title="Command palette"
      onOpenChange={(open) => {
        if (!open) {
          closeAndRestoreFocus();
        }
      }}
    >
      <Command label="Command palette" loop shouldFilter={false} vimBindings={false}>
        <CommandInput
          ref={inputRef}
          aria-describedby="command-palette-keyboard-help"
          placeholder="Type a command or search…"
          value={query}
          onValueChange={setQuery}
        />
        <CommandList
          className="scroll-fade max-h-[min(24rem,calc(66vh-6rem))] overscroll-contain scroll-py-2"
          label="Command results"
        >
          <CommandEmpty aria-live="polite" className="p-0">
            <Empty className="min-h-44 border-0 py-8">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <SearchXIcon />
                </EmptyMedia>
                <EmptyTitle>No matching commands</EmptyTitle>
                <EmptyDescription>
                  No results for “{query}”. Try a command name or action.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          </CommandEmpty>
          {groupedActions.map((entry, index) => (
            <Fragment key={`${resultSetKey}:${entry.group}`}>
              {index > 0 && <CommandSeparator />}
              <CommandGroup heading={entry.group}>
                {entry.actions.map((action) => (
                  <CommandPaletteResult
                    key={action.value}
                    action={action}
                    themeMode={themeMode}
                    onAction={onAction}
                  />
                ))}
              </CommandGroup>
            </Fragment>
          ))}
        </CommandList>
        <CommandActiveDescendantSync inputRef={inputRef} resultSetKey={resultSetKey} />
        <CommandPaletteFooter resultCount={actions.length} />
      </Command>
    </CommandDialog>
  );
}
