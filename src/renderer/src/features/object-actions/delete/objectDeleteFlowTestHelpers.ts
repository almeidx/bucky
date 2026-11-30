import { screen, waitFor } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { expect } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import { connectionId } from "../../../test/appTestHarness.js";

export function expectStartedDelete(
	api: Pick<BuckyApi, "startDelete">,
	keys: string[],
	prefixes: string[],
): Promise<void> {
	return waitFor(() =>
		expect(api.startDelete).toHaveBeenCalledWith({
			connectionId,
			bucket: "example-backups",
			keys,
			prefixes,
		}),
	);
}

export async function selectTwoObjectRows(user: UserEvent): Promise<HTMLElement> {
	await screen.findByText("manifest.json");
	const objectList = screen.getByLabelText("Object list");
	objectList.focus();
	await user.keyboard("{ArrowDown}");
	await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
	await screen.findByRole("heading", { name: "2 selected" });
	return objectList;
}
