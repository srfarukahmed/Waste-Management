import { chromium } from "playwright";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import assert from "node:assert/strict";
export async function run(legacyId: string) {
  const port = Number(process.env.TEST_WEB_PORT || 3000);
  const next = createRequire(import.meta.url)(
    "../../frontend/node_modules/next",
  );
  const app = next({
    dev: false,
    dir: "../frontend",
    hostname: "localhost",
    port,
  });
  await app.prepare();
  const server = createServer(app.getRequestHandler()).listen(port);
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const page = await browser.newPage();
    page.on("response", (r) => {
      if (r.status() >= 400) console.log(r.status(), r.url());
    });
    page.on("pageerror", (e) => console.error(e.message));
    page.setDefaultTimeout(8000);
    const go = async (path: string) => {
      await page.goto("http://localhost:" + port + path);
      await page.waitForSelector("h2");
      if (await page.getByText("Unable to load").count())
        throw Error(await page.locator("body").innerText());
    };
    const checkWidth = async () => {
      await page
        .waitForFunction(
          () => document.documentElement.scrollWidth <= innerWidth,
          undefined,
          { timeout: 2000 },
        )
        .catch(async () => {
          console.log(
            page.url(),
            await page.evaluate(() =>
              Array.from(document.querySelectorAll("*"))
                .filter(
                  (el) => el.getBoundingClientRect().right > innerWidth + 1,
                )
                .slice(0, 8)
                .map((el) => el.outerHTML.slice(0, 80)),
            ),
          );
          assert.fail("Layout overflow");
        });
    };
    const fits = async () => {
      const original = page.viewportSize()!;
      for (const width of [360, 768, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        await checkWidth();
      }
      await page.setViewportSize(original);
    };
    await go("/");
    await page
      .locator("img.cover")
      .first()
      .evaluate((img: HTMLImageElement) => img.decode());
    assert.match(await page.title(), /^ReLoop /);
    assert.equal(await page.locator("header .brand").innerText(), "ReLoop");
    assert.equal(await page.locator("footer .brand").innerText(), "ReLoop");
    const footer = page.locator("footer");
    const email =
      process.env.NEXT_PUBLIC_CONTACT_EMAIL || "srfarukahmed@gmail.com";
    const phone = process.env.NEXT_PUBLIC_CONTACT_PHONE || "01759242434";
    assert.equal(
      await footer.getByText(email, { exact: true }).getAttribute("href"),
      "mailto:" + email,
    );
    const dial =
      phone === "01759242434"
        ? "+8801759242434"
        : phone.replace(/[^+0-9]/g, "").replace(/^01(\d{9})$/, "+8801$1");
    assert.equal(
      await footer
        .getByText(dial.replace(/^\+8801/, "+88 01"), { exact: true })
        .getAttribute("href"),
      "tel:" + dial,
    );
    assert.equal(await footer.locator(".socialRow a svg").count(), 3);
    await page.screenshot({ path: "../home.png", animations: "disabled" });
    assert.equal(await page.locator(".faqs details").count(), 10);
    await page.getByLabel("Pause categories").click();
    assert.equal(
      await page
        .locator(".belt")
        .evaluate((el) => getComputedStyle(el).animationPlayState),
      "paused",
    );
    await page.getByLabel("Play categories").click();
    await page.evaluate(() => scrollTo(0, 0));
    const toggleTheme = page.getByLabel("Toggle light and dark theme");
    await toggleTheme.click();
    const theme = await page.locator("html").getAttribute("data-theme");
    let catalogCalls = 0;
    page.on("request", (req) => {
      if (req.url().endsWith("/api/catalog")) catalogCalls++;
    });
    await page.reload();
    await page.waitForSelector(".intro");
    assert.equal(await page.locator("html").getAttribute("data-theme"), theme);
    assert.equal(catalogCalls, 0);
    await page.screenshot({ path: "../night.png", animations: "disabled" });
    await toggleTheme.click();
    await fits();
    const estimate = page.locator("#estimate");
    const before = await estimate.locator("output").innerText();
    await estimate.locator("input").fill("9");
    assert.notEqual(await estimate.locator("output").innerText(), before);
    await page.context().grantPermissions(["geolocation"], {
      origin: "http://localhost:" + port,
    });
    await page
      .context()
      .setGeolocation({ latitude: 23.7465, longitude: 90.376 });
    await page.getByRole("button", { name: "Use my location" }).click();
    await page.locator('[aria-label="Your approximate location"]').waitFor();
    await page.getByRole("button", { name: "Show area centre" }).click();
    // Simulate a denial separately from the previously granted browser permission.
    await page.evaluate(() => {
      Object.defineProperty(navigator.geolocation, "getCurrentPosition", {
        value(_success: unknown, deny: PositionErrorCallback) {
          deny({ code: 1 } as GeolocationPositionError);
        },
      });
    });
    await page.getByRole("button", { name: "Use my location" }).click();
    await page.getByText(/Location permission denied/).waitFor();
    await page.locator(".areaPicker button").first().click();
    assert.equal(await page.getByText(/Location permission denied/).count(), 0);
    await page.context().clearPermissions();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: "../mobilehome.png" });
    for (const width of [390, 768, 1280]) {
      await page.setViewportSize({ width, height: 850 });
      await checkWidth();
    }
    for (const route of [
      "/about",
      "/services",
      "/waste-categories",
      "/privacy",
      "/terms",
      "/register",
      "/missing",
      "/404",
      "/401",
      "/403",
      "/500",
    ]) {
      await go(route);
      const heading = (
        {
          "/missing": "404 · Page not found",
          "/404": "404 · Page not found",
          "/500": "500 · Service unavailable",
          "/403": "Access denied",
          "/401": "Unauthorized",
        } as Record<string, string>
      )[route];
      if (heading)
        await page
          .getByRole("heading", { name: heading, exact: true })
          .waitFor();
      for (const width of [390, 768, 1280]) {
        await page.setViewportSize({ width, height: 850 });
        await checkWidth();
      }
    }
    await go("/");
    await page
      .getByRole("button", { name: "Toggle recycling assistant" })
      .click();
    await page.getByText("ReLoop Guide", { exact: true }).waitFor();
    const options = page.getByRole("button", {
      name: /Gemini & quick questions/,
    });
    const panel = page.locator("#chat-options");
    assert.equal(await panel.isVisible(), false);
    for (const width of [320, 375, 768, 1280]) {
      await page.setViewportSize({ width, height: width < 500 ? 640 : 850 });
      const compact = await page.locator(".assistantWindow").boundingBox();
      await options.click();
      assert.ok(await panel.isVisible());
      assert.ok(
        (await page.locator(".assistantWindow").boundingBox())!.height >
          compact!.height,
      );
      await checkWidth();
      assert.ok(
        await page
          .locator(".assistantWindow")
          .evaluate(
            (el) =>
              el.scrollWidth <= el.clientWidth &&
              el.getBoundingClientRect().top >= 0,
          ),
      );
      await options.click();
      assert.equal(await panel.isVisible(), false);
    }
    await options.press("Enter");
    await page.getByRole("checkbox", { name: /18.*Gemini/ }).check();
    await page.fill('input[name="text"]', "Paper");
    await options.click();
    assert.equal(
      await page.locator('input[name="text"]').inputValue(),
      "Paper",
    );
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await page.getByText("Keep paper dry.").waitFor();
    await page.getByText("Gemini AI", { exact: true }).waitFor();
    await options.click();
    assert.ok(
      await page.getByRole("checkbox", { name: /18.*Gemini/ }).isChecked(),
    );
    await page.getByRole("checkbox", { name: /18.*Gemini/ }).uncheck();
    assert.equal(await page.getByText("Keep paper dry.").count(), 0);
    await go("/register");
    await page.screenshot({
      path: "../register-test.png",
      animations: "disabled",
    });
    await page.fill("input[name=phone]", "-------");
    assert.equal(
      await page
        .locator("input[name=phone]")
        .evaluate((el: HTMLInputElement) => el.checkValidity()),
      false,
    );
    await page.fill("input[name=name]", "   ");
    assert.equal(
      await page
        .locator("input[name=name]")
        .evaluate((el: HTMLInputElement) => el.checkValidity()),
      false,
    );
    await page.fill("input[name=name]", "New resident");
    await page.fill("input[name=phone]", "1234567890");
    await page.fill("input[name=email]", "new@example.com");
    await page.fill("input[name=password]", "Local-test-only-1234");
    await page.locator("form button:not([type=button])").click();
    await page.waitForURL("**/dashboard?welcome");
    await page.waitForSelector("table");
    await page.locator(".spread summary").click();
    await page.getByRole("button", { name: "Logout" }).click();
    await page.waitForURL("http://localhost:" + port + "/");
    await go("/dashboard");
    await page.fill("input[name=email]", "customer@example.com");
    await page.fill("input[name=password]", "Local-test-only-1234");
    await page.locator("form button:not([type=button])").click();
    await page.waitForURL("**/dashboard?welcome");
    await page.waitForSelector("table");
    await page.setViewportSize({ width: 390, height: 844 });
    await fits();
    await page.screenshot({ path: "../dashboard.png" });
    await page.getByLabel("Open navigation").click();
    await page.waitForSelector(".rail nav");
    await page.locator(".railProfile summary").click();
    await page.locator(".railProfile a").waitFor();
    await page.locator(".railProfile button").waitFor();
    await page.getByLabel("Close navigation").click();
    await page.locator(".spread summary").click();
    assert.equal(await page.getByRole("link", { name: "Settings" }).count(), 0);
    await page.getByRole("link", { name: "Profile", exact: true }).click();
    await page.waitForURL("**/dashboard/profile");
    await page.waitForSelector("#settings input[name=currentPassword]");
    await page.getByLabel("Search workspace").fill("payments");
    await page.locator(".results a").first().click();
    await page.waitForURL("**/dashboard/payments");
    for (const route of ["requests", "profile", "notifications"]) {
      await go("/dashboard/" + route);
      await fits();
    }
    await go("/dashboard/payments");
    await fits();
    const search = page.getByRole("textbox", { name: "Search transactions" });
    await search.fill("pi_test");
    await page.getByText("View details · pi_test").waitFor();
    assert.equal(await page.getByText("View details · cs_1").count(), 0);
    await search.fill("");
    await page.selectOption('select[aria-label="payment"]', "FAILED");
    await page.getByText("View details · cs_1").waitFor();
    assert.equal(await page.getByText("View details · pi_test").count(), 0);
    await page.selectOption('select[aria-label="payment"]', "PAID");
    await page.getByText("View details · pi_test").waitFor();
    for (const bad of [
      "/dashboard/bad",
      "/admin/not-a-tab",
      "/operator/requests/bad",
      "/dashboard/requests/000000000000000000000000",
    ]) {
      const res = await page.request.get("http://localhost:" + port + bad);
      assert.equal(res.status(), 404, bad);
    }
    await go("/dashboard/requests/" + legacyId);
    await page.getByText("Checkout total · ৳80.00", { exact: true }).waitFor();
    assert.equal(await page.locator('input[name="minimumConsent"]').count(), 0);
    await fits();
    const checkoutViewport = page.viewportSize()!;
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [844, 390],
      [768, 1024],
      [1366, 768],
    ]) {
      await page.setViewportSize({ width, height });
      const gap = await page.locator("form > button").evaluate((pay) => {
        const chat = document.querySelector(".chatbox > button")!;
        const launcher = chat.getBoundingClientRect();
        const button = pay.getBoundingClientRect();
        // Align the two centers vertically to reproduce the mobile collision.
        window.scrollBy({
          top: (button.top + button.bottom - launcher.top - launcher.bottom) / 2,
          behavior: "instant",
        });
        return chat.getBoundingClientRect().left - pay.getBoundingClientRect().right;
      });
      assert.ok(gap >= 4, `Checkout clearance at ${width}x${height}: ${gap}px`);
    }
    await page.setViewportSize(checkoutViewport);
    await go("/dashboard/request-pickup");
    await fits();
    await page.check("input[type=checkbox]");
    await page.fill("input[type=number]", "2");
    await page.fill("input[name=address]", "Test street");
    await page.selectOption("select[name=area]", { index: 1 });
    await page.fill("input[type=date]", "2099-12-31");
    await page.selectOption("select[name=slot]", { index: 1 });
    await page.getByText("Review request", { exact: true }).click();
    await fits();
    await page.getByText("Estimate ৳40.00", { exact: true }).waitFor();
    await page.getByText("Submit request", { exact: true }).click();
    await page.getByText("Pickup requested successfully.").waitFor();
    await fits();
    await go("/operator/dashboard");
    await page.waitForURL("**/403");
    await go("/admin/dashboard");
    await page.waitForURL("**/403");
    for (const [name, role] of [
      ["admin", "admin"],
      ["second", "operator"],
    ]) {
      await page.context().clearCookies();
      await go("/login");
      await page.fill("input[name=email]", name + "@example.com");
      await page.fill("input[name=password]", "Local-test-only-1234");
      await page.locator("form button:not([type=button])").click();
      await page.waitForURL("**/" + role + "/dashboard?welcome");
      await page.waitForSelector("table");
      await fits();
      if (role === "operator") {
        // A settled layout check misses the frame before Recharts remeasures.
        const original = page.viewportSize()!;
        for (const [from, to] of [[844, 1024], [940, 941], [1100, 1101], [1440, 1024]]) {
          await page.setViewportSize({ width: from, height: 860 });
          await page.waitForFunction(() => {
            const charts = document.querySelectorAll(".reports .recharts-wrapper");
            return charts.length === 2 && Array.from(charts).every((chart) => {
              const box = chart.closest(".recharts-responsive-container")!;
              return Math.abs(chart.clientWidth - box.clientWidth) <= 1;
            });
          }, undefined, { timeout: 5000 });
          await page.evaluate(() => {
            const root = document.documentElement;
            delete root.dataset.resizeOverflow;
            window.addEventListener("resize", () => {
              root.dataset.resizeOverflow = String(root.scrollWidth - root.clientWidth);
            }, { once: true });
          });
          await page.setViewportSize({ width: to, height: 860 });
          const frame = page.locator("html[data-resize-overflow]");
          assert.equal(await frame.getAttribute("data-resize-overflow"), "0", `${from} → ${to}`);
          await checkWidth();
        }
        await page.setViewportSize(original);
        await go("/admin/dashboard");
        await page.waitForURL("**/403");
      }
      if (role === "admin") {
        await go("/admin/accounts");
        await page.getByText("customer@example.com", { exact: true }).waitFor();
        await fits();
        await page.getByRole("button", { name: "Add customer" }).click();
        await page.fill("input[name=name]", "Directory test");
        await page.fill("input[name=email]", "directory@example.com");
        await page.fill("input[name=phone]", "01700000000");
        await page.fill("input[name=password]", "Local-test-only-1234");
        await fits();
        await page.getByRole("button", { name: "Create account" }).click();
        const record = page
          .locator(".personLine")
          .filter({ hasText: "directory@example.com" });
        await record.getByRole("button", { name: "Edit" }).click();
        await page.fill("input[name=name]", "Directory updated");
        await page.getByRole("button", { name: "Save changes" }).click();
        await record.getByText("Directory updated").waitFor();
        await record.getByRole("button", { name: "Delete" }).click();
        page.once("dialog", (d) => d.accept());
        await page.getByRole("button", { name: "Delete account" }).click();
        await record.waitFor({ state: "detached" });
        await page.getByRole("button", { name: /Admins/ }).click();
        await page.getByText("admin@example.com", { exact: true }).waitFor();
        await page.getByRole("button", { name: /Operators/ }).click();
        await page.getByLabel("Search accounts").fill("second@");
        await page.getByText("second@example.com", { exact: true }).waitFor();
        await fits();
        const observer = await browser.newPage();
        await observer.goto("http://localhost:" + port + "/");
        await observer.waitForSelector(".areaPicker");
        const openedAt = await observer.evaluate(() => performance.timeOrigin);
        await go("/admin/areas");
        await page.fill("input[name=name]", "Riverside");
        await page.fill("input[name=description]", "Residential blocks");
        await page.fill("input[name=city]", "Dhaka");
        await page.selectOption("select[name=active]", "true");
        await page.getByRole("button", { name: "Create", exact: true }).click();
        await page.getByText("Riverside · Active").waitFor();
        await observer
          .getByRole("button", { name: "Riverside" })
          .waitFor({ timeout: 10000 });
        assert.equal(
          await observer.evaluate(() => performance.timeOrigin),
          openedAt,
        );
        await observer.close();

        await page.setViewportSize({ width: 1440, height: 960 });
        await go("/admin/dashboard");
        await page.locator(".metrics").waitFor();
        await page.waitForSelector(".materials .recharts-surface");
        await page.screenshot({ path: "../desktop.png" });
        await toggleTheme.click();
        await fits();
        await page.screenshot({ path: "../darkDash.png" });
        await toggleTheme.click();
        await page.getByLabel("Toggle sidebar").click();
        await page.locator(".workspace.compact").waitFor();
        await page.getByLabel("Activity report").selectOption("Request status");
      }
      await go("/" + role + "/dashboard/profile");
      await fits();
      await go("/" + role + "/dashboard/notifications");
      await fits();
      for (const route of role === "admin"
        ? ["categories", "areas", "centers", "operators", "requests"]
        : ["requests", "recycling"]) {
        await go("/" + role + "/" + route);
        await fits();
      }
    }
  } finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
    await app.close();
  }
}
