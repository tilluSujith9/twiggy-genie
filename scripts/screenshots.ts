// Drives the running app in Microsoft Edge and saves screenshots of a real Genie conversation.
// Usage: npx tsx scripts/screenshots.ts <baseUrl> <outDir>
import { mkdirSync } from "node:fs";
import { chromium, type Page } from "playwright-core";

const [base = "http://localhost:3000", out = "screenshots"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });

async function waitForGenie(page: Page, turns: number) {
  try {
  await page.waitForFunction(
    (n) => {
      const all = document.querySelectorAll(".turn");
      const last = all[all.length - 1];
      return all.length >= n && last?.classList.contains("turn-assistant") && last.querySelector(".bubble") && !document.querySelector(".thinking") && ![...document.querySelectorAll(".rail-detail")].some((d) => d.textContent === "working…");
    },
    turns,
    { timeout: 90000 },
  );
  } catch (e) {
    await page.screenshot({ path: `${out}/timeout.png` });
    console.log(await page.locator(".thread").innerText());
    throw e;
  }
  await page.waitForTimeout(2500);
}

async function say(page: Page, text: string, turns: number) {
  await page.fill("#msg", text);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await waitForGenie(page, turns);
}

const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage({ viewport: { width: 1280, height: 820 }, deviceScaleFactor: 2 });
page.on("pageerror", (e) => console.log("PAGE ERROR:", e.message, (e.stack ?? "").split("\n").slice(0, 4).join(" | ")));
await page.goto(`${base}/login`);
await page.getByRole("tab", { name: "Create account" }).click();
await page.fill('input[name="name"]', "Asha Rao");
await page.fill('input[name="email"]', `asha+${Date.now()}@example.com`);
await page.fill('input[name="password"]', "biryani-lover-9");
await page.fill('input[name="address"]', "12th Main, Indiranagar");
await page.fill('input[name="budget"]', "300");
await page.check('input[name="allergens"][value="peanut"]');
await page.screenshot({ path: `${out}/1-sign-up.png` });
await page.click(".auth-form button.primary");
await page.waitForURL("**/genie");
await page.waitForSelector(".ideas");
await page.screenshot({ path: `${out}/2-genie-start.png` });

await say(page, "Something spicy under ₹300, here in 30 minutes", 2);
await page.locator(".rail").first().locator("summary").click();
await page.screenshot({ path: `${out}/3-first-reply.png` });
await say(page, "make it two", 4);
await page.screenshot({ path: `${out}/4-make-it-two.png` });
await page.click(".confirm .primary");
await waitForGenie(page, 6);
await page.waitForSelector(".ticket-order");
await page.waitForTimeout(15000);
await page.screenshot({ path: `${out}/5-ordered-tracking.png` });

await page.goto(`${base}/account`);
await page.screenshot({ path: `${out}/8-account.png`, fullPage: true });
await page.goto(`${base}/genie`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/6-phone-chat.png` });
await page.click(".ticket-bar");
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/7-phone-ticket.png` });
await browser.close();
console.log("saved to", out);
