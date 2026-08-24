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

test("continuation paging preserves a constrained large-list viewport and focus", async () => {
  const { app, close } = await launchBuckyE2eApp({ BUCKY_E2E_LARGE_LIST: "paged" });

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 960, height: 640 });
    const objectTable = page.locator('[data-slot="object-table-scroll"]');
    const objectGrid = page.getByRole("grid", { name: "Object list" });
    const browserStatus = page.getByLabel("Browser status");

    await objectGrid.getByText("object-0001.json").click();
    await expect(objectGrid).toBeFocused();

    const anchorScrollTop = await objectTable.evaluate((element) => {
      element.scrollTop = element.scrollHeight - element.clientHeight - 100;
      element.dispatchEvent(new Event("scroll", { bubbles: true }));
      return element.scrollTop;
    });

    await expect(page.getByText("Loading more")).toBeVisible();
    await expect(page.getByRole("button", { name: "Cancel next page load" })).toBeVisible();
    await expect(objectGrid).toHaveAttribute("aria-busy", "true");
    expect(
      await browserStatus.evaluate((element) => element.scrollWidth <= element.clientWidth + 1),
    ).toBe(true);
    await expect(objectGrid).toHaveAttribute("aria-rowcount", String(LARGE_LIST_ROW_COUNT + 1));

    expect(await objectTable.evaluate((element) => element.scrollTop)).toBeGreaterThanOrEqual(
      anchorScrollTop - 2,
    );
    await expect(objectGrid).toBeFocused();
    const activeDescendant = await objectGrid.getAttribute("aria-activedescendant");
    expect(
      await page.evaluate(
        (elementId) => Boolean(elementId && document.getElementById(elementId)),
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
