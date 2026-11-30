import { useEffect, type ReactElement } from "react";
import { Toaster } from "#components/ui/sonner";
import { TooltipProvider } from "#components/ui/tooltip";
import { AppInteractionEffects } from "./features/commands/AppInteractionEffects.js";
import { BootGate } from "./features/startup/BootScreen.js";
import { useStartupSnapshotListeners } from "./features/startup/startup.js";
import { DownloadAttemptAnnouncer } from "./features/transfers/download/DownloadAttemptAnnouncer.js";
import { AppShell } from "./features/workspace/AppShell.js";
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
