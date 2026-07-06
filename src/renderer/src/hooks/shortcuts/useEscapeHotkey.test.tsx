/* @vitest-environment jsdom */
import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useEscapeHotkey } from "./useEscapeHotkey.js";

const useHotkeyMock = vi.hoisted(() =>
  vi.fn<(hotkey: unknown, callback: unknown, options: unknown) => void>(),
);

vi.mock("@tanstack/react-hotkeys", () => ({
  useHotkey: useHotkeyMock,
}));

describe("useEscapeHotkey", () => {
  beforeEach(() => {
    useHotkeyMock.mockClear();
  });

  it("registers Escape on the window with modal dismissal defaults", () => {
    const onEscape = vi.fn<() => void>();

    render(<EscapeHotkeyHarness onEscape={onEscape} />);

    expect(useHotkeyMock).toHaveBeenCalledWith(
      "Escape",
      expect.any(Function),
      expect.objectContaining({
        conflictBehavior: "allow",
        enabled: true,
        preventDefault: true,
        stopPropagation: false,
        target: document,
      }),
    );

    const callback = useHotkeyMock.mock.calls[0]![1] as () => void;
    callback();
    expect(onEscape).toHaveBeenCalledOnce();
  });

  it("passes disabled and non-preventing options through for passive dismissal", () => {
    render(<EscapeHotkeyHarness enabled={false} preventDefault={false} />);

    expect(useHotkeyMock).toHaveBeenCalledWith(
      "Escape",
      expect.any(Function),
      expect.objectContaining({
        conflictBehavior: "allow",
        enabled: false,
        preventDefault: false,
        stopPropagation: false,
        target: document,
      }),
    );
  });
});

interface EscapeHotkeyHarnessProps {
  enabled?: boolean;
  onEscape?: () => void;
  preventDefault?: boolean;
}

function EscapeHotkeyHarness({
  enabled,
  onEscape = () => {},
  preventDefault,
}: EscapeHotkeyHarnessProps) {
  useEscapeHotkey({ enabled, onEscape, preventDefault });
  return null;
}
