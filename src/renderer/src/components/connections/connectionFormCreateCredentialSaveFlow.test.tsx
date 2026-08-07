/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  fillNewConnectionForm,
  openNewConnectionForm,
  saveNewConnectionForm,
} from "./connectionFormCreateSaveFlowTestHelpers.js";

describe("connection form create credential save flow", () => {
  installAppTestHooks();

  it("submits temporary credential expiration for presign clamping", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await openNewConnectionForm(user);
    await fillNewConnectionForm(user, {
      displayName: "Temporary credentials",
      endpoint: "https://objects.example.test",
      region: "us-east-1",
      accessKeyId: "AKIA_TEMP",
      secretAccessKey: "secret-temp",
      sessionToken: "session-token",
      sessionExpiresAt: "2026-06-06T12:30:00.000Z",
    });

    await saveNewConnectionForm(user);

    await waitFor(() =>
      expect(api.createConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          displayName: "Temporary credentials",
          endpoint: "https://objects.example.test",
          secret: expect.objectContaining({
            accessKeyId: "AKIA_TEMP",
            secretAccessKey: "secret-temp",
            sessionToken: "session-token",
            sessionExpiresAt: "2026-06-06T12:30:00.000Z",
          }),
        }),
      ),
    );
  });
});
