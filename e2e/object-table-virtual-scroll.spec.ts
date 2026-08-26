import { expect, test, type Locator } from "@playwright/test";
import { launchBuckyE2eApp } from "./electronApp.js";

test.setTimeout(60_000);

const LARGE_LIST_ROW_COUNT = 2_000;
const MAX_RENDERED_ROWS = 120;

test("virtualized object table scrolls a large mock listing without React flushSync warnings", async () => {
  const { app, close } = await launchBuckyE2eApp({ BUCKY_E2E_LARGE_LIST: "1" });

  try {
    const page = await app.firstWindow();
    const consoleMessages: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "warning" || message.type() === "error") {
        consoleMessages.push(message.text());
      }
    });

    await page.setViewportSize({ width: 1580, height: 1045 });
    await expect(page).toHaveTitle("Bucky");
    const objectTable = page.locator(".object-table");
    const objectGrid = page.getByRole("grid", { name: "Object list" });
    await expect(objectTable).toBeVisible();
    await expect(objectGrid).toHaveAttribute("aria-rowcount", String(LARGE_LIST_ROW_COUNT + 1));
    await expect(objectGrid.getByText("object-0001.json")).toBeVisible();
    await expect(page.getByText("2,000 items")).toBeVisible();

    let metrics = await objectTableMetrics(objectTable);
    expect(metrics.renderedRows).toBeGreaterThan(8);
    expect(metrics.renderedRows).toBeLessThan(MAX_RENDERED_ROWS);
    expect(metrics.firstIndex).toBe(0);
    expect(metrics.lastIndex).toBeLessThan(MAX_RENDERED_ROWS);
    expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight * 10);

    await objectTable.evaluate((element) => {
      element.scrollTop = Math.floor(element.scrollHeight / 2);
      element.dispatchEvent(new Event("scroll", { bubbles: true }));
    });

    await expect
      .poll(async () => (await objectTableMetrics(objectTable)).firstIndex)
      .toBeGreaterThan(500);
    metrics = await objectTableMetrics(objectTable);
    expect(metrics.renderedRows).toBeGreaterThan(8);
    expect(metrics.renderedRows).toBeLessThan(MAX_RENDERED_ROWS);
    expect(metrics.lastIndex).toBeLessThan(LARGE_LIST_ROW_COUNT);
    expect(metrics.paddingRows).toBeGreaterThanOrEqual(1);
    expect(metrics.scrollTop).toBeGreaterThan(0);

    expect(consoleMessages.filter(isFlushSyncWarning)).toEqual([]);
  } finally {
    await close();
  }
});

test("virtualized keyboard navigation keeps one grid focus and mounts every long-jump target", async () => {
  const { app, close } = await launchBuckyE2eApp({ BUCKY_E2E_LARGE_LIST: "1" });

  try {
    const page = await app.firstWindow();
    const objectGrid = page.getByRole("grid", { name: "Object list" });
    const objectTable = page.locator('[data-slot="object-table-scroll"]');
    await page.setViewportSize({ width: 960, height: 640 });
    await expect(objectGrid).toHaveAttribute("aria-rowcount", String(LARGE_LIST_ROW_COUNT + 1));

    await objectGrid.evaluate((grid) => grid.focus({ preventScroll: true }));
    await expectFocusedGridWithMountedDescendant(objectGrid);
    await expect(objectGrid.locator("tbody [tabindex]")).toHaveCount(0);

    await page.keyboard.press("ArrowDown");
    await expectActiveRow(objectGrid, "object-0002.json");

    await page.keyboard.press("End");
    await expectActiveRow(objectGrid, "object-2000.json");

    await page.keyboard.press("Home");
    await expectActiveRow(objectGrid, "object-0001.json");

    const activeBeforeResize = await objectGrid.getAttribute("aria-activedescendant");
    await page.setViewportSize({ width: 1580, height: 1045 });
    await page.keyboard.press("PageDown");
    const activeAfterPageDown = await expectFocusedGridWithMountedDescendant(objectGrid);
    expect(activeAfterPageDown).not.toBe(activeBeforeResize);

    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    const wideActiveCell = await expectFocusedGridWithMountedDescendant(objectGrid);
    expect(wideActiveCell).toMatch(/-cell-4$/u);

    await page.setViewportSize({ width: 460, height: 640 });
    const constrainedActiveCell = await expectFocusedGridWithMountedDescendant(objectGrid);
    expect(constrainedActiveCell).toBe(wideActiveCell.replace(/-cell-4$/u, "-cell-1"));
    await page.keyboard.press("PageUp");
    await expectFocusedGridWithMountedDescendant(objectGrid);
    await page.keyboard.press("Home");
    await expectActiveRow(objectGrid, "object-0001.json");

    const manualScrollTop = await objectTable.evaluate((element) => {
      element.dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaY: 120 }));
      element.scrollTop += 120;
      element.dispatchEvent(new Event("scroll", { bubbles: true }));
      return element.scrollTop;
    });
    await page.waitForTimeout(100);
    expect(await objectTable.evaluate((element) => element.scrollTop)).toBe(manualScrollTop);
    await expect(objectGrid).not.toHaveAttribute("aria-activedescendant");
    await page.keyboard.press("Home");
    await expectActiveRow(objectGrid, "object-0001.json");
  } finally {
    await close();
  }
});

test("continuation paging preserves a constrained large-list viewport and focus", async () => {
  const { app, close } = await launchBuckyE2eApp({ BUCKY_E2E_LARGE_LIST: "paged" });

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 960, height: 640 });
    const objectTable = page.locator('[data-slot="object-table-scroll"]');
    const objectGrid = page.getByRole("grid", { name: "Object list" });

    await objectGrid.getByText("object-0001.json").click();
    await expect(objectGrid).toBeFocused();

    const anchorScrollTop = await objectTable.evaluate((element) => {
      element.scrollTop = element.scrollHeight - element.clientHeight - 100;
      element.dispatchEvent(new Event("scroll", { bubbles: true }));
      return element.scrollTop;
    });

    const continuation = page.locator("[data-object-table-continuation]");
    await expect(continuation).toContainText("Loading more objects");
    await expect(objectGrid).toHaveAttribute("aria-busy", "true");
    await expect(objectGrid).toHaveAttribute("aria-rowcount", String(LARGE_LIST_ROW_COUNT + 1));
    await expect(continuation).toHaveCount(0);

    expect(await objectTable.evaluate((element) => element.scrollTop)).toBeGreaterThanOrEqual(
      anchorScrollTop - 2,
    );
    await expect(objectGrid).toBeFocused();
    const activeDescendant = await objectGrid.getAttribute("aria-activedescendant");
    expect(
      await page.evaluate(
        (elementId) => !elementId || Boolean(document.getElementById(elementId)),
        activeDescendant,
      ),
    ).toBe(true);
  } finally {
    await close();
  }
});

async function objectTableMetrics(objectTable: Locator): Promise<{
  clientHeight: number;
  firstIndex: number;
  lastIndex: number;
  paddingRows: number;
  renderedRows: number;
  scrollHeight: number;
  scrollTop: number;
}> {
  return objectTable.evaluate((element) => {
    const rows = Array.from(element.querySelectorAll<HTMLTableRowElement>("tbody tr[data-index]"));
    const indexes = rows.map((row) => Number(row.dataset.index ?? "-1"));
    return {
      clientHeight: element.clientHeight,
      firstIndex: indexes.length > 0 ? Math.min(...indexes) : -1,
      lastIndex: indexes.length > 0 ? Math.max(...indexes) : -1,
      paddingRows: element.querySelectorAll(".virtual-padding-row").length,
      renderedRows: rows.length,
      scrollHeight: element.scrollHeight,
      scrollTop: element.scrollTop,
    };
  });
}

function isFlushSyncWarning(message: string): boolean {
  return /flushSync|React cannot flush|Cannot flush updates when React is already rendering/iu.test(
    message,
  );
}

async function expectActiveRow(objectGrid: Locator, name: string): Promise<void> {
  const rowHeader = objectGrid.getByRole("rowheader", { name });
  await expect(rowHeader).toBeAttached();
  await expect
    .poll(async () => objectGrid.getAttribute("aria-activedescendant"))
    .toBe(await rowHeader.getAttribute("id"));
  await expectFocusedGridWithMountedDescendant(objectGrid);
}

async function expectFocusedGridWithMountedDescendant(objectGrid: Locator): Promise<string> {
  await expect(objectGrid).toBeFocused();
  await expect(objectGrid.locator("tbody [tabindex]")).toHaveCount(0);
  await expect
    .poll(async () =>
      objectGrid.evaluate((grid) => {
        const activeDescendant = grid.getAttribute("aria-activedescendant");
        const activeCell = activeDescendant ? document.getElementById(activeDescendant) : null;
        const scrollContainer = grid.closest('[data-slot="object-table-scroll"]');
        const sortSurface = scrollContainer?.firstElementChild;
        if (!activeCell || !scrollContainer || !sortSurface) {
          return null;
        }
        const style = getComputedStyle(activeCell);
        const cellRect = activeCell.getBoundingClientRect();
        const scrollRect = scrollContainer.getBoundingClientRect();
        const dataViewportTop = Math.max(
          scrollRect.top,
          sortSurface.getBoundingClientRect().bottom,
        );
        return style.display !== "none" &&
          style.visibility !== "hidden" &&
          cellRect.top >= dataViewportTop - 1 &&
          cellRect.bottom <= scrollRect.bottom + 1
          ? activeDescendant
          : null;
      }),
    )
    .not.toBeNull();
  return (await objectGrid.getAttribute("aria-activedescendant"))!;
}
