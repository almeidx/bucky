import { useForm } from "@tanstack/react-form";
import { useEffect } from "react";
import type { DownloadDialogState } from "../../state/dialogState.js";
import { confirmDownload } from "../transfers/downloadActions.js";

export interface DownloadDialogFormValues {
	alwaysAsk: boolean;
	conflictPolicy: DownloadDialogState["conflictPolicy"];
	destination: string;
	pathLayout: DownloadDialogState["pathLayout"];
	rememberDefault: boolean;
}

type DownloadDialogFormSource = Pick<
	DownloadDialogState,
	"alwaysAsk" | "conflictPolicy" | "destination" | "pathLayout" | "rememberDefault"
>;

export function useDownloadDialogForm(dialog: DownloadDialogFormSource) {
	const form = useForm({
		defaultValues: downloadDialogFormValues(dialog),
		onSubmit: async () => {
			await confirmDownload();
		},
	});

	useEffect(() => {
		const nextValues = downloadDialogFormValues(dialog);
		if (form.state.values.alwaysAsk !== nextValues.alwaysAsk) {
			form.setFieldValue("alwaysAsk", nextValues.alwaysAsk);
		}
		if (form.state.values.conflictPolicy !== nextValues.conflictPolicy) {
			form.setFieldValue("conflictPolicy", nextValues.conflictPolicy);
		}
		if (form.state.values.destination !== nextValues.destination) {
			form.setFieldValue("destination", nextValues.destination);
		}
		if (form.state.values.pathLayout !== nextValues.pathLayout) {
			form.setFieldValue("pathLayout", nextValues.pathLayout);
		}
		if (form.state.values.rememberDefault !== nextValues.rememberDefault) {
			form.setFieldValue("rememberDefault", nextValues.rememberDefault);
		}
	}, [dialog, form]);

	return form;
}

export type DownloadDialogFormApi = ReturnType<typeof useDownloadDialogForm>;

export function downloadDialogFormValues(dialog: DownloadDialogFormSource): DownloadDialogFormValues {
	return {
		alwaysAsk: dialog.alwaysAsk,
		conflictPolicy: dialog.conflictPolicy,
		destination: dialog.destination,
		pathLayout: dialog.pathLayout,
		rememberDefault: dialog.rememberDefault,
	};
}
