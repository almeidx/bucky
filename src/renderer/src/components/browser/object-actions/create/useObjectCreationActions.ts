import { createObjectCreationActionRunner } from "./objectCreationActionRunner.js";

export type {
  ObjectCreationActions,
  ObjectCreationActionRunnerOptions,
  ObjectCreationApi,
} from "./objectCreationActionRunner.js";

export function useObjectCreationActions(
  options: Parameters<typeof createObjectCreationActionRunner>[0],
) {
  return createObjectCreationActionRunner(options);
}
