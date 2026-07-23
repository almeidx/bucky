/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("theme mode flow", () => {
  installAppTestHooks();

  it("cycles toolbar theme modes and persists the local renderer preference", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    const system = await screen.findByRole("button", { name: "Theme: System" });
    expect(document.documentElement.dataset.theme).toBe("system");
    expect(document.documentElement).not.toHaveClass("dark");
    expect(document.documentElement.style.colorScheme).toBe("light dark");
    expect(window.localStorage.getItem("bucky.themeMode")).toBe("system");

    await user.click(system);
    expect(screen.getByRole("button", { name: "Theme: Light" })).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement).not.toHaveClass("dark");
    expect(document.documentElement.style.colorScheme).toBe("light");
    expect(window.localStorage.getItem("bucky.themeMode")).toBe("light");

    await user.click(screen.getByRole("button", { name: "Theme: Light" }));
    expect(screen.getByRole("button", { name: "Theme: Dark" })).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement).toHaveClass("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(window.localStorage.getItem("bucky.themeMode")).toBe("dark");

    await user.click(screen.getByRole("button", { name: "Theme: Dark" }));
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
    let changeListener: (() => void) | undefined;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn((query: string) => ({
        get matches() {
          return query === "(prefers-color-scheme: dark)" && systemDark;
        },
        addEventListener: vi.fn((_type: string, listener: () => void) => {
          if (query === "(prefers-color-scheme: dark)") {
            changeListener = listener;
          }
        }),
        removeEventListener: vi.fn(),
      })),
    });

    await renderWithMockApi();

    expect(await screen.findByRole("button", { name: "Theme: System" })).toBeInTheDocument();
    expect(document.documentElement).toHaveClass("dark");

    act(() => {
      systemDark = false;
      changeListener?.();
    });

    expect(document.documentElement).not.toHaveClass("dark");
  });
});
