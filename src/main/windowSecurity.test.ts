/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import {
  installWindowSecurity,
  type NavigationEventLike,
  type WebContentsSecurityLike,
  type WindowOpenDetailsLike,
} from "./windowSecurity.js";

describe("window security", () => {
  it("allows navigation within the dev-server origin", () => {
    const webContents = makeWebContents();
    const shell = { openExternal: vi.fn(async () => undefined) };
    installWindowSecurity({
      webContents,
      shell,
      appUrl: "http://127.0.0.1:5173/index.html",
    });
    const event = { preventDefault: vi.fn() };

    webContents.navigate(event, "http://127.0.0.1:5173/assets/app.js");

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(shell.openExternal).not.toHaveBeenCalled();
  });

  it("blocks production file navigation outside the packaged renderer", () => {
    const webContents = makeWebContents();
    const shell = { openExternal: vi.fn(async () => undefined) };
    installWindowSecurity({
      webContents,
      shell,
      appUrl: "file:///opt/Bucky/resources/app.asar/dist/renderer/index.html",
    });
    const event = { preventDefault: vi.fn() };

    webContents.navigate(event, "file:///home/user/.aws/credentials");

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(shell.openExternal).not.toHaveBeenCalled();
  });

  it("opens safe external navigations in the OS browser while keeping the app page fixed", () => {
    const webContents = makeWebContents();
    const shell = { openExternal: vi.fn(async () => undefined) };
    installWindowSecurity({
      webContents,
      shell,
      appUrl: "file:///opt/Bucky/resources/app.asar/dist/renderer/index.html",
    });
    const event = { preventDefault: vi.fn() };

    webContents.navigate(event, "https://example.invalid/docs");

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(shell.openExternal).toHaveBeenCalledWith("https://example.invalid/docs");
  });

  it("canonicalizes safe external URLs before handing them to the OS browser", () => {
    const webContents = makeWebContents();
    const shell = { openExternal: vi.fn(async () => undefined) };
    installWindowSecurity({
      webContents,
      shell,
      appUrl: "file:///opt/Bucky/resources/app.asar/dist/renderer/index.html",
    });
    const event = { preventDefault: vi.fn() };

    webContents.navigate(event, "\nHTTPS://Example.Invalid/docs ");

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(shell.openExternal).toHaveBeenCalledWith("https://example.invalid/docs");
  });

  it("denies unsafe navigations and popup windows", () => {
    const webContents = makeWebContents();
    const shell = { openExternal: vi.fn(async () => undefined) };
    installWindowSecurity({
      webContents,
      shell,
      appUrl: "file:///opt/Bucky/resources/app.asar/dist/renderer/index.html",
    });
    const event = { preventDefault: vi.fn() };

    webContents.navigate(event, "javascript:alert(document.cookie)");
    const popupDecision = webContents.openWindow("data:text/html,hello");

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(popupDecision).toEqual({ action: "deny" });
    expect(shell.openExternal).not.toHaveBeenCalled();
  });

  it("denies malformed navigation and popup URLs", () => {
    const webContents = makeWebContents();
    const shell = { openExternal: vi.fn(async () => undefined) };
    installWindowSecurity({
      webContents,
      shell,
      appUrl: "file:///opt/Bucky/resources/app.asar/dist/renderer/index.html",
    });
    const event = { preventDefault: vi.fn() };

    webContents.navigate(event, "not a valid url");
    const popupDecision = webContents.openWindow("also not a valid url");

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(popupDecision).toEqual({ action: "deny" });
    expect(shell.openExternal).not.toHaveBeenCalled();
  });

  it("denies popup windows while routing safe external URLs to the OS browser", () => {
    const webContents = makeWebContents();
    const shell = { openExternal: vi.fn(async () => undefined) };
    installWindowSecurity({
      webContents,
      shell,
      appUrl: "file:///opt/Bucky/resources/app.asar/dist/renderer/index.html",
    });

    const decision = webContents.openWindow("https://example.invalid/help");

    expect(decision).toEqual({ action: "deny" });
    expect(shell.openExternal).toHaveBeenCalledWith("https://example.invalid/help");
  });

  it("swallows failed external browser handoffs after blocking app navigation", async () => {
    const webContents = makeWebContents();
    const shell = {
      openExternal: vi.fn(async () => {
        throw new Error("No browser handler");
      }),
    };
    installWindowSecurity({
      webContents,
      shell,
      appUrl: "file:///opt/Bucky/resources/app.asar/dist/renderer/index.html",
    });
    const event = { preventDefault: vi.fn() };

    expect(() => webContents.navigate(event, "https://example.invalid/docs")).not.toThrow();
    await Promise.resolve();

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(shell.openExternal).toHaveBeenCalledWith("https://example.invalid/docs");
  });

  it("denies external URLs with embedded userinfo", () => {
    const webContents = makeWebContents();
    const shell = { openExternal: vi.fn(async () => undefined) };
    installWindowSecurity({
      webContents,
      shell,
      appUrl: "file:///opt/Bucky/resources/app.asar/dist/renderer/index.html",
    });
    const event = { preventDefault: vi.fn() };

    webContents.navigate(event, "https://user:secret@example.invalid/docs");
    const popupDecision = webContents.openWindow("https://user@example.invalid/help");

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(popupDecision).toEqual({ action: "deny" });
    expect(shell.openExternal).not.toHaveBeenCalled();
  });
});

function makeWebContents(): WebContentsSecurityLike & {
  navigate(event: NavigationEventLike, url: string): void;
  openWindow(url: string): { action: "allow" | "deny" };
} {
  let navigationListener: ((event: NavigationEventLike, url: string) => void) | undefined;
  let windowOpenHandler:
    | ((details: WindowOpenDetailsLike) => { action: "allow" | "deny" })
    | undefined;
  return {
    on(_event, listener): void {
      navigationListener = listener;
    },
    setWindowOpenHandler(handler): void {
      windowOpenHandler = handler;
    },
    navigate(event, url): void {
      navigationListener?.(event, url);
    },
    openWindow(url): { action: "allow" | "deny" } {
      return windowOpenHandler?.({ url }) ?? { action: "allow" };
    },
  };
}
