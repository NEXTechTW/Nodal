import { expect, test } from "@playwright/test";

test("editor boots with tools dock and canvas", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Tools" })).toBeVisible();
  await expect(page.getByRole("application", { name: /Transit map canvas/ })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Transit map editor" })).toBeVisible();
  await expect(page.locator(".startup-art")).toBeVisible();
});

test("panel tabs keep labels on one line", async ({ page }) => {
  await page.goto("/");
  const labels = page.locator(".panel-tab-label");
  await expect(labels).toHaveCount(5);
  // Measure with the real webfonts, not the fallback font: on slow networks
  // (CI) the fallback font is wider and can report false clipping.
  await page.evaluate(async () => {
    await Promise.all([document.fonts.load('600 11px Inter'), document.fonts.ready]);
  });
  await expect
    .poll(() =>
      labels.evaluateAll((els) =>
        els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent),
      ),
    )
    .toEqual([]);
});

test("loading the example shows stations without console errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto("/");
  await page.getByRole("listitem").filter({ hasText: "Open sample" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("application", { name: /Transit map canvas/ })).toContainText("Harbor Terminus");
  expect(errors).toEqual([]);
});

test("welcome and editor fit a narrow viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const welcome = page.locator(".startup-window");
  await expect(welcome).toBeVisible();
  expect(await welcome.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.getByRole("listitem").filter({ hasText: "New map" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const toolbar = page.getByRole("banner");
  expect(await toolbar.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(page.getByRole("button", { name: "Export", exact: true })).toBeInViewport();
});

test("station symbol and anchor controls update the selected marker", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("listitem").filter({ hasText: "Open sample" }).click();
  const station = page.locator("g[data-station]").first();
  const marker = await station.locator(":scope > circle").first().boundingBox();
  expect(marker).not.toBeNull();
  await page.mouse.click(marker!.x + marker!.width / 2, marker!.y + marker!.height / 2);
  const symbols = page.locator(".station-symbol-btn");
  await expect(symbols).toHaveCount(3);
  await symbols.nth(2).click();
  await expect(symbols.nth(2)).toHaveAttribute("aria-pressed", "true");
  await expect(station.locator(":scope > rect")).toHaveCount(1);
  await expect(station.locator(".station-selection > rect")).toHaveCount(5);
  await symbols.nth(1).click();
  await expect(symbols.nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(station.locator(":scope > rect")).toHaveCount(0);
  const anchors = page.locator(".anchor-grid .anchor-btn");
  await expect(anchors).toHaveCount(8);
  await anchors.last().click();
  await expect(anchors.last()).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("spinbutton", { name: "Nudge X", exact: true }).fill("12");
  await expect(page.getByRole("spinbutton", { name: "Nudge X", exact: true })).toHaveValue("12");
});

test("custom station marks can be authored, reused and edited", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("listitem").filter({ hasText: "Open sample" }).click();
  const station = page.locator("g[data-station]").first();
  const box = await station.locator(":scope > circle").first().boundingBox();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.getByRole("button", { name: "Create station mark", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Station Mark Editor" });
  await expect(editor).toBeVisible();
  await editor.getByLabel("Mark name", { exact: true }).fill("Twin ring");
  await editor.getByRole("button", { name: "Circle", exact: true }).click();
  await editor.getByLabel("Layer width", { exact: true }).fill("12");
  await editor.getByLabel("Layer height", { exact: true }).fill("12");
  await editor.getByRole("button", { name: "Save & Apply", exact: true }).click();
  await expect(editor).not.toBeVisible();
  await expect(station.locator(".station-custom-artwork ellipse")).toHaveCount(2);
  await page.getByRole("button", { name: "Edit selected mark", exact: true }).click();
  await expect(editor.getByLabel("Mark name", { exact: true })).toHaveValue("Twin ring");
  await editor.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.locator(".station-symbols .station-symbol-btn").first().click();
  await expect(station.locator(".station-custom-artwork")).toHaveCount(0);
  await page.getByRole("button", { name: "Twin ring", exact: true }).click();
  await expect(station.locator(".station-custom-artwork ellipse")).toHaveCount(2);
});

test("SVG station marks import safely and apply to the canvas", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("listitem").filter({ hasText: "Open sample" }).click();
  const station = page.locator("g[data-station]").first();
  const box = await station.locator(":scope > circle").first().boundingBox();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.getByRole("button", { name: "Create station mark", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Station Mark Editor" });
  const upload = editor.getByLabel("Import SVG mark");
  await upload.setInputFiles({ name: "unsafe.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><script>alert(1)</script></svg>') });
  await expect(editor.getByRole("alert")).toBeVisible();
  await upload.setInputFiles({ name: "Diamond.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><g transform="translate(20 20)"><path d="M0 -15L15 0 0 15 -15 0Z" fill="white" stroke="currentColor" stroke-width="3" /></g></svg>') });
  await expect(editor.getByRole("alert")).toHaveCount(0);
  await expect(editor.getByLabel("Mark name", { exact: true })).toHaveValue("Diamond");
  await editor.getByRole("button", { name: "Save & Apply", exact: true }).click();
  await expect(station.locator(".station-custom-artwork path")).toHaveCount(1);
});

test("journey planner previews a route and highlights it on the canvas", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("listitem").filter({ hasText: "Open sample" }).click();
  await page.keyboard.press("j");
  const planner = page.getByRole("region", { name: "Journey planner" });
  await expect(planner).toBeVisible();
  await planner.getByLabel("From", { exact: true }).selectOption("s1");
  await planner.getByLabel("To", { exact: true }).selectOption("s8");
  await expect(planner.locator(".journey-leg")).toHaveCount(2);
  await expect(planner).toContainText("Harbor Line");
  await expect(planner).toContainText(/Garden Line|North Loop/);
  await expect(planner).toContainText("Museum");
  await expect(planner.locator(".journey-stat strong")).toHaveText(["4", "1", "0"]);
  await expect(page.locator(".journey-overlay")).toBeVisible();
  await expect(page.locator(".journey-endpoint-start")).toBeVisible();
  await expect(page.locator(".journey-endpoint-end")).toBeVisible();
  await expect(page.locator(".line-dimmed")).toHaveCount(1);

  await planner.getByRole("button", { name: "Swap start and end" }).click();
  await expect(planner.getByLabel("From", { exact: true })).toHaveValue("s8");
  await expect(planner.getByLabel("To", { exact: true })).toHaveValue("s1");

  await planner.getByRole("button", { name: "Close planner" }).click();
  await expect(planner).toHaveCount(0);
  await expect(page.locator(".journey-overlay")).toHaveCount(0);
  await expect(page.locator(".line-dimmed")).toHaveCount(0);
});

test("map check reports a clean sample and focuses a new orphan station", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("listitem").filter({ hasText: "Open sample" }).click();
  await page.locator(".panel-tab").filter({ hasText: "Appearance" }).click();
  await expect(page.locator(".check-grid")).toContainText("Stations");
  await expect(page.locator(".check-grid")).toContainText("Route length");
  await expect(page.locator("[data-check-clear]")).toContainText("No issues found.");
  await expect(page.locator(".check-issue")).toHaveCount(0);
  await expect(page.locator(".statusbar-check")).toHaveCount(0);

  await page.keyboard.press("a");
  const canvas = page.getByRole("application", { name: /Transit map canvas/ });
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x + 60, box!.y + 60);
  await expect(page.locator(".statusbar-check")).toHaveAttribute("data-check-issues", "1");
  await expect(page.locator('[data-check="orphans"]')).toContainText("Stations without a line");
  await expect(page.locator("[data-check-clear]")).toHaveCount(0);

  await page.locator('[data-check="orphans"]').click();
  await expect(page.locator(".panel-tab").filter({ hasText: "Properties" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".station-symbol-btn").first()).toBeVisible();
});

test("animated SVG export downloads a self-contained motion file", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("listitem").filter({ hasText: "Open sample" }).click();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const menu = page.getByRole("menu", { name: "Export menu" });
  const item = menu.getByRole("button", { name: /Export animated SVG/ });
  await expect(item).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent("download"), item.click()]);
  expect(download.suggestedFilename()).toContain("-animated.svg");
  const stream = await download.createReadStream();
  expect(stream).not.toBeNull();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  const svg = Buffer.concat(chunks).toString("utf8");
  expect(svg).toContain("<style>");
  expect(svg).toContain("prefers-reduced-motion:reduce");
  expect(svg).toContain('class="nd-line"');
  expect(svg).toContain('class="nd-station"');
});
