/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { type UserEvent, userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { makeObjectRow } from "../../../../shared/modelObjectRows.js";
import {
	connectionId,
	emitNativeMenuCommand,
	installAppTestHooks,
	nextTick,
	renderWithMockApi,
	runPaletteCommand,
} from "../../test/appTestHarness.js";

describe("command palette flow", () => {
	installAppTestHooks();

	it.each([
		{ openPalette: openCommandPaletteWithControlK, shortcut: "Ctrl-K" },
		{ openPalette: openCommandPaletteWithMetaK, shortcut: "Meta-K" },
	])("opens the command palette with $shortcut", async ({ openPalette }) => {
		await renderWithMockApi();
		const user = userEvent.setup();

		const input = await openPalette(user);

		expect(input).toHaveFocus();
		expect(
			within(screen.getByRole("dialog", { name: "Command palette" })).getByRole("button", {
				name: "Close dialog",
			}),
		).toBeInTheDocument();
		expect(screen.getByText("Refresh")).toBeInTheDocument();
		expect(screen.getByText("Edit Active Connection")).toBeInTheDocument();
		expect(screen.getByText("Test Active Connection")).toBeInTheDocument();
		expect(screen.getByText("Select All Loaded")).toBeInTheDocument();
		expect(screen.queryByText("Download Selection")).not.toBeInTheDocument();
		expect(screen.queryByText("Copy Keys")).not.toBeInTheDocument();
	});

	it("keeps keyboard and native workspace shortcuts out of an open dialog", async () => {
		const { api } = await renderWithMockApi();
		const user = userEvent.setup();
		await emitNativeMenuCommand(api, "new-connection");
		const dialog = await screen.findByRole("dialog", { name: "New Connection" });
		const cancelButton = within(dialog).getByRole("button", { name: "Cancel" });
		cancelButton.focus();
		vi.mocked(api.closeTab).mockClear();

		await user.keyboard("{Control>}k{/Control}");
		await user.keyboard("{Control>}w{/Control}");
		await emitNativeMenuCommand(api, "command-palette");
		await emitNativeMenuCommand(api, "close-tab");
		await nextTick();

		expect(dialog).toBeInTheDocument();
		expect(cancelButton).toHaveFocus();
		expect(screen.queryByRole("combobox", { name: "Command palette" })).not.toBeInTheDocument();
		expect(api.closeTab).not.toHaveBeenCalled();
	});

	it("keeps keyboard and native workspace shortcuts out of an open dropdown menu", async () => {
		const { api } = await renderWithMockApi();
		const user = userEvent.setup();
		await user.click(await screen.findByRole("button", { name: /^Theme:/ }));
		const menu = await screen.findByRole("menu");

		await user.keyboard("{Control>}k{/Control}");
		await emitNativeMenuCommand(api, "command-palette");
		await nextTick();

		expect(menu).toBeInTheDocument();
		expect(screen.queryByRole("combobox", { name: "Command palette" })).not.toBeInTheDocument();
	});

	it("runs workspace commands from the command palette", async () => {
		const { api } = await renderWithMockApi();
		const user = userEvent.setup();
		await screen.findByText("manifest.json");

		await runPaletteCommand(user, "Focus Path Bar", "focus");
		expect(screen.getByRole("textbox", { name: "Path or S3 URI" })).toHaveFocus();

		await runPaletteCommand(user, "Hide Inspector", "inspector");
		await waitFor(() =>
			expect(api.setLayout).toHaveBeenLastCalledWith(expect.objectContaining({ inspectorOpen: false })),
		);

		await runPaletteCommand(user, "Hide Activity", "activity");
		await waitFor(() =>
			expect(api.setLayout).toHaveBeenLastCalledWith(expect.objectContaining({ transferDrawerOpen: false })),
		);
		await waitFor(() => expect(screen.queryByRole("region", { name: "Activity" })).not.toBeInTheDocument());

		const pathInput = screen.getByRole("textbox", { name: "Path or S3 URI" });
		pathInput.focus();
		await runPaletteCommand(user, "Show Activity", "activity");
		await waitFor(() => expect(screen.getByRole("region", { name: "Activity" })).toBeVisible());
		expect(pathInput).toHaveFocus();

		await runPaletteCommand(user, "Open Diagnostics", "diagnostics");
		await waitFor(() =>
			expect(api.setLayout).toHaveBeenLastCalledWith(expect.objectContaining({ diagnosticsOpen: true })),
		);
		const diagnostics = await screen.findByRole("dialog", { name: "Diagnostics" });
		expect(diagnostics).toBeInTheDocument();
		expect(within(diagnostics).getByRole("switch", { name: "Verbose logging" })).toHaveFocus();
		await user.click(within(diagnostics).getByRole("button", { name: "Close" }));
		await waitFor(() =>
			expect(api.setLayout).toHaveBeenLastCalledWith(expect.objectContaining({ diagnosticsOpen: false })),
		);
		await waitFor(() => {
			const closedDiagnostics = screen.queryByLabelText("Diagnostics");
			expect(closedDiagnostics?.hasAttribute("data-closed") ?? true).toBe(true);
		});
		expect(screen.getByRole("textbox", { name: "Path or S3 URI" })).toHaveFocus();

		vi.mocked(api.updateTab).mockClear();
		await runPaletteCommand(user, "New Tab", "new tab");
		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					loaded: false,
					prefix: "",
				}),
			),
		);
		const newTab = vi.mocked(api.updateTab).mock.calls.at(-1)?.[0];
		expect(newTab).toBeDefined();

		vi.mocked(api.closeTab).mockClear();
		await runPaletteCommand(user, "Close Tab", "close tab");
		await waitFor(() => expect(api.closeTab).toHaveBeenLastCalledWith(newTab!.id));
	});

	it("runs direct path jumps from command palette path results", async () => {
		const directJump = vi.fn(async () => ({
			bucket: "example-backups",
			prefix: "configs/",
			treatedAs: "prefix" as const,
			rows: {
				bucket: "example-backups",
				prefix: "configs/",
				rows: [
					makeObjectRow({
						key: "configs/app.json",
						prefix: "configs/",
						type: "object",
						size: 128,
					}),
				],
				isTruncated: false,
				loadedCount: 1,
				statusMessage: "End of prefix.",
			},
		}));
		const { api } = await renderWithMockApi({ api: { directJump } });
		const user = userEvent.setup();
		await screen.findByText("manifest.json");

		const input = await openCommandPaletteWithControlK(user);
		await user.type(input, "configs/");
		await user.click(screen.getByRole("option", { name: "Jump to Path: configs/" }));

		await waitFor(() => expect(api.directJump).toHaveBeenCalledWith(connectionId, "example-backups", "configs/"));
		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					bucket: "example-backups",
					prefix: "configs/",
					selectedKeys: [],
				}),
			),
		);
		expect(await screen.findByText("app.json")).toBeInTheDocument();
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/");
		await expectCommandPaletteClosed();
	});

	it("shows the current theme and runs direct theme commands by pointer and keyboard", async () => {
		await renderWithMockApi();
		const user = userEvent.setup();
		await screen.findByText("manifest.json");

		const themeInput = await openCommandPaletteWithControlK(user);
		await user.type(themeInput, "Theme");
		const results = commandPaletteResults();
		expect(results.getByRole("option", { name: "Use System Theme" })).toHaveAttribute("aria-current", "true");
		expect(results.getByRole("option", { name: "Use System Theme" })).toHaveAttribute("data-checked", "true");
		expect(results.getByRole("option", { name: "Use Light Theme" })).not.toHaveAttribute("aria-current");
		await user.click(results.getByRole("option", { name: "Use Dark Theme" }));

		await expectCommandPaletteClosed();
		expect(await screen.findByRole("button", { name: "Theme: Dark" })).toBeInTheDocument();

		const lightThemeInput = await openCommandPaletteWithControlK(user);
		await user.type(lightThemeInput, "Light Theme");
		await user.keyboard("{Enter}");

		await expectCommandPaletteClosed();
		expect(await screen.findByRole("button", { name: "Theme: Light" })).toBeInTheDocument();
	});
});

async function openCommandPaletteWithControlK(user: UserEvent): Promise<HTMLElement> {
	await user.keyboard("{Control>}k{/Control}");
	return focusedCommandPaletteInput();
}

async function openCommandPaletteWithMetaK(user: UserEvent): Promise<HTMLElement> {
	await user.keyboard("{Meta>}k{/Meta}");
	return focusedCommandPaletteInput();
}

function commandPaletteResults(): ReturnType<typeof within> {
	return within(screen.getByRole("listbox", { name: "Command results" }));
}

async function expectCommandPaletteClosed(): Promise<void> {
	await waitFor(() => expect(screen.queryByRole("combobox", { name: "Command palette" })).not.toBeInTheDocument());
}

async function focusedCommandPaletteInput(): Promise<HTMLElement> {
	const input = await screen.findByRole("combobox", { name: "Command palette" });
	await waitFor(() => expect(input).toHaveFocus());
	return input;
}
