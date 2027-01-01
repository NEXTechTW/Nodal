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

test("start menu is a project hub with template cards and a close button", async ({ page }) => {
  await page.goto("/");
  const hub = page.locator(".startup-window");
  await expect(hub).toBeVisible();
  await expect(hub.locator(".startup-title")).toHaveText("Start a project");
  await expect(hub.locator(".startup-topbar-label")).toHaveText("Project");
  await expect(hub.locator(".startup-list > li")).toHaveCount(3);
  await expect(hub.locator(".startup-nav-item")).toHaveCount(5);
  await expect(hub.locator(".startup-community .crowdin-panel")).toBeVisible();
  await expect(hub.locator(".startup-art")).toBeVisible();

  await page.getByRole("listitem").filter({ hasText: "Open sample" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("application", { name: /Transit map canvas/ })).toContainText("Harbor Terminus");

  const openHub = async () => {
    await page.getByRole("button", { name: "Window", exact: true }).click();
    await page.getByRole("menuitem", { name: "Show welcome window" }).click();
    await expect(hub).toBeVisible();
  };

  await openHub();
  await page.getByRole("listitem").filter({ hasText: "New map" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("application", { name: /Transit map canvas/ })).not.toContainText("Harbor Terminus");

  await openHub();
  await hub.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("external links open through the desktop shell", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as Window & {
      __TAURI_INTERNALS__?: { invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown> };
      __nodalExternalCalls?: Array<{ cmd: string; args?: Record<string, unknown> }>;
    };
    w.__nodalExternalCalls = [];
    w.__TAURI_INTERNALS__ = {
      invoke: async (cmd, args) => {
        w.__nodalExternalCalls!.push({ cmd, args });
        return undefined;
      },
    };
  });
  await page.goto("/");
  const hub = page.locator(".startup-window");
  await expect(hub).toBeVisible();
  await hub.locator('a[href="https://github.com/NEXTechTW/Nodal"]').click();
  await hub.getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Help", exact: true }).click();
  await page.getByRole("menuitem", { name: "GitHub repository" }).click();

  const calls = await page.evaluate(
    () => (window as unknown as { __nodalExternalCalls?: unknown }).__nodalExternalCalls,
  );
  expect(calls).toEqual([
    { cmd: "open_external", args: { url: "https://github.com/NEXTechTW/Nodal" } },
    { cmd: "open_external", args: { url: "https://github.com/NEXTechTW/Nodal" } },
  ]);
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

test("left panel follows the interface language for map names", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("nodal:uillang", "zh-Hant");
  });
  await page.goto("/");
  const startupFile = page.locator('.startup-window input[type="file"]');
  const aarc = {
    lines: [{ id: 1, pts: [1, 2], name: "橘線", nameSub: "Orange Line", color: "#F28C28" }],
    points: [
      { id: 1, pos: [160, 200], name: "龍潭轉運站", nameS: "Longtan Transfer Station" },
      { id: 2, pos: [360, 200], name: "龍潭", nameS: "Longtan" },
    ],
  };
  await startupFile.setInputFiles({
    name: "orange-line.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(aarc)),
  });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const line = page.locator(".line-item").first();
  await expect(line.locator(".line-name")).toHaveText("橘線");
  await line.click();
  await expect(page.locator(".line-station-name")).toHaveText(["龍潭轉運站", "龍潭"]);
  await page.locator(".line-station-item").first().click();
  await expect(page.locator(".statusbar")).toContainText("車站: 龍潭轉運站");
  await expect(page.locator('g[data-station="1"]')).toContainText("龍潭轉運站");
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

test("multi-station selection supports shift-click, marquee, align and group delete", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto("/");
  await page.getByRole("listitem").filter({ hasText: "Open sample" }).click();

  const station = (id: string) => page.locator(`g[data-station="${id}"]`);
  const center = async (id: string) => {
    const box = await station(id).locator(":scope > circle").first().boundingBox();
    expect(box).not.toBeNull();
    return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
  };

  // Click one station, then Shift-click another to extend the selection.
  const s2 = await center("s2");
  const s4 = await center("s4");
  await page.mouse.click(s2.x, s2.y);
  await page.keyboard.down("Shift");
  await page.mouse.click(s4.x, s4.y);
  await page.keyboard.up("Shift");
  await expect(page.locator(".ctx-toolbar[data-multi-selection='2']")).toBeVisible();
  await expect(page.locator(".station-selection")).toHaveCount(2);

  // Align left moves the rightmost station onto the left edge in one step.
  await page.locator(".ctx-toolbar").getByRole("button", { name: "Left", exact: true }).click();
  await expect
    .poll(async () => Math.abs((await center("s2")).x - (await center("s4")).x))
    .toBeLessThan(1);
  await page.keyboard.press("Control+z");
  await expect
    .poll(async () => Math.abs((await center("s2")).x - (await center("s4")).x))
    .toBeGreaterThan(100);

  // Delete removes the whole selection; Undo brings every station back.
  await page.keyboard.press("Delete");
  await expect(page.locator("g[data-station]")).toHaveCount(6);
  await page.keyboard.press("Control+z");
  await expect(page.locator("g[data-station]")).toHaveCount(8);

  // Drag a marquee on empty canvas to select the first two stations.
  const s1 = await center("s1");
  const s2Now = await center("s2");
  const start = {
    x: Math.min(s1.x, s2Now.x) - 30,
    y: Math.min(s1.y, s2Now.y) - 30,
  };
  const end = {
    x: Math.max(s1.x, s2Now.x) + 30,
    y: Math.max(s1.y, s2Now.y) + 30,
  };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move((start.x + end.x) / 2, (start.y + end.y) / 2, { steps: 5 });
  await expect(page.locator(".selection-marquee")).toBeVisible();
  await page.mouse.move(end.x, end.y, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator(".ctx-toolbar[data-multi-selection='2']")).toBeVisible();
  await expect(page.locator(".station-selection")).toHaveCount(2);
  await expect(page.locator(".selection-marquee")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("distribute spaces selected stations and smart guides snap a drag", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto("/");
  await page.getByRole("listitem").filter({ hasText: "Open sample" }).click();

  const station = (id: string) => page.locator(`g[data-station="${id}"]`);
  const center = async (id: string) => {
    const box = await station(id).locator(":scope > circle").first().boundingBox();
    expect(box).not.toBeNull();
    return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
  };

  // Select s4, s6 and s8, then even out their horizontal spacing.
  const before4 = await center("s4");
  const before6 = await center("s6");
  const before8 = await center("s8");
  await page.mouse.click(before4.x, before4.y);
  await page.keyboard.down("Shift");
  await page.mouse.click(before6.x, before6.y);
  await page.mouse.click(before8.x, before8.y);
  await page.keyboard.up("Shift");
  await page
    .locator(".ctx-toolbar[data-multi-selection='3']")
    .getByRole("button", { name: "Space evenly across", exact: true })
    .click();
  const expected6 = before4.x + (before8.x - before4.x) / 2;
  await expect.poll(async () => (await center("s6")).x).toBeCloseTo(expected6, 0);
  expect(expected6).toBeLessThan(before6.x - 20);
  expect((await center("s4")).x).toBeCloseTo(before4.x, 0);
  expect((await center("s8")).x).toBeCloseTo(before8.x, 0);

  // Turn grid snap off so guides can snap a vertical drag onto s4's row.
  await page.getByRole("navigation", { name: "Tools" }).getByRole("button", { name: /Snap to grid/ }).click();
  await page.keyboard.press("Escape");
  const s2 = await center("s2");
  await page.mouse.move(s2.x, s2.y);
  await page.mouse.down();
  await page.mouse.move(s2.x + 2, before4.y + 2, { steps: 8 });
  await expect(page.locator('.smart-guide-horizontal[data-guide="y"]')).toHaveCount(1);
  await page.mouse.up();
  await expect(page.locator(".smart-guide")).toHaveCount(0);
  await expect.poll(async () => Math.abs((await center("s2")).y - before4.y)).toBeLessThan(1);
  expect(errors).toEqual([]);
});

test("tool dock exposes quick actions, view toggles and map panels", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto("/");
  await page.getByRole("listitem").filter({ hasText: "Open sample" }).click();
  const dock = page.getByRole("navigation", { name: "Tools" });

  // Duplicate is disabled until a station is selected.
  const duplicate = dock.getByRole("button", { name: /Duplicate selection/ });
  await expect(duplicate).toBeDisabled();
  await expect(page.locator("g[data-station]")).toHaveCount(8);

  // Label visibility toggles from the dock and with the L shortcut.
  const s1 = page.locator('g[data-station="s1"]');
  await expect(s1.locator(":scope > text").first()).toBeVisible();
  const labelsButton = dock.getByRole("button", { name: /Show labels/ });
  await expect(labelsButton).toHaveAttribute("aria-pressed", "true");
  await labelsButton.click();
  await expect(labelsButton).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("g[data-station] > text")).toHaveCount(0);
  await page.keyboard.press("l");
  await expect(labelsButton).toHaveAttribute("aria-pressed", "true");
  await expect(s1.locator(":scope > text").first()).toBeVisible();

  // View toggles stay in sync with their state.
  const navigator = dock.getByRole("button", { name: "Show navigator" });
  await navigator.click();
  await expect(page.locator(".mini-map")).toBeVisible();
  await expect(navigator).toHaveAttribute("aria-pressed", "true");
  await navigator.click();
  await expect(page.locator(".mini-map")).toHaveCount(0);

  const bilingual = dock.getByRole("button", { name: "Show bilingual labels" });
  await expect(bilingual).toHaveAttribute("aria-pressed", "true");
  await bilingual.click();
  await expect(bilingual).toHaveAttribute("aria-pressed", "false");
  await bilingual.click();

  const badges = dock.getByRole("button", { name: "Show transfer badges" });
  await badges.click();
  await expect(badges).toHaveAttribute("aria-pressed", "true");
  await badges.click();

  // Quick actions and panel shortcuts.
  await dock.getByRole("button", { name: "Fix label overlaps" }).click();
  await expect(page.getByRole("status")).toContainText("Labels arranged");
  await dock.getByRole("button", { name: "Alignment Tools" }).click();
  await expect(page.locator(".panel-tab").filter({ hasText: "Align" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".panel-section-header").filter({ hasText: "Alignment Tools" })).toHaveAttribute("aria-expanded", "true");
  await dock.getByRole("button", { name: "Map check" }).click();
  await expect(page.locator(".panel-tab").filter({ hasText: "Appearance" })).toHaveAttribute("aria-selected", "true");

  const journey = dock.getByRole("button", { name: /Open journey planner/ });
  await journey.click();
  await expect(page.getByRole("region", { name: "Journey planner" })).toBeVisible();
  await expect(journey).toHaveAttribute("aria-pressed", "true");
  await journey.click();
  await expect(page.getByRole("region", { name: "Journey planner" })).toHaveCount(0);

  await dock.getByRole("button", { name: /Keyboard Shortcuts/ }).click();
  await expect(page.getByRole("dialog", { name: "Keyboard Shortcuts" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Keyboard Shortcuts" })).toHaveCount(0);

  // Duplicating from the dock works once a station is selected.
  const box = await s1.locator(":scope > circle").first().boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await expect(duplicate).toBeEnabled();
  await duplicate.click();
  await expect(page.locator("g[data-station]")).toHaveCount(9);
  expect(errors).toEqual([]);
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

test("start window and editor fit a 320px viewport", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const welcome = page.locator(".startup-window");
  await expect(welcome).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await expect(page.locator(".startup-close")).toBeInViewport();
  await page.getByRole("listitem").filter({ hasText: "New map" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const banner = page.getByRole("banner");
  expect(await banner.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(page.getByRole("button", { name: "Help", exact: true })).toBeInViewport();
  await expect(page.getByRole("button", { name: "Export", exact: true })).toBeInViewport();
});

test("invalid project upload shows a dismissible error above the start window", async ({ page }) => {
  await page.goto("/");
  const startupFile = page.locator('.startup-window input[type="file"]');
  await startupFile.setInputFiles({
    name: "broken.json",
    mimeType: "application/json",
    buffer: Buffer.from("{not json"),
  });
  const alert = page.getByRole("alert");
  await expect(alert).toBeVisible();
  const dismiss = alert.getByRole("button", { name: "Dismiss" });
  await expect(dismiss).toBeVisible();
  await expect(page.locator(".startup-window")).toBeVisible();
  await dismiss.click();
  await expect(alert).toHaveCount(0);
  await expect(page.locator(".startup-window")).toBeVisible();
});

test("keyboard shortcuts dialog traps focus and blocks editor shortcuts", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("listitem").filter({ hasText: "Open sample" }).click();
  const dock = page.getByRole("navigation", { name: "Tools" });
  const labelsButton = dock.getByRole("button", { name: /Show labels/ });
  await expect(labelsButton).toHaveAttribute("aria-pressed", "true");
  const openButton = dock.getByRole("button", { name: /Keyboard Shortcuts/ });
  await openButton.focus();
  await page.keyboard.press("Enter");
  const modal = page.getByRole("dialog", { name: "Keyboard Shortcuts" });
  await expect(modal).toBeVisible();
  const close = modal.getByRole("button", { name: "Close shortcuts" });
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(modal.getByRole("button", { name: "Done" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("l");
  await expect(labelsButton).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);
  await expect(openButton).toBeFocused();
});

test("quick swatch creates and colors a line when none is active", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("listitem").filter({ hasText: "New map" }).click();
  await expect(page.locator(".line-item")).toHaveCount(0);
  const swatch = page.locator(".swatch-palette .swatch-chip").first();
  await expect(swatch).toHaveAttribute("title", "London Bakerloo (#B36305)");
  await swatch.click();
  await expect(page.locator(".line-item")).toHaveCount(1);
  await expect(page.locator(".line-item .line-name")).toHaveText("London Bakerloo");
  await expect(page.locator(".line-item .line-swatch")).toHaveCSS("background-color", "rgb(179, 99, 5)");
});

test("alignment needs two stations, tracking accepts decimals and templates upload by keyboard", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("listitem").filter({ hasText: "Open sample" }).click();
  const station = page.locator('g[data-station="s1"]');
  const marker = await station.locator(":scope > circle").first().boundingBox();
  expect(marker).not.toBeNull();
  await page.mouse.click(marker!.x + marker!.width / 2, marker!.y + marker!.height / 2);
  await page.locator(".panel-tab").filter({ hasText: "Align" }).click();
  await expect(page.locator(".align-button-grid").getByRole("button").first()).toBeDisabled();
  await expect(page.locator(".align-distribute-grid").getByRole("button").first()).toBeDisabled();

  const firstLine = page.locator(".line-item").first();
  await firstLine.focus();
  await page.keyboard.press("Enter");
  await expect(firstLine).toHaveAttribute("aria-expanded", "true");

  await page.locator(".panel-tab").filter({ hasText: "Appearance" }).click();
  const tracking = page.getByRole("spinbutton", { name: "Tracking", exact: true });
  await tracking.fill("-1.5");
  await tracking.press("Enter");
  await expect(tracking).toHaveValue("-1.5");

  await page.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>('.right-panel input[type="file"]');
    const holder = window as unknown as { __templateClicks?: number };
    holder.__templateClicks = 0;
    input?.addEventListener("click", () => {
      holder.__templateClicks = (holder.__templateClicks ?? 0) + 1;
    });
  });
  const upload = page.getByRole("button", { name: /Upload template/ });
  await upload.focus();
  await expect(upload).toBeFocused();
  await page.keyboard.press("Enter");
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __templateClicks?: number }).__templateClicks))
    .toBe(1);
  const templateFile = page.locator('.right-panel input[type="file"]');
  await templateFile.setInputFiles({
    name: "print.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ name: "Print", style: { background: "#FAFAFA", fontSize: 18 } })),
  });
  await expect(page.locator('input[type="text"][aria-label="Background"]')).toHaveValue("#FAFAFA");
});

test("label text edits the active language and background keeps the text color", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("listitem").filter({ hasText: "Open sample" }).click();
  const primary = page.getByRole("combobox", { name: "Primary Language", exact: true });
  await page.locator(".panel-tab").filter({ hasText: "Appearance" }).click();
  await primary.selectOption("zh-TW");

  await page.keyboard.press("t");
  const canvas = page.getByRole("application", { name: /Transit map canvas/ });
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x + 160, box!.y + 200);
  const textarea = page.locator("#nodal-label-text-input");
  await expect(textarea).toBeVisible();
  await textarea.fill("備註");

  await page.locator(".panel-tab").filter({ hasText: "Appearance" }).click();
  await primary.selectOption("en");
  await page.locator(".panel-tab").filter({ hasText: "Properties" }).click();
  await expect(textarea).toHaveValue("New text");
  await page.locator(".panel-tab").filter({ hasText: "Appearance" }).click();
  await primary.selectOption("zh-TW");
  await page.locator(".panel-tab").filter({ hasText: "Properties" }).click();
  await expect(textarea).toHaveValue("備註");

  const textColor = page.locator('input[type="text"][aria-label="Text color"]');
  await textColor.fill("#123456");
  await textColor.press("Enter");
  const canvasLabel = page.locator("svg.canvas-svg text").filter({ hasText: "備註" });
  await expect(canvasLabel).toHaveAttribute("fill", "#123456");
  await page.locator(".panel-section-header").filter({ hasText: "Background Box" }).click();
  await page.getByLabel("Enable background pill / box").check();
  await expect(textColor).toHaveValue("#123456");
  await expect(canvasLabel).toHaveAttribute("fill", "#123456");
});
