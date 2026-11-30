import type { CommandId } from "../../../../shared/commands.js";
import { refreshBuckets } from "../../app/bucketList.js";
import { copySelection } from "../../app/clipboard.js";
import { type CommandContext, currentCommandContext, THEME_COMMANDS } from "../../app/commandContext.js";
import { focusFilterInput, focusPathInput } from "../../app/focusTargets.js";
import { setDiagnosticsOpen, toggleInspector, toggleTransferDrawer } from "../../app/workspaceLayout.js";
import { openCommandPalette } from "../../state/commandPaletteStore.js";
import { setThemeMode } from "../../state/themeModeStore.js";
import { openManualBucketDialog } from "../buckets/manual/manualBucket.js";
import {
	openConnectionEditor,
	openNewConnectionDialog,
	testConnectionFromEditor,
} from "../connections/form/connectionEditor.js";
import { loadImportCandidates } from "../connections/import/connectionImport.js";
import { navigateHistory, navigateUp, openFolderInNewTab } from "../listing/navigation/browserNavigation.js";
import { refreshPrefix } from "../listing/prefixes/prefixListing.js";
import { clearSelectedRows, selectAllLoaded } from "../listing/row-selection/objectSelection.js";
import { openCreateObjectDialog } from "../object-actions/create/objectCreation.js";
import { requestDelete } from "../object-actions/delete/objectDelete.js";
import { calculateFolderSize } from "../object-actions/folder-size/folderSize.js";
import { openRenameDialog } from "../object-actions/rename/objectRename.js";
import { openMetadataDialog, openPresignDialog, openTagsDialog } from "../object-details/objectDetails.js";
import { previewObject } from "../preview/objectPreview.js";
import { closeActiveTab, openNewTab } from "../tabs/tabLifecycle.js";
import { requestDownload } from "../transfers/download/downloadActions.js";
import { requestUpload } from "../transfers/upload/uploadActions.js";

// What each command does. A command that needs something the context may lack
// (a tab, a connection, a row) does nothing without it: surfaces do not ask
// whether a command applies before running it, so a native menu click or a key
// press that arrives after the workspace has moved on is harmless.
const COMMAND_RUNNERS: Record<CommandId, (context: CommandContext) => unknown> = {
	"command-palette": () => openCommandPalette(),

	"new-connection": () => openNewConnectionDialog(),
	"edit-connection": ({ connection }) => connection && openConnectionEditor(connection),
	"test-active-connection": async ({ connection }) => {
		if (connection) {
			openConnectionEditor(connection);
			await testConnectionFromEditor(connection);
		}
	},
	"add-manual-bucket": () => openManualBucketDialog("command-palette"),
	"refresh-buckets": ({ connection }) => connection && refreshBuckets(connection),
	"import-connections": ({ importAvailable }) => importAvailable && loadImportCandidates(),

	"new-tab": () => openNewTab(),
	"close-tab": () => closeActiveTab(),

	back: () => navigateHistory("back"),
	forward: () => navigateHistory("forward"),
	up: () => navigateUp(),
	"focus-path": () => focusPathInput(),
	"focus-filter": () => focusFilterInput(),
	refresh: ({ tab }) => tab && refreshPrefix(tab),

	"toggle-inspector": () => toggleInspector(),
	"toggle-transfers": () => toggleTransferDrawer(),
	"toggle-diagnostics": ({ layout }) => layout && setDiagnosticsOpen(!layout.diagnosticsOpen),
	"open-diagnostics": () => setDiagnosticsOpen(true),
	"close-diagnostics": () => setDiagnosticsOpen(false),
	"theme-system": () => setThemeMode(THEME_COMMANDS["theme-system"]),
	"theme-light": () => setThemeMode(THEME_COMMANDS["theme-light"]),
	"theme-dark": () => setThemeMode(THEME_COMMANDS["theme-dark"]),

	"select-all": () => selectAllLoaded(),
	"clear-selection": () => clearSelectedRows(),
	upload: () => requestUpload(),
	"new-folder": ({ source }) => openCreateObjectDialog("folder", source),
	"new-text-file": ({ source }) => openCreateObjectDialog("text-file", source),

	download: ({ rows, source }) => requestDownload(false, rows, source),
	"download-options": ({ rows, source }) => requestDownload(true, rows, source),
	"copy-key": ({ rows, source }) => copySelection("key", rows, source),
	"copy-uri": ({ rows, source }) => copySelection("uri", rows, source),
	"copy-public-url": ({ rows, source }) => copySelection("public-url", rows, source),
	"rename-selection": ({ rows, source }) => openRenameDialog(rows, source, "move", "single-object"),
	"move-selection": ({ rows, source }) => openRenameDialog(rows, source),
	"copy-selection": ({ rows, source }) => openRenameDialog(rows, source, "copy"),
	"delete-selection": ({ rows, source }) => requestDelete(rows, source),
	"calculate-folder-size": ({ rows, source }) => calculateFolderSize(rows, source),
	"open-folder-in-new-tab": ({ rows: [row] }) => row?.type === "prefix" && openFolderInNewTab(row),
	"preview-object": ({ rows: [row] }) => row && previewObject(row.key),
	"edit-tags": ({ rows: [row] }) => row && openTagsDialog(row.key),
	"edit-metadata": ({ rows: [row] }) => row && openMetadataDialog(row.key),
	"presign-object": ({ rows: [row] }) => row && openPresignDialog(row.key),
};

/** Runs `id` in `context` (default: the workspace as it is now); resolves when the command's own work has. */
export async function runCommand(id: CommandId, context = currentCommandContext()): Promise<void> {
	await COMMAND_RUNNERS[id](context);
}
