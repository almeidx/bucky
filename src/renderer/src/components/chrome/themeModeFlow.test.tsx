/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("theme mode flow", () => {
  installAppTestHooks();

  it("selects toolbar theme modes and persists the local renderer preference", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    expect(await screen.findByRole("button", { name: "Theme: System" })).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe("system");
    expect(document.documentElement).not.toHaveClass("dark");
    expect(document.documentElement.style.colorScheme).toBe("light dark");
    expect(window.localStorage.getItem("bucky.themeMode")).toBe("system");

    const systemTrigger = screen.getByRole("button", { name: "Theme: System" });
    systemTrigger.focus();
    await user.keyboard("{ArrowDown}");
    const systemItem = await screen.findByRole("menuitemradio", { name: "System" });
    expect(systemItem).toHaveAttribute("aria-checked", "true");
    expect(systemItem).toHaveAccessibleDescription("Match your operating system");
    expect(screen.getByText("Match your operating system")).toHaveClass("sr-only");
    expect(screen.getByText("Always use light appearance")).toHaveClass("sr-only");
    expect(screen.getByText("Always use dark appearance")).toHaveClass("sr-only");
    await user.keyboard("{ArrowDown}{Enter}");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Theme: Light" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Theme: Light" })).toHaveFocus();
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement).not.toHaveClass("dark");
    expect(document.documentElement.style.colorScheme).toBe("light");
    expect(window.localStorage.getItem("bucky.themeMode")).toBe("light");

    await selectThemeMode(user, "Theme: Light", "Dark");
    expect(screen.getByRole("button", { name: "Theme: Dark" })).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement).toHaveClass("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(window.localStorage.getItem("bucky.themeMode")).toBe("dark");

    await selectThemeMode(user, "Theme: Dark", "System");
    expect(screen.getByRole("button", { name: "Theme: System" })).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe("system");
    expect(document.documentElement).not.toHaveClass("dark");
    expect(document.documentElement.style.colorScheme).toBe("light dark");
    expect(window.localStorage.getItem("bucky.themeMode")).toBe("system");
  });

  it("restores a valid stored renderer theme preference", async () => {
    window.localStorage.setItem("bucky.themeMode", "dark");

    await renderWithMockApi();

    expect(await screen.findByRole("button", { name: "Theme: Dark" })).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement).toHaveClass("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(window.localStorage.getItem("bucky.themeMode")).toBe("dark");
  });

  it("replaces an invalid stored theme with the system fallback", async () => {
    window.localStorage.setItem("bucky.themeMode", "contrast");

    await renderWithMockApi();

    expect(await screen.findByRole("button", { name: "Theme: System" })).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe("system");
    expect(document.documentElement.style.colorScheme).toBe("light dark");
    expect(window.localStorage.getItem("bucky.themeMode")).toBe("system");
  });

  it("falls back to the system theme when local storage is unavailable", async () => {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: {
        getItem: vi.fn(() => {
          throw new Error("local storage unavailable");
        }),
        setItem: vi.fn(() => {
          throw new Error("local storage unavailable");
        }),
      },
    });

    await renderWithMockApi();

    expect(document.documentElement.dataset.theme).toBe("system");
    expect(document.documentElement.style.colorScheme).toBe("light dark");
  });

  it("keeps shadcn dark mode synchronized with the system color scheme", async () => {
    let systemDark = true;
    const changeListeners = new Set<(event: Pick<MediaQueryListEvent, "matches">) => void>();
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn((query: string) => ({
        get matches() {
          return (
            query === "(min-width: 1280px)" ||
            (query === "(prefers-color-scheme: dark)" && systemDark)
          );
        },
        addEventListener: vi.fn(
          (_type: string, listener: (event: Pick<MediaQueryListEvent, "matches">) => void) => {
            if (query === "(prefers-color-scheme: dark)") {
              changeListeners.add(listener);
            }
          },
        ),
        removeEventListener: vi.fn(
          (_type: string, listener: (event: Pick<MediaQueryListEvent, "matches">) => void) => {
            if (query === "(prefers-color-scheme: dark)") {
              changeListeners.delete(listener);
            }
          },
        ),
      })),
    });

    await renderWithMockApi();

    expect(await screen.findByRole("button", { name: "Theme: System" })).toBeInTheDocument();
    expect(document.documentElement).toHaveClass("dark");

    act(() => {
      systemDark = false;
      changeListeners.forEach((listener) => listener({ matches: systemDark }));
    });

    expect(document.documentElement).not.toHaveClass("dark");
  });
});

async function selectThemeMode(
  user: ReturnType<typeof userEvent.setup>,
  triggerName: string,
  optionName: string,
): Promise<void> {
  screen.getByRole("button", { name: triggerName }).focus();
  await user.keyboard("{ArrowDown}");
  await user.click(await screen.findByRole("menuitemradio", { name: optionName }));
  await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
  await waitFor(() =>
    expect(screen.getByRole("button", { name: `Theme: ${optionName}` })).toHaveFocus(),
  );
}
