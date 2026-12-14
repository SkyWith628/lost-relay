// Runs the demo story through the real assistant, on the local sites (README "Run it").
// Needs OPENROUTER_API_KEY in the environment; the key is typed only into the local page's
// own key field and never printed. Run:
//   node tests/e2e/demo-flow.e2e.cjs <model> [--ko]
// It approves each consent card, opens the desk's pickup window and answers its check.
const { chromium } = require("playwright");

const RELAY = process.env.RELAY_URL || "http://localhost:8080/";
const ROUTER = "https://openrouter.ai/api/v1";
const model = process.argv[2] || "qwen/qwen3.8-flash";
const korean = process.argv.includes("--ko");

function nextWeekday() {
  const day = new Date(Date.now() + 9 * 3600e3);
  do { day.setUTCDate(day.getUTCDate() + 1); } while ([0, 6].includes(day.getUTCDay()));
  return day.toISOString().slice(0, 10);
}

const TURNS = korean
  ? ["어제 저녁 7시쯤 2호선 강남역 근처에서 검은 백팩을 잃어버렸어요.", `지하철 데스크에 맡아 달라고 해 주세요. ${nextWeekday()}에 갈 수 있어요.`]
  : ["I left a black backpack on subway Line 2 near Gangnam station yesterday around 7 pm.", `Please ask the metro desk to hold it for me. I can go on ${nextWeekday()}.`];

async function waitIdle(page, log, limitMs = 240000) {
  const start = Date.now();
  let quiet = 0;
  while (Date.now() - start < limitMs) {
    await page.waitForTimeout(1000);
    for (const button of await page.$$('.ns-consent-actions button[data-d="allow"], .ns-consent-actions button[data-d="open"]')) {
      const card = await button.evaluate((b) => b.closest(".ns-consent").innerText.replace(/\s+/g, " ").slice(0, 160));
      log.push(`[card] ${card}`);
      await button.click();
    }
    const busy = await page.evaluate(() => document.querySelector(".ns-status")?.classList.contains("busy") || document.querySelector("#ns-input")?.disabled);
    quiet = busy ? 0 : quiet + 1;
    if (quiet >= 3) return true;
  }
  return false;
}

(async () => {
  if (!process.env.OPENROUTER_API_KEY) throw new Error("Set OPENROUTER_API_KEY.");
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  const log = [];
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  context.on("page", async (popup) => {
    await popup.waitForSelector("#write-ownerDetail", { timeout: 20000 }).catch(() => null);
    const shown = await popup.evaluate(() => document.body.innerText.replace(/\s+/g, " ").slice(0, 200)).catch(() => "");
    log.push(`[desk window] ${shown}`);
    await popup.fill("#write-ownerDetail", korean ? "노트북이 들어 있어요" : "my laptop");
    await popup.fill("#write-name", "Demo Owner");
    await popup.fill("#write-phone", "010-0000-0000");
    await popup.click('button[type="submit"]');
  });
  await page.goto(RELAY, { waitUntil: "networkidle" });
  await page.evaluate(() => document.querySelectorAll("details").forEach((d) => { if (d.querySelector("#ns-key, #ns-model")) d.open = true; }));
  await page.fill("#ns-key", process.env.OPENROUTER_API_KEY);
  await page.fill("#ns-model", model);
  await page.fill("#ns-router", ROUTER);
  await page.click("#ns-apply");
  await page.waitForTimeout(1500);
  for (const text of TURNS) {
    log.push(`[visitor] ${text}`);
    await page.fill("#ns-input", text);
    await page.click("#ns-send");
    const finished = await waitIdle(page, log);
    const reply = await page.$$eval(".ns-msg.bot:not(.ns-consent)", (els) => els.at(-1)?.innerText ?? "");
    log.push(`[assistant${finished ? "" : " (timed out)"}] ${reply.replace(/\s+/g, " ").slice(0, 700)}`);
  }
  const state = await page.evaluate(async () => (await import("/js/relay-page.js")).App.page.getState());
  console.log(`model: ${model}${korean ? " (Korean)" : ""}`);
  console.log(log.join("\n"));
  console.log("[page state]", JSON.stringify(state).slice(0, 700));
  console.log("[page errors]", errors.length ? errors.join(" | ") : "none");
  await page.screenshot({ path: `/tmp/demo-${model.replace(/\W+/g, "_")}.png`, fullPage: true });
  await browser.close();
})();
