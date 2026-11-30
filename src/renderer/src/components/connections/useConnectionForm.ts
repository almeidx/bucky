import { useForm } from "@tanstack/react-form";
import { useState } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import {
	connectionFormDefaultValues,
	type ConnectionFormSecurityOptions,
	type ConnectionFormValues,
	initialConnectionFormEditedFields,
	providerTemplateFieldUpdates,
	type ProviderTemplateFieldUpdates,
	validateConnectionFormSubmit,
} from "./connectionFormState.js";

interface UseConnectionFormOptions {
	connection?: ConnectionMetadata;
	onSubmit: (values: ConnectionFormValues) => Promise<void>;
	onSubmitInvalid: (values: ConnectionFormValues) => void;
	securityOptions: ConnectionFormSecurityOptions;
}

/**
 * The connection form together with the provider-template behaviour of its
 * endpoint fields: a provider switch fills the ones the user has not typed in.
 */
export function useConnectionForm({
	connection,
	onSubmit,
	onSubmitInvalid,
	securityOptions,
}: UseConnectionFormOptions) {
	const [editedFields, setEditedFields] = useState(() => initialConnectionFormEditedFields(connection));
	const form = useForm({
		defaultValues: connectionFormDefaultValues(connection),
		onSubmit: async ({ value }) => {
			await onSubmit(value);
		},
		onSubmitInvalid: ({ value }) => onSubmitInvalid(value),
		validators: {
			onSubmit: ({ value }) => validateConnectionFormSubmit(value, connection, securityOptions),
		},
	});

	return {
		form,
		/** Fills the untouched endpoint fields from `provider`'s template; returns what it filled. */
		applyProviderTemplate: (provider: ConnectionFormValues["provider"]): ProviderTemplateFieldUpdates => {
			const updates = providerTemplateFieldUpdates(provider, editedFields);
			if (updates.endpoint !== undefined) {
				form.setFieldValue("endpoint", updates.endpoint);
			}
			if (updates.region !== undefined) {
				form.setFieldValue("region", updates.region);
			}
			if (updates.addressing !== undefined) {
				form.setFieldValue("addressing", updates.addressing);
			}
			return updates;
		},
		/** Records that the user typed in a template-filled field, so a later provider switch leaves it alone. */
		markEdited: (field: keyof ProviderTemplateFieldUpdates): void => {
			setEditedFields((current) => ({ ...current, [field]: true }));
		},
	};
}

export type ConnectionFormEditor = ReturnType<typeof useConnectionForm>;
export type ConnectionFormApi = ConnectionFormEditor["form"];
