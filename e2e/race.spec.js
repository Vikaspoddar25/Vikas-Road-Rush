import { test, expect } from "@playwright/test";
test("independent drivers agree on final standings", async ({ browser }) => {
  test.setTimeout(220000);
  const a = await browser.newPage(),
    b = await browser.newPage({ viewport: { width: 390, height: 844 } });
  for (const [page, name] of [
    [a, "Nova"],
    [b, "Comet"],
  ]) {
    page.on("pageerror", console.error);

    page.on("websocket", (socket) => {
      console.log(name, socket.url());
    });
    if (process.env.HOSTED_URL)
      page.once("websocket", (socket) =>
        expect(socket.url()).toEqual(
          "wss://vikas-road-rush-production.up.railway.app/ws",
        ),
      );
    page.on("console", (m) => {
      if (m.type() === "error") console.log(m.text());
    });
    await page.goto("/");
    await page.waitForSelector("#audio svg");
    await page.screenshot({ path: "shots/" + name + ".jpg" });
    await page.click("#settings");
    await page.fill("#driver", name);
    await page.selectOption("#quality", "Low");
    await page.click("#apply");
    await page.click("#private");
  }
  if (process.env.HOSTED_URL) {
    const check = await a.request.get(
      "https://vikas-road-rush-production.up.railway.app/api/health",
    );
    expect((await check.json()).ok).toBe(true);
  }
  await a.click("#create");
  await b.fill("#invite", await a.innerText("article strong"));
  await b.click("#join");
  await a.click("#start");
  for (const p of [a, b]) {
    await p.waitForSelector("canvas");
    if (p === a) {
      await p.keyboard.down("w");
      await p.keyboard.down("f");
    } else {
      const gas = await p.locator('[data-key="1"]').boundingBox();
      await p.mouse.move(gas.x + 20, gas.y + 20);
      await p.mouse.down();
    }
  }
  await a.waitForTimeout(7000);
  await a.screenshot({ path: "shots/race.jpg" });
  for (const p of [a, b]) {
    await expect(p.locator("h2")).toHaveText("Race results", {
      timeout: 125000,
    });
    await expect(p.locator("article")).not.toContainText("DNF");
  }
  await b.mouse.up();
  await a.keyboard.up("w");
  await a.keyboard.up("f");
  const results = (p) => p.locator("article .row span").allTextContents();
  expect(await results(a)).toHaveLength(2);
  expect(await results(a)).toEqual(await results(b));
  console.log(await results(a));
  if (process.env.SITES_TEST === "worker") return;
  const winner = (
    await a.locator("article .row").first().textContent()
  ).includes("Nova")
    ? a
    : b;
  const name = winner === a ? "Nova" : "Comet";
  const best = (await results(a))[0];
  for (const p of [a, b]) {
    console.log("Returning to leaderboard", p === a ? "desktop" : "mobile");
    await p.click("#back");
    await p.click("#records");
    await p.waitForSelector("#course");
    await p.selectOption("#sort", { label: "Most wins" });
    await expect(p.locator("#sort")).toHaveValue("Most wins", {
      timeout: 15000,
    });
    await expect(p.locator(".mine")).toContainText(p === a ? "Nova" : "Comet");
  }
  await winner.screenshot({ path: "shots/board.jpg" });
  console.log("Recovering winner on fresh device");
  await winner.click("[data-tab=Sync]");
  await winner.click("#reveal");
  const key = await winner.inputValue("#myKey");
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await phone.goto("/");
  await phone.waitForSelector("#audio svg");
  await phone.click("#records");
  await phone.click("[data-tab=Sync]");
  await phone.fill("#restoreKey", key);
  await phone.click("#restore");
  await expect(phone.locator("#profileName")).toHaveText(name, {
    timeout: 15000,
  });
  await expect(phone.locator(".stats strong").nth(1)).toHaveText("1");
  await expect(phone.locator("#panel")).toContainText(best);
  await phone.screenshot({ path: "shots/restored.jpg" });
  await phone.reload();
  await phone.waitForSelector("#audio svg");
  await phone.click("#records");
  await phone.click("[data-tab=History]");
  await expect(phone.locator(".result")).toContainText("WIN", {
    timeout: 15000,
  });
  await expect(phone.locator(".result")).toContainText(best);
  console.log(
    "Profile recovered on mobile with matching win, history and best",
    best,
  );
  for (const p of [a, b]) {
    await p.click("[data-tab=Sync]");
    p.once("dialog", (d) => d.accept());
    await p.click("#erase");
    await expect(p.locator("#notice")).toContainText("Profile deleted", {
      timeout: 10000,
    });
  }
});
