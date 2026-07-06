import type { BrowseTabState, RendererSnapshot } from "../../../../shared/types.js";
import {
  runStartupPrefixLoad,
  type StartupPrefixRunnerDependencies,
} from "./startupPrefixRunner.js";

type StartupPrefixLoaderOptions = StartupPrefixRunnerDependencies;

interface StartupPrefixLoader {
  loadStartupPrefix(active: BrowseTabState, next: RendererSnapshot): void;
}

export function useStartupPrefixLoader(options: StartupPrefixLoaderOptions): StartupPrefixLoader {
  function loadStartupPrefix(active: BrowseTabState, next: RendererSnapshot): void {
    void runStartupPrefixLoad(active, next, options);
  }

  return { loadStartupPrefix };
}
