/*
 * Records the FinDemo walkthrough on Lauren Bailey's Contact page as an MP4.
 *
 * It files a real dispute and ticks a real checklist step, so take a reset
 * baseline first and run scripts/reset-disputes.ps1 -Apply afterwards (untick
 * the checklist step by hand). DRY=1 rehearses every step without filing or
 * ticking and saves a screenshot per step instead.
 *
 * Usage (from an empty folder outside the repo):
 *   npm i playwright-core
 *   sf org open -o <username> --path /lightning/r/Contact/<Lauren's Contact Id>/view --url-only > fd.txt
 *   node record-walkthrough.js            # or DRY=1 node record-walkthrough.js
 *   ffmpeg -f concat -safe 0 -i frames.txt -vf "fps=30,format=yuv420p" -c:v libx264 -crf 20 walkthrough.mp4
 *
 * fd.txt holds a one-time login link: make a new one for each run and never
 * commit it. BROWSER_EXE overrides the browser (default: Microsoft Edge).
 * Frames come from the Chrome DevTools screencast, so no Playwright video
 * build is needed. Captions and the cursor are drawn in the page; email
 * addresses are blurred and the org logo in the global header is hidden, on
 * screen only. HIDE_WORDS (comma separated, e.g. HIDE_WORDS=Acme) strips
 * those words from on-screen text, such as a branded quick action label.
 */
const { chromium } = require("playwright-core");
const fs = require("fs");
const DRY = process.env.DRY === "1";
const EDGE =
  process.env.BROWSER_EXE ||
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const VIEW = { width: 1440, height: 900 };
let shot = 0;

const DECOR = `
(() => {
  if (window.__fd) return; window.__fd = true;
  const css = document.createElement('style');
  css.textContent = \`
    a[href^="mailto:"], lightning-formatted-email { filter: blur(6px) !important; }
    .slds-global-header__logo { visibility: hidden !important; }
    #fd-cap { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); z-index: 2147483647;
      max-width: 1000px; width: calc(100% - 120px); background: rgba(16,24,32,.92); color: #fff; border-radius: 14px;
      padding: 16px 24px; font: 500 22px/1.4 "Segoe UI", system-ui, sans-serif; box-shadow: 0 8px 30px rgba(0,0,0,.35);
      transition: opacity .35s; display: flex; gap: 16px; align-items: baseline; }
    #fd-cap b { font: 600 13px/1 "Segoe UI", system-ui, sans-serif; letter-spacing: .08em; text-transform: uppercase;
      color: #8fc1f5; white-space: nowrap; }
    #fd-cap.hide { opacity: 0; }
    #fd-cur { position: fixed; z-index: 2147483647; width: 22px; height: 22px; margin: -11px 0 0 -11px; border-radius: 50%;
      background: rgba(11,92,173,.35); border: 2px solid #0b5cad; pointer-events: none; left: 720px; top: 450px;
      transition: left .7s ease, top .7s ease, transform .15s; }
    #fd-cur.down { transform: scale(.7); background: rgba(11,92,173,.6); }
  \`;
  document.head.appendChild(css);
  const cap = document.createElement('div'); cap.id = 'fd-cap'; cap.className = 'hide';
  cap.innerHTML = '<b></b><span></span>'; document.body.appendChild(cap);
  const cur = document.createElement('div'); cur.id = 'fd-cur'; document.body.appendChild(cur);
})();`;

async function hideBanners(page) {
  await page.evaluate(() => {
    document.querySelectorAll("a").forEach((a) => {
      if (/Take Me There/.test(a.textContent || "")) {
        let el = a;
        while (
          el.parentElement &&
          el.parentElement !== document.body &&
          el.parentElement.querySelectorAll("a").length <= 4
        )
          el = el.parentElement;
        el.style.display = "none";
      }
    });
  });
}

// Strips HIDE_WORDS from visible text, rechecking as panels render.
async function hideWords(page) {
  const words = (process.env.HIDE_WORDS || "")
    .split(",")
    .map((w) => w.trim())
    .filter(Boolean);
  if (!words.length) return;
  await page.evaluate((list) => {
    const esc = list.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const re = new RegExp("\\b(" + esc.join("|") + ")\\b\\s*", "g");
    const run = () => {
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        re.lastIndex = 0;
        if (re.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(re, "");
      }
    };
    run();
    setInterval(run, 400);
  }, words);
}

async function caption(page, step, text) {
  await page.evaluate(
    ([s, t]) => {
      const c = document.getElementById("fd-cap");
      if (!c) return;
      c.querySelector("b").textContent = s;
      c.querySelector("span").textContent = t;
      c.classList.remove("hide");
    },
    [step, text]
  );
}

async function point(page, locator) {
  await locator.scrollIntoViewIfNeeded();
  const b = await locator.boundingBox();
  if (!b) return;
  await page.evaluate(
    ([x, y]) => {
      const c = document.getElementById("fd-cur");
      c.style.left = x + "px";
      c.style.top = y + "px";
    },
    [b.x + b.width / 2, b.y + b.height / 2]
  );
  await page.waitForTimeout(800);
}

async function click(page, locator) {
  await point(page, locator);
  await page.evaluate(() =>
    document.getElementById("fd-cur").classList.add("down")
  );
  await locator.click();
  await page.waitForTimeout(150);
  await page.evaluate(() =>
    document.getElementById("fd-cur").classList.remove("down")
  );
}

async function pick(page, combo, optionText) {
  await click(page, combo);
  await page.waitForTimeout(700);
  const opt = page.getByRole("option", { name: optionText }).first();
  await click(page, opt);
  await page.waitForTimeout(1800);
}

async function snap(page, name) {
  if (DRY) await page.screenshot({ path: `d${++shot}-${name}.png` });
}

async function scrollTo(page, locator) {
  await locator.evaluate((el) =>
    el.scrollIntoView({ behavior: "smooth", block: "start" })
  );
  await page.waitForTimeout(1500);
}

(async () => {
  const browser = await chromium.launch({
    executablePath: EDGE,
    headless: true
  });
  // Log in without recording, then reuse the session in a recorded context.
  const login = await browser.newContext({ viewport: VIEW });
  const lp = await login.newPage();
  await lp.goto(fs.readFileSync("fd.txt", "utf8").trim(), {
    timeout: 120000,
    waitUntil: "commit"
  });
  await lp.waitForURL(/lightning\.force\.com\/lightning/, { timeout: 120000 });
  // TARGET_PATH pins the app, e.g. /lightning/app/<console app Id>/r/Contact/<Id>/view; Lightning otherwise opens the last-used app.
  const target = process.env.TARGET_PATH
    ? new URL(lp.url()).origin + process.env.TARGET_PATH
    : lp.url();
  const state = await login.storageState();
  await login.close();

  const ctx = await browser.newContext({ viewport: VIEW, storageState: state });
  await ctx.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      window.__fdReady = true;
    });
  });
  const page = await ctx.newPage();
  await page.goto(target, { timeout: 90000 });
  const frames = [];
  let cdp = null;
  const startRec = async () => {
    if (DRY) return;
    fs.rmSync("frames", { recursive: true, force: true });
    fs.mkdirSync("frames");
    cdp = await ctx.newCDPSession(page);
    cdp.on("Page.screencastFrame", async (f) => {
      const n = String(frames.length).padStart(5, "0");
      fs.writeFileSync(`frames/${n}.jpg`, Buffer.from(f.data, "base64"));
      frames.push({ file: `${n}.jpg`, t: f.metadata.timestamp });
      try {
        await cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId });
      } catch (e) {}
    });
    await cdp.send("Page.startScreencast", {
      format: "jpeg",
      quality: 85,
      maxWidth: VIEW.width,
      maxHeight: VIEW.height
    });
  };
  const m360 = page.locator("c-fin-demo-member360").first();
  await m360.waitFor({ timeout: 90000 }).catch(async (e) => {
    await page.screenshot({ path: "fail.png" });
    throw e;
  });
  await page.waitForTimeout(6000);
  await page.evaluate(DECOR);
  await hideWords(page);
  await hideBanners(page);
  await page.waitForTimeout(500);
  await startRec();

  // 1. Open
  await caption(
    page,
    "Step 1",
    '"Lauren is calling in. Everything I need is already on her record."'
  );
  await page.waitForTimeout(4000);
  await snap(page, "open");

  // 2. Customer 360 card: profile, then a tour of its sections
  await point(page, m360.getByRole("heading", { name: "Profile" }));
  await caption(
    page,
    "Customer 360",
    '"Before I say hello I know who she is and how valuable the relationship is."'
  );
  await page.waitForTimeout(5000);
  await snap(page, "profile");
  const tour = [
    [
      "Opportunities",
      "Opportunities",
      '"I can see what the bank is already working on with her."'
    ],
    [
      "Marketing campaigns",
      "Campaigns",
      '"And which campaigns she has answered, so nobody pitches her twice."'
    ],
    [
      "Web and portal engagement",
      "Digital",
      '"What she did online before she called: engagement is up, and she has been reading about refinancing and home equity."'
    ],
    [
      "Trends, last 24 months",
      "Trends",
      '"Engagement, CSAT and NPS month over month, and how each has moved over two years."'
    ]
  ];
  for (const [name, label, line] of tour) {
    const head = m360.getByRole("button", { name }).first();
    if (!(await head.count())) continue;
    await scrollTo(page, head);
    await point(page, head);
    await caption(page, label, line);
    await page.waitForTimeout(4500);
    await snap(page, label.toLowerCase());
  }

  // 3. Financial accounts
  const fa = page.locator("c-fin-demo-financial-accounts").first();
  await scrollTo(page, fa);
  await point(page, fa.getByRole("grid"));
  await caption(
    page,
    "Financial accounts",
    '"Checking, savings, money market and loans in one list. No swivel-chair to the core system."'
  );
  await page.waitForTimeout(5000);
  await snap(page, "accounts");

  // 4. Transactions filter
  const tx = page.locator("c-fin-demo-transactions").first();
  await scrollTo(page, tx);
  await caption(
    page,
    "Transactions",
    '"She asks about a wire. Two clicks and I have it."'
  );
  await pick(page, tx.getByRole("combobox", { name: "Source" }), "Bank");
  await pick(page, tx.getByRole("combobox", { name: "Type" }), "Wire In");
  await page.waitForTimeout(2500);
  await snap(page, "wires");
  await caption(
    page,
    "Transactions",
    "Back to everything: card and bank together, newest first."
  );
  await pick(page, tx.getByRole("combobox", { name: "Source" }), "All");
  await page.waitForTimeout(2500);
  await snap(page, "all");

  // 5. Dispute
  await caption(
    page,
    "Dispute",
    '"She says a card charge is wrong. I file the dispute right here."'
  );
  const launch = page
    .locator("c-fin-demo-dispute-launcher")
    .getByRole("button", { name: "Dispute a charge" });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  await page.waitForTimeout(1200);
  await click(page, launch);
  await page.waitForTimeout(3000);
  const dlg = page.getByRole("dialog").last();
  await pick(
    page,
    dlg.getByRole("combobox", { name: "Transaction" }),
    /Dropbox/
  );
  const reason = dlg.getByRole("combobox", { name: "Reason" });
  await click(page, reason);
  await page.waitForTimeout(700);
  const reasons = await page.getByRole("option").allInnerTexts();
  if (DRY) console.log("REASONS", JSON.stringify(reasons));
  const want =
    reasons.find((r) => /unauthor|fraud|recogni/i.test(r)) ||
    reasons.find((r) => r.trim() && !/choose/i.test(r));
  await click(page, page.getByRole("option", { name: want.trim() }).first());
  await page.waitForTimeout(800);
  const notes = dlg.getByRole("textbox").last();
  await click(page, notes);
  await notes.pressSequentially(
    "Member says she never used Dropbox Business and does not recognize this charge.",
    { delay: 35 }
  );
  await page.waitForTimeout(1000);
  await snap(page, "modal");
  const fileBtn = dlg.getByRole("button", { name: "File dispute" });
  if (DRY) {
    await point(page, fileBtn);
    await click(page, dlg.getByRole("button", { name: "Cancel", exact: true }));
  } else {
    await click(page, fileBtn);
    await page.getByText("Dispute filed").first().waitFor({ timeout: 30000 });
    await caption(
      page,
      "Dispute",
      '"Filed without leaving her record, with the reason and her words attached."'
    );
    await page.waitForTimeout(4500);
  }

  // 6. Result
  await scrollTo(page, tx);
  const row = tx.getByRole("row", { name: /Dropbox Business/ }).first();
  await point(page, row);
  await caption(
    page,
    "Result",
    DRY
      ? "(rehearsal: no dispute filed)"
      : '"The charge now reads Disputed. The back office sees it immediately."'
  );
  await page.waitForTimeout(5000);
  await snap(page, "result");

  // 7. Onboarding
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  await page.waitForTimeout(1200);
  await click(page, page.getByRole("tab", { name: "Onboarding" }));
  await page.waitForTimeout(2500);
  await caption(
    page,
    "Onboarding",
    '"She is a new member. I can see where she is and move her forward on the same call."'
  );
  const step = page
    .locator("c-fin-demo-onboarding-checklist")
    .getByText("Application step: Verify identity")
    .first();
  await point(page, step);
  await page.waitForTimeout(2000);
  if (!DRY) {
    await click(page, step);
    await page.waitForTimeout(3500);
  }
  await snap(page, "checklist");
  await caption(
    page,
    "FinDemo",
    "One record, one call: who she is, what she holds, a dispute filed and onboarding moved forward."
  );
  await page.waitForTimeout(5000);

  if (cdp) {
    await cdp.send("Page.stopScreencast");
    const end = Date.now() / 1000;
    let list = "";
    frames.forEach((f, i) => {
      const next = i + 1 < frames.length ? frames[i + 1].t : end;
      list += `file 'frames/${f.file}'
duration ${Math.max(0.01, next - f.t).toFixed(3)}
`;
    });
    if (frames.length)
      list += `file 'frames/${frames[frames.length - 1].file}'
`;
    fs.writeFileSync("frames.txt", list);
    console.log(
      "FRAMES",
      frames.length,
      "SECONDS",
      (end - frames[0].t).toFixed(1)
    );
  }
  await ctx.close();
  await browser.close();
})().catch((e) => {
  console.error(String(e).slice(0, 1200));
  process.exit(1);
});
