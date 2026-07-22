# button

2026-07-22, golden pair via CLI with Bucky compatibility replay; migrated the sole Radix-backed UI wrapper to Base UI.

## Changed

- `src/renderer/src/components/ui/button.tsx:1` now uses the real `@base-ui/react/button` primitive and the Base Mira variants from preset `bdvw9IJc`.
- `src/renderer/src/components/ui/button.tsx:42` retains the exported `ButtonProps` type required by Bucky's compatibility adapter while allowing Base UI to supply the safe native button type.
- `src/renderer/src/components/ui/AppButton.tsx:20` keeps the legacy variant and `type="button"` contract for existing call sites; explicit `icon` props now receive shadcn's `data-icon="inline-start"` marker.
- `src/renderer/src/components/ui/AppButton.test.tsx:9` covers the adapter, Base variants, semantic-link helper, icon marker, and non-submit default.
- `package.json:78` removes the now-unused `radix-ui` package from development dependencies.
- The leftover scan `rg -n "radix-ui|@radix-ui" src/renderer/src` is clean. Zero wrappers remain on Radix.

## Left alone

- `src/renderer/src/components/ui/checkbox.tsx` remains native because Electron E2E uses native `check()` and `uncheck()` behavior.
- `src/renderer/src/components/ui/native-select.tsx` remains native because renderer and Electron E2E use `selectOptions()` and the existing slot geometry.
- `src/renderer/src/components/ui/input.tsx` and `src/renderer/src/components/ui/textarea.tsx` were not overwritten; their API is compatible, while adopting Mira's smaller geometry belongs with the owning form flows.
- Existing `AppButton` child-icon call sites stay transitional; each flow can add `data-icon` while it moves to direct shadcn composition.

## Behavior changes

- Base Mira buttons use the preset's compact heights (the default is `h-7` instead of the former `h-9`) and default cursor behavior.
- Radix `asChild` composition is gone. Bucky had no production consumers; semantic links now use `buttonVariants` on a plain anchor, as required by the Base UI button documentation.

## Verify by hand

- Open Bucky and click primary, secondary, outline, destructive, and icon-only actions in the sidebar, toolbar, dialogs, and inspector.
- Confirm buttons do not submit forms unless explicitly declared `type="submit"`.
- Tab to each button and verify the focus ring, disabled state, active press movement, and dark-mode colors.
- Cycle System, Light, and Dark themes and confirm button contrast remains readable.
