import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

export interface NewConnectionFormFields {
  accessKeyId?: string;
  displayName?: string;
  endpoint?: string;
  provider?: string;
  region?: string;
  secretAccessKey?: string;
  sessionExpiresAt?: string;
  sessionToken?: string;
}

export async function openNewConnectionForm(user: UserEvent): Promise<void> {
  await user.click(await screen.findByRole("button", { name: "New connection" }));
}

export async function fillNewConnectionForm(
  user: UserEvent,
  {
    accessKeyId,
    displayName,
    endpoint,
    provider,
    region,
    secretAccessKey,
    sessionExpiresAt,
    sessionToken,
  }: NewConnectionFormFields,
): Promise<void> {
  if (provider !== undefined) {
    await user.selectOptions(screen.getByLabelText("Provider"), provider);
  }
  await replaceTextField(user, "Display name", displayName);
  await replaceTextField(user, "Endpoint URL", endpoint);
  await replaceTextField(user, "Region", region);
  await appendTextField(user, "Access key ID", accessKeyId);
  await appendTextField(user, "Secret access key", secretAccessKey);
  await appendTextField(user, "Session token", sessionToken);
  await appendTextField(user, "Session expires at", sessionExpiresAt);
}

export async function saveNewConnectionForm(user: UserEvent): Promise<void> {
  await user.click(screen.getByLabelText("Save connection"));
}

async function replaceTextField(
  user: UserEvent,
  label: string,
  value: string | undefined,
): Promise<void> {
  if (value === undefined) {
    return;
  }
  const field = screen.getByLabelText(label);
  await user.clear(field);
  await user.type(field, value);
}

async function appendTextField(
  user: UserEvent,
  label: string,
  value: string | undefined,
): Promise<void> {
  if (value === undefined) {
    return;
  }
  await user.type(screen.getByLabelText(label), value);
}
