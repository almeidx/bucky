/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { installWindowSecurity } from "./windowSecurity.js";
import { makeWebContents } from "./windowSecurityTestHarness.js";

describe("window security external handoffs", () => {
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
});
