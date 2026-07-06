import type { App } from "electron";
import { APP_NAME, APP_VERSION } from "../../shared/constants.js";

type MetadataApp = Pick<App, "setAboutPanelOptions" | "setName">;

export function configureAppMetadata(app: MetadataApp): void {
  app.setName(APP_NAME);
  app.setAboutPanelOptions({
    applicationName: APP_NAME,
    applicationVersion: APP_VERSION,
  });
}
