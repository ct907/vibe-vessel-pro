import { expect, test, type Page } from "@playwright/test";

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("requestfailed", (r) => errors.push(`request failed: ${r.url()}`));
  return errors;
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow, "page scrolls sideways").toBeLessThanOrEqual(0);
}

async function expectInViewport(page: Page, name: string) {
  const buttons = page.locator("button", { hasText: new RegExp(`^${name}$`) });
  await buttons.first().waitFor({ state: "attached", timeout: 5000 }).catch(() => {});
  const count = await buttons.count();
  expect(count, `no "${name}" button on screen`).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const box = await buttons.nth(i).boundingBox();
    if (!box) continue;
    const vp = page.viewportSize()!;
    expect(box.y, `"${name}" is above the screen`).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height, `"${name}" is below the screen`).toBeLessThanOrEqual(vp.height);
  }
}

test("home loads", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("./", { waitUntil: "networkidle" });
  await expect(page.getByRole("button", { name: "Write", exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  expect(errors.filter((e) => !e.includes("interactive-widget"))).toEqual([]);
});

const screens: { name: string; open: (page: Page) => Promise<void> }[] = [
  { name: "Write", open: (p) => p.getByRole("button", { name: "Write", exact: true }).tap() },
  { name: "Explore Chords", open: (p) => p.getByRole("button", { name: "Explore Chords", exact: true }).tap() },
  { name: "Record", open: (p) => p.locator("button", { hasText: /^Record$/ }).filter({ has: p.locator("svg") }).first().tap() },
  { name: "Find Your Range", open: (p) => p.getByRole("button", { name: "Find Your Range", exact: true }).tap() },
];

for (const screen of screens) {
  test(`${screen.name} opens without errors or sideways scroll`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("./", { waitUntil: "networkidle" });
    await screen.open(page);
    await page.waitForTimeout(1500);
    await expectNoHorizontalOverflow(page);
    expect(errors.filter((e) => !e.includes("interactive-widget"))).toEqual([]);
  });
}

test("Jam: Done is on screen", async ({ page }) => {
  await page.goto("./", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Jam", exact: true }).tap();
  await expectInViewport(page, "Done");
});

test("Song settings: Done is on screen, every control can be scrolled to, Done closes it", async ({ page }) => {
  await page.goto("./", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Write", exact: true }).tap();
  await page.getByRole("button", { name: "Song attributes and settings" }).tap();
  await expect(page.getByText("Song settings")).toBeVisible();
  await expectInViewport(page, "Done");

  const last = page.getByRole("button", { name: /(Collapse|Expand) all sections/ });
  await last.scrollIntoViewIfNeeded();
  const box = await last.boundingBox();
  expect(box!.y + box!.height, "last control can't be scrolled into view").toBeLessThanOrEqual(page.viewportSize()!.height);
  await expectInViewport(page, "Done");

  await page.getByRole("button", { name: "Done", exact: true }).tap();
  await expect(page.getByText("Song settings")).toBeHidden();
});
