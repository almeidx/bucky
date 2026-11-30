import type { openConnectionEditor, saveConnection, testConnectionFromEditor } from "./connectionEditor.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface ConnectionEditorActions {
	openConnectionEditor: typeof openConnectionEditor;
	saveConnection: typeof saveConnection;
	testConnectionFromEditor: typeof testConnectionFromEditor;
}
