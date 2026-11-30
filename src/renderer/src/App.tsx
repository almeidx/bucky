import { useEffect, type ReactElement } from "react";
import { Toaster } from "#components/ui/sonner";
import { TooltipProvider } from "#components/ui/tooltip";
import { useStartupSnapshotListeners } from "./app/startup/startup.js";
import { AppInteractionEffects } from "./components/app/AppInteractionEffects.js";
import { AppShell } from "./components/app/AppShell.js";
import { BootGate } from "./components/chrome/BootScreen.js";
import { DownloadAttemptAnnouncer } from "./components/transfers/DownloadAttemptAnnouncer.js";
import { beginAppSession, endAppSession } from "./state/appSession.js";
import { useThemeMode, useThemeModeSync } from "./state/themeModeStore.js";

export default function App(): ReactElement {
	useThemeModeSync();
	useEffect(() => {
		beginAppSession();
		return endAppSession;
	}, []);
	useStartupSnapshotListeners();
	const themeMode = useThemeMode();

	return (
		<TooltipProvider>
			<AppInteractionEffects />
			<DownloadAttemptAnnouncer />
			<BootGate>
				<AppShell />
			</BootGate>
			<Toaster theme={themeMode} />
		</TooltipProvider>
	);
}
