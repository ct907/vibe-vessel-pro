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

test("Jam: Close is on screen", async ({ page }) => {
  await page.goto("./", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Jam", exact: true }).tap();
  await expectInViewport(page, "Close");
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

test("Add Chords rolodex: the chord follows the wheels, Add keeps it, Close drops an unconfirmed one", async ({ page }) => {
  await page.goto("./", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Write", exact: true }).tap();
  await page.locator("[data-chord-row]").first().tap();
  const row = page.locator("[data-chord-row]").first();
  const root = page.getByRole("spinbutton", { name: "Root" });
  const ext = page.getByRole("spinbutton", { name: "Ext" });

  await expect(row).not.toContainText("C#");
  await root.focus();
  await page.keyboard.press("ArrowDown");
  await expect(row).toContainText("C#");
  await ext.focus();
  await page.keyboard.press("ArrowDown");
  await expect(row).toContainText("C#6");
  await expectInViewport(page, "Close");

  await page.getByRole("button", { name: /^Add C#6$/ }).tap();
  await root.focus();
  await page.keyboard.press("ArrowDown");
  await expect(row).toContainText("D6");
  await expect(row).toContainText("C#6");

  await page.getByRole("button", { name: "Close", exact: true }).tap();
  await expect(row).toContainText("C#6");
  await expect(row).not.toContainText("D6");
});

test("Add Chords: adding a chord keeps the nav hidden and the page where it was", async ({ page }) => {
  await page.goto("./", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Write", exact: true }).tap();
  await page.evaluate(() => {
    const pad = document.createElement("div");
    pad.style.height = "2500px";
    document.body.appendChild(pad);
  });
  await page.locator("[data-chord-row]").first().tap();
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const top = document.querySelector("[data-chord-row]")!.getBoundingClientRect().top;
    window.scrollTo(0, window.scrollY + top - 50);
  });
  const header = page.locator("[data-app-header]");
  await expect(header).toHaveCSS("transform", /matrix.*-\d/);
  const before = await page.evaluate(() => window.scrollY);

  await page.getByPlaceholder(/Type A Chord/).fill("G");
  await page.waitForTimeout(500);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(800);

  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  await expect(header).toHaveCSS("transform", /matrix.*-\d/);
});
