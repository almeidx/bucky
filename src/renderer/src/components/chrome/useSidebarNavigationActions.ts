import {
	chooseBucket,
	openBucketContextMenu,
	openBucketFromAuxClick,
	openBucketInNewTab,
	selectConnection,
} from "./sidebarNavigation.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface SidebarNavigationActions {
	chooseBucket: typeof chooseBucket;
	openBucketContextMenu: typeof openBucketContextMenu;
	openBucketFromAuxClick: typeof openBucketFromAuxClick;
	openBucketInNewTab: typeof openBucketInNewTab;
	selectConnection: typeof selectConnection;
}

const sidebarNavigationActions: SidebarNavigationActions = {
	chooseBucket,
	openBucketContextMenu,
	openBucketFromAuxClick,
	openBucketInNewTab,
	selectConnection,
};

// TRANSITIONAL(untangle): remove with app/controller
export function useSidebarNavigationActions(_options?: unknown): SidebarNavigationActions {
	return sidebarNavigationActions;
}
