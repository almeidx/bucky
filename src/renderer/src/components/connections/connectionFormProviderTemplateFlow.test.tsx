/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import { openActiveConnectionEditor } from "./connectionEditorFlowTestHelpers.js";

describe("connection form provider template flow", () => {
  installAppTestHooks();

  it("applies provider template hints without overwriting edited endpoint values", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "New connection" }));

    const provider = screen.getByLabelText("Provider");
    expect(provider).toHaveAccessibleDescription(
      "Use for endpoints that do not match a built-in provider profile; switching updates only untouched endpoint fields.",
    );
    expect(screen.getByRole("status", { name: "Template application feedback" }).textContent).toBe(
      "",
    );

    await user.selectOptions(provider, "cloudflare-r2");
    expect(provider).toHaveFocus();
    expect(screen.getByLabelText("Endpoint URL")).toHaveValue(
      "https://<account-id>.r2.cloudflarestorage.com",
    );
    expect(screen.getByLabelText("Region")).toHaveValue("auto");
    expect(screen.getByLabelText("Addressing style")).toHaveValue("path");
    expect(provider).toHaveAccessibleDescription(
      "R2 signs with region auto and the account endpoint; path-style is the safest default; switching updates only untouched endpoint fields.",
    );
    expect(screen.getByRole("status", { name: "Template application feedback" })).toHaveTextContent(
      "Updated Endpoint URL, Region, and Addressing style. Replace <account-id> in Endpoint URL before saving.",
    );

    await user.clear(screen.getByLabelText("Endpoint URL"));
    await user.type(screen.getByLabelText("Endpoint URL"), "https://objects.example.test");
    await user.selectOptions(provider, "aws-s3");

    expect(screen.getByLabelText("Endpoint URL")).toHaveValue("https://objects.example.test");
    expect(screen.getByLabelText("Region")).toHaveValue("us-east-1");
    expect(screen.getByLabelText("Addressing style")).toHaveValue("virtual");
    expect(screen.getByRole("status", { name: "Template application feedback" })).toHaveTextContent(
      "Updated Region and Addressing style. Kept Endpoint URL.",
    );
  });

  it("does not overwrite edited region or addressing values when provider changes", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "New connection" }));
    await user.selectOptions(screen.getByLabelText("Provider"), "cloudflare-r2");
    await user.clear(screen.getByLabelText("Region"));
    await user.type(screen.getByLabelText("Region"), "eu-custom-1");
    await user.selectOptions(screen.getByLabelText("Addressing style"), "virtual");

    await user.selectOptions(screen.getByLabelText("Provider"), "minio");

    expect(screen.getByLabelText("Endpoint URL")).toHaveValue("https://minio.example.local");
    expect(screen.getByLabelText("Region")).toHaveValue("eu-custom-1");
    expect(screen.getByLabelText("Addressing style")).toHaveValue("virtual");
    expect(screen.getByRole("status", { name: "Template application feedback" })).toHaveTextContent(
      "Updated Endpoint URL. Kept Region and Addressing style.",
    );

    await user.clear(screen.getByLabelText("Endpoint URL"));
    await user.type(screen.getByLabelText("Endpoint URL"), "https://objects.example.test");
    await user.selectOptions(screen.getByLabelText("Provider"), "aws-s3");

    expect(screen.getByLabelText("Endpoint URL")).toHaveValue("https://objects.example.test");
    expect(screen.getByLabelText("Region")).toHaveValue("eu-custom-1");
    expect(screen.getByLabelText("Addressing style")).toHaveValue("virtual");
    expect(screen.getByRole("status", { name: "Template application feedback" })).toHaveTextContent(
      "Kept Endpoint URL, Region, and Addressing style.",
    );
  });

  it("updates only untouched saved endpoint fields while editing", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await openActiveConnectionEditor(user);
    const provider = screen.getByLabelText("Provider");
    expect(screen.getByText("Saved settings")).toBeInTheDocument();

    await user.selectOptions(provider, "cloudflare-r2");

    expect(provider).toHaveFocus();
    expect(screen.getByLabelText("Endpoint URL")).toHaveValue(
      "https://<account-id>.r2.cloudflarestorage.com",
    );
    expect(screen.getByLabelText("Region")).toHaveValue("auto");
    expect(screen.getByLabelText("Addressing style")).toHaveValue("path");
    expect(screen.getByText("Unsaved edits")).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Template application feedback" })).toHaveTextContent(
      "Updated Endpoint URL, Region, and Addressing style.",
    );

    await user.clear(screen.getByLabelText("Region"));
    await user.type(screen.getByLabelText("Region"), "eu-custom-1");
    await user.selectOptions(provider, "minio");

    expect(screen.getByLabelText("Endpoint URL")).toHaveValue("https://minio.example.local");
    expect(screen.getByLabelText("Region")).toHaveValue("eu-custom-1");
    expect(screen.getByLabelText("Addressing style")).toHaveValue("path");
    expect(screen.getByRole("status", { name: "Template application feedback" })).toHaveTextContent(
      "Updated Endpoint URL and Addressing style. Kept Region.",
    );
  });
});
