import { describe, expect, it } from "vitest";
import {
  buildAppControllerDomainActionsOptions,
  buildAppControllerSurfaceActionsOptions,
} from "./appControllerActionInputs.js";
import {
  controllerCoreActions,
  controllerDomainActions,
  controllerOptions,
} from "./appControllerActionInputsTestHelpers.js";

describe("app controller root domain and surface action input builders", () => {
  it("preserves core action identities while projecting domain action state", () => {
    const options = controllerOptions();
    const coreActions = controllerCoreActions();
    const rootOptions: Parameters<typeof buildAppControllerDomainActionsOptions>[0] = {
      api: options.api,
      browserRequests: options.browserRequests,
      store: options.store,
    };

    const input = buildAppControllerDomainActionsOptions(rootOptions, coreActions);

    expect(input.api).toBe(options.api);
    expect(input.browserActions).toBe(coreActions.browserActions);
    expect(input.browserRequests).toBe(options.browserRequests);
    expect(input.chromeActions).toBe(coreActions.chromeActions);
    expect(input.store).toBe(options.store);
    expect(input).not.toHaveProperty("state");
  });

  it("keeps surface actions focused on command and shortcut state", () => {
    const options = controllerOptions();
    const coreActions = controllerCoreActions();
    const domainActions = controllerDomainActions();
    const rootOptions: Parameters<typeof buildAppControllerSurfaceActionsOptions>[0] = {
      api: options.api,
      browserRequests: options.browserRequests,
      refs: options.refs,
    };

    const surfaceInput = buildAppControllerSurfaceActionsOptions(
      rootOptions,
      coreActions,
      domainActions,
    );

    expect(surfaceInput.api).toBe(options.api);
    expect(surfaceInput.browserActions).toBe(coreActions.browserActions);
    expect(surfaceInput.chromeActions).toBe(coreActions.chromeActions);
    expect(surfaceInput.cleanupActions).toBe(options.browserRequests.cleanup);
    expect(surfaceInput.clipboardActions).toBe(domainActions.clipboardActions);
    expect(surfaceInput.connectionActions).toBe(domainActions.connectionActions);
    expect(surfaceInput.objectActions).toBe(domainActions.objectActions);
    expect(surfaceInput.refs).toBe(options.refs);
    expect(surfaceInput.transferActions).toBe(domainActions.transferActions);
    expect(surfaceInput).not.toHaveProperty("state");
  });
});
