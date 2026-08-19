import { describe, expect, it } from "vitest";
import { buildAppControllerCoreActionsOptions } from "./appControllerRootCoreActionInputs.js";
import { buildAppControllerDomainActionsOptions } from "./appControllerRootDomainActionInputs.js";
import { buildAppControllerShellActionsInput } from "./appControllerRootShellActionInputs.js";
import { buildAppControllerSurfaceActionsOptions } from "./appControllerRootSurfaceActionInputs.js";
import {
  controllerCoreActions,
  controllerDomainActions,
  controllerOptions,
  controllerSurfaceActions,
} from "./appControllerActionInputsTestHelpers.js";

const options = controllerOptions();
const coreActions = controllerCoreActions();
const domainActions = controllerDomainActions();
const surfaceActions = controllerSurfaceActions();

describe("app controller root action input builders", () => {
  it("projects root controller dependencies into core action options", () => {
    const rootOptions: Parameters<typeof buildAppControllerCoreActionsOptions>[0] = {
      api: options.api,
      browserRequests: options.browserRequests,
      refs: options.refs,
      store: options.store,
    };

    const input = buildAppControllerCoreActionsOptions(rootOptions);

    expect(input.api).toBe(options.api);
    expect(input.browserRequests).toBe(options.browserRequests);
    expect(input.refs).toEqual({ tableRef: options.refs.tableRef });
    expect(Object.keys(input.refs)).toEqual(["tableRef"]);
    expect(input.store).toBe(options.store);
    expect(input).not.toHaveProperty("state");
  });

  it("preserves core action identities while projecting domain action state", () => {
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

  it("builds the shell action input without replacing action groups", () => {
    const input = buildAppControllerShellActionsInput(coreActions, domainActions, surfaceActions);

    expect(Object.keys(input).sort()).toEqual([
      "browserActions",
      "bucketActions",
      "chromeActions",
      "clipboardActions",
      "connectionActions",
      "contextMenuActions",
      "objectActions",
      "paletteActions",
      "transferActions",
      "workspaceTopBarActions",
    ]);
    expect(input).toEqual({
      browserActions: coreActions.browserActions,
      bucketActions: domainActions.bucketActions,
      chromeActions: coreActions.chromeActions,
      clipboardActions: domainActions.clipboardActions,
      connectionActions: domainActions.connectionActions,
      contextMenuActions: domainActions.contextMenuActions,
      objectActions: domainActions.objectActions,
      paletteActions: surfaceActions.paletteActions,
      transferActions: domainActions.transferActions,
      workspaceTopBarActions: surfaceActions.workspaceTopBarActions,
    });
  });
});
