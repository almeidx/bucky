import { describe, expect, it, vi } from "vitest";
import type { DownloadDialogState } from "../../state/dialogStore.js";
import {
  createHarness,
  downloadDialog,
  objectPage,
  snapshotWithDefault,
  source,
  type ChooseDirectory,
  type ChooseSavePath,
} from "./downloadDestinationRunnerTestHelpers.js";

type Harness = ReturnType<typeof createHarness>;
type HarnessOptions = Parameters<typeof createHarness>[0];

interface PickerCase {
  picker: string;
  run: (harness: Harness) => Promise<void>;
  mock: (harness: Harness) => unknown;
  storedDefaultArg: string;
  chosenDialog: () => DownloadDialogState;
  cancelOptions: () => HarnessOptions;
  cancelArg: string;
  failureOptions: () => HarnessOptions;
  failureStatus: string;
}

const pickerCases: PickerCase[] = [
  {
    picker: "directory",
    run: (harness) => harness.actions.chooseDownloadDestination(),
    mock: (harness) => harness.chooseDirectory,
    storedDefaultArg: "/tmp/default-downloads",
    chosenDialog: () => ({
      ...downloadDialog(),
      destination: "/tmp/picked-directory",
      destinationKind: "directory",
    }),
    cancelOptions: () => ({
      chooseDirectory: vi.fn<ChooseDirectory>(async () => undefined),
      dialog: downloadDialog({ destination: "/tmp/current" }),
    }),
    cancelArg: "/tmp/current",
    failureOptions: () => ({
      chooseDirectory: vi.fn<ChooseDirectory>(async () => {
        throw new Error("Portal picker unavailable.");
      }),
    }),
    failureStatus: "Download destination selection failed: Portal picker unavailable.",
  },
  {
    picker: "file",
    run: (harness) => harness.actions.chooseDownloadFileDestination(),
    mock: (harness) => harness.chooseSavePath,
    storedDefaultArg: "/tmp/default-downloads/manifest.json",
    chosenDialog: () => ({
      ...downloadDialog(),
      destination: "/tmp/manifest-copy.json",
      destinationKind: "file",
      rememberDefault: false,
    }),
    cancelOptions: () => ({
      chooseSavePath: vi.fn<ChooseSavePath>(async () => undefined),
      dialog: downloadDialog({
        destination: "/tmp/current-manifest.json",
        destinationKind: "file",
      }),
    }),
    cancelArg: "/tmp/current-manifest.json",
    failureOptions: () => ({
      chooseSavePath: vi.fn<ChooseSavePath>(async () => {
        throw new Error("Save picker unavailable.");
      }),
    }),
    failureStatus: "Download destination selection failed: Save picker unavailable.",
  },
];

describe("downloadDestinationRunner", () => {
  it.each(pickerCases)(
    "chooses a $picker destination with the stored default",
    async ({ run, mock, storedDefaultArg, chosenDialog }) => {
      const harness = createHarness({
        snapshot: snapshotWithDefault("/tmp/default-downloads"),
      });

      await run(harness);

      expect(mock(harness)).toHaveBeenCalledWith(storedDefaultArg);
      expect(harness.closeStaleDownloadDialog).toHaveBeenCalledWith(source);
      expect(harness.dialog).toEqual(chosenDialog());
    },
  );

  it.each(pickerCases)(
    "leaves the dialog unchanged when $picker selection is canceled",
    async ({ run, mock, cancelOptions, cancelArg }) => {
      const options = cancelOptions();
      const harness = createHarness(options);

      await run(harness);

      expect(mock(harness)).toHaveBeenCalledWith(cancelArg);
      expect(harness.setDialog).not.toHaveBeenCalled();
      expect(harness.dialog).toEqual(options?.dialog);
      expect(harness.page).toEqual(objectPage());
    },
  );

  it.each(pickerCases)(
    "records $picker picker failures on the current object page",
    async ({ run, failureOptions, failureStatus }) => {
      const harness = createHarness(failureOptions());

      await run(harness);

      expect(harness.dialog).toEqual(downloadDialog({ error: failureStatus }));
      expect(harness.page.status).toBe(failureStatus);
    },
  );

  it.each(pickerCases)(
    "suppresses $picker picker results after stale target changes",
    async ({ run }) => {
      const harness = createHarness({ closeStaleDownloadDialog: () => true });

      await run(harness);

      expect(harness.closeStaleDownloadDialog).toHaveBeenCalledWith(source);
      expect(harness.setDialog).not.toHaveBeenCalled();
      expect(harness.dialog).toEqual(downloadDialog());
      expect(harness.page).toEqual(objectPage());
    },
  );

  it("suppresses file picker failures after stale target changes", async () => {
    const harness = createHarness({
      chooseSavePath: vi.fn<ChooseSavePath>(async () => {
        throw new Error("Portal picker unavailable.");
      }),
      closeStaleDownloadDialog: () => true,
    });

    await harness.actions.chooseDownloadFileDestination();

    expect(harness.closeStaleDownloadDialog).toHaveBeenCalledWith(source);
    expect(harness.dialog).toEqual(downloadDialog());
    expect(harness.page).toEqual(objectPage());
  });

  it("does not open pickers when the active dialog is not a download", async () => {
    const harness = createHarness({ dialog: { kind: "none" } });

    await harness.actions.chooseDownloadDestination();
    await harness.actions.chooseDownloadFileDestination();

    expect(harness.chooseDirectory).not.toHaveBeenCalled();
    expect(harness.chooseSavePath).not.toHaveBeenCalled();
    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("does not choose a file destination for prefixes or multi-key selections", async () => {
    const prefixHarness = createHarness({ dialog: downloadDialog({ prefixes: ["configs/"] }) });
    const multiKeyHarness = createHarness({
      dialog: downloadDialog({ keys: ["manifest.json", "extra.json"] }),
    });

    await prefixHarness.actions.chooseDownloadFileDestination();
    await multiKeyHarness.actions.chooseDownloadFileDestination();

    expect(prefixHarness.chooseSavePath).not.toHaveBeenCalled();
    expect(prefixHarness.setDialog).not.toHaveBeenCalled();
    expect(multiKeyHarness.chooseSavePath).not.toHaveBeenCalled();
    expect(multiKeyHarness.setDialog).not.toHaveBeenCalled();
  });
});
