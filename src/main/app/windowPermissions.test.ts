import { describe, expect, it, vi } from "vitest";
import { installPermissionDenial, type PermissionSessionLike } from "./windowPermissions.js";

type PermissionRequestHandler = Exclude<
  Parameters<PermissionSessionLike["setPermissionRequestHandler"]>[0],
  null
>;
type PermissionCheckHandler = Exclude<
  Parameters<PermissionSessionLike["setPermissionCheckHandler"]>[0],
  null
>;

describe("window permissions", () => {
  it("registers both permission denial handlers", () => {
    const session = makeSession();

    installPermissionDenial(session.session);

    expect(session.setPermissionRequestHandler).toHaveBeenCalledOnce();
    expect(session.setPermissionCheckHandler).toHaveBeenCalledOnce();
  });

  it("denies arbitrary permission requests", () => {
    const session = makeSession();
    const callback = vi.fn<(granted: boolean) => void>();
    installPermissionDenial(session.session);

    session.requestHandler?.(undefined, "media", callback);

    expect(callback).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("denies synchronous permission checks", () => {
    const session = makeSession();
    installPermissionDenial(session.session);

    expect(session.checkHandler?.()).toBe(false);
  });
});

function makeSession() {
  let requestHandler: PermissionRequestHandler | null = null;
  let checkHandler: PermissionCheckHandler | null = null;
  const setPermissionRequestHandler = vi.fn<(handler: PermissionRequestHandler | null) => void>(
    (handler) => {
      requestHandler = handler;
    },
  );
  const setPermissionCheckHandler = vi.fn<(handler: PermissionCheckHandler | null) => void>(
    (handler) => {
      checkHandler = handler;
    },
  );

  return {
    session: { setPermissionRequestHandler, setPermissionCheckHandler },
    setPermissionRequestHandler,
    setPermissionCheckHandler,
    get requestHandler() {
      return requestHandler;
    },
    get checkHandler() {
      return checkHandler;
    },
  };
}
