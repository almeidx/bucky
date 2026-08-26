/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  chooseInspectorAction,
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

describe("tag dialog flow", () => {
  installAppTestHooks();

  it("opens tag edits from a single-object context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.headObject).mockClear();

    fireEvent.contextMenu(screen.getByText("manifest.json"), { clientX: 140, clientY: 150 });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Edit Tags" }));

    expect(await screen.findByText(/without rewriting it/u)).toBeInTheDocument();
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        true,
      ),
    );
    expect(screen.getByRole("textbox", { name: "Tags" })).toHaveValue("env=prod\nteam=platform");
    expect(screen.getByRole("heading", { name: "Edit tags" })).toBeInTheDocument();
    expect(screen.getByText("Object").parentElement).toHaveTextContent("manifest.json");
    expect(
      screen.getByText("One per line as key=value. Empty values are allowed."),
    ).toHaveAttribute("id", "object-tags-description");
    expect(screen.getByRole("textbox", { name: "Tags" })).toHaveAttribute(
      "aria-describedby",
      "object-tags-description",
    );
    expect(screen.getByLabelText("Save Tags")).toBeDisabled();

    fireEvent.change(screen.getByRole("textbox", { name: "Tags" }), {
      target: { value: " team = platform \n env = prod " },
    });
    expect(screen.getByLabelText("Save Tags")).toBeDisabled();

    fireEvent.change(screen.getByRole("textbox", { name: "Tags" }), {
      target: { value: "env=dev" },
    });
    expect(screen.getByLabelText("Save Tags")).toBeEnabled();
    await user.click(screen.getByLabelText("Save Tags"));

    await waitFor(() =>
      expect(api.startTagEdit).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        key: "manifest.json",
        tags: { env: "dev" },
      }),
    );
  });

  it("starts tag edits from an empty dialog when object details omit tags", async () => {
    const { api } = await renderWithMockApi({
      api: {
        headObject: vi.fn(async () => ({
          bucket: "example-backups",
          key: "manifest.json",
          escapedKey: "manifest.json",
          s3Uri: "s3://example-backups/manifest.json",
          size: 3481,
          contentType: "application/json",
          metadata: { owner: "ops" },
        })),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.headObject).mockClear();

    await chooseInspectorAction(user, "Edit tags");

    expect(await screen.findByText(/without rewriting it/u)).toBeInTheDocument();
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        true,
      ),
    );
    expect(screen.getByRole("textbox", { name: "Tags" })).toHaveValue("");
    expect(screen.getByLabelText("Save Tags")).toBeDisabled();

    await user.type(screen.getByRole("textbox", { name: "Tags" }), "team=platform");
    await user.click(screen.getByLabelText("Save Tags"));

    await waitFor(() =>
      expect(api.startTagEdit).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        key: "manifest.json",
        tags: { team: "platform" },
      }),
    );
  });
});
