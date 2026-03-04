// ─────────────────────────────────────────────
//  scraper.js — Main entry point
//  Run: node src/scraper.js
// ─────────────────────────────────────────────

const { chromium } = require("playwright");
const { createObjectCsvWriter } = require("csv-writer");
const path = require("path");

const config = require("./config");
const { shouldInclude } = require("./filters");
const { randomDelay, timestampedFilename, safeText, safeAttr, log } = require("./utils");

// ── Constants ────────────────────────────────

const SEARCH_URL = `https://www.google.com/maps/search/${encodeURIComponent(
  `${config.searchQuery} ${config.city}`
)}`;

// ── Main ─────────────────────────────────────

async function run() {
  log(`Starting scraper → "${config.searchQuery}" in ${config.city}`);
  log(`Search URL: ${SEARCH_URL}`);

  const browser = await chromium.launch({
    headless: config.headless,
    args: [
      "--no-sandbox",
      "--disable-blink-features=AutomationControlled",
      "--disable-dev-shm-usage",
    ],
  });

  const context = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
      "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    viewport: { width: 1280, height: 900 },
    locale: "en-US",
  });

  const page = await context.newPage();

  // ── Navigate ──────────────────────────────
  log("Navigating to Google Maps…");
  await page.goto(SEARCH_URL, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await randomDelay({ min: 2000, max: 4000 });

  // Dismiss cookie/consent dialogs if present
  try {
    const acceptBtn = page.locator('button:has-text("Accept all"), button:has-text("Agree")');
    if (await acceptBtn.first().isVisible({ timeout: 3000 })) {
      await acceptBtn.first().click();
      await randomDelay({ min: 1000, max: 2000 });
    }
  } catch { /* No consent dialog */ }

  // ── Scroll sidebar to load listings ───────
  log("Scrolling to load listings…");
  const listingLinks = await scrollAndCollectListings(page);
  log(`Found ${listingLinks.length} listing(s) to process`);

  if (listingLinks.length === 0) {
    log("⚠️  No listings found. Google Maps may have changed its layout.");
    await browser.close();
    return;
  }

  // ── Scrape each listing ───────────────────
  const leads = [];
  const skipped = [];

  for (let i = 0; i < Math.min(listingLinks.length, config.maxResults); i++) {
    const href = listingLinks[i];
    log(`[${i + 1}/${Math.min(listingLinks.length, config.maxResults)}] Scraping: ${href.slice(0, 80)}…`);

    try {
      const business = await scrapeListing(page, href);

      const { include, reason } = shouldInclude(business);
      if (include) {
        leads.push(business);
        log(`  ✅  Included — ${business.name} (${reason})`);
      } else {
        skipped.push({ name: business.name, reason });
        log(`  ⛔  Skipped  — ${business.name} (${reason})`);
      }
    } catch (err) {
      log(`  ❌  Error scraping listing: ${err.message}`);
    }

    await randomDelay(config.actionDelay);
  }

  await browser.close();

  // ── Write CSV ─────────────────────────────
  if (leads.length === 0) {
    log("No qualifying leads found. No CSV written.");
  } else {
    const filename = timestampedFilename(config.outputPrefix);
    const outputPath = path.resolve(config.outputDir, filename);
    await writeCsv(outputPath, leads);
    log(`\n✅  Done! ${leads.length} lead(s) saved to: ${outputPath}`);
  }

  log(`\n📊  Summary:`);
  log(`   Total scraped : ${leads.length + skipped.length}`);
  log(`   Leads kept    : ${leads.length}`);
  log(`   Skipped       : ${skipped.length}`);
}

// ── Scroll sidebar & collect listing URLs ────

async function scrollAndCollectListings(page) {
  // The results panel selector (Google Maps sidebar)
  const panelSelector = '[role="feed"]';

  try {
    await page.waitForSelector(panelSelector, { timeout: 15_000 });
  } catch {
    log("⚠️  Could not find results feed — trying fallback…");
    // Fallback: collect any visible result links
    return collectHrefs(page);
  }

  const panel = page.locator(panelSelector);
  let lastCount = 0;
  let noChangeRounds = 0;

  while (noChangeRounds < 4) {
    // Collect current listings
    const hrefs = await collectHrefs(page);

    if (hrefs.length >= config.maxResults) break;

    if (hrefs.length === lastCount) {
      noChangeRounds++;
    } else {
      noChangeRounds = 0;
      lastCount = hrefs.length;
    }

    // Scroll the panel
    await panel.evaluate((el) => el.scrollBy(0, 800));
    await randomDelay(config.scrollPause);

    // Check for "end of list" indicator
    const endText = await page.locator('span:has-text("You\'ve reached the end")').count();
    if (endText > 0) {
      log("Reached end of results.");
      break;
    }
  }

  return collectHrefs(page);
}

async function collectHrefs(page) {
  return page.evaluate(() => {
    const anchors = document.querySelectorAll('a[href*="/maps/place/"]');
    const seen = new Set();
    const hrefs = [];
    for (const a of anchors) {
      const href = a.href.split("?")[0]; // strip query params for dedup
      if (!seen.has(href)) {
        seen.add(href);
        hrefs.push(a.href); // keep full href for navigation
      }
    }
    return hrefs;
  });
}

// ── Scrape a single listing page ─────────────

async function scrapeListing(page, href) {
  await page.goto(href, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await randomDelay({ min: 1500, max: 2500 });

  // Business name
  const name = await safeText(page.locator('h1[class*="DUwDvf"], h1.fontHeadlineLarge'));

  // Rating (e.g. "4.8")
  const ratingRaw = await safeText(
    page.locator('[aria-label*="stars"], span[class*="MW4etd"]')
  );
  const rating = ratingRaw.match(/[\d.]+/)?.[0] || "";

  // Review count (e.g. "123")
  const reviewRaw = await safeText(
    page.locator('[aria-label*="reviews"], span[class*="UY7F9"]')
  );
  const reviews = reviewRaw.replace(/[^0-9,]/g, "") || "";

  // Address
  const address = await getButtonText(page, "address");

  // Phone number
  const phone = await getButtonText(page, "phone");

  // Website
  const websiteEl = page.locator('a[data-item-id="authority"], a[aria-label*="website" i]');
  const website = await safeAttr(websiteEl, "href");

  // Google Maps link (canonical)
  const mapsLink = page.url();

  return { name, rating, reviews, phone, website, address, mapsLink };
}

/**
 * Google Maps stores address/phone in buttons with aria-label containing
 * the type keyword. We try several common selectors.
 */
async function getButtonText(page, type) {
  // Try aria-label approach
  const byAria = page.locator(
    `button[aria-label*="${type}" i] .fontBodyMedium, ` +
    `[data-tooltip*="${type}" i] .fontBodyMedium`
  );
  const ariaText = await safeText(byAria);
  if (ariaText) return ariaText;

  // Try generic info button text — look for sibling spans
  const bySection = page.locator(`[aria-label*="${type}" i]`);
  return safeAttr(bySection, "aria-label");
}

// ── Write CSV ─────────────────────────────────

async function writeCsv(outputPath, leads) {
  const csvWriter = createObjectCsvWriter({
    path: outputPath,
    header: [
      { id: "name",     title: "Business Name" },
      { id: "rating",   title: "Rating" },
      { id: "reviews",  title: "Reviews" },
      { id: "phone",    title: "Phone" },
      { id: "website",  title: "Website" },
      { id: "address",  title: "Address" },
      { id: "mapsLink", title: "Google Maps Link" },
    ],
  });

  await csvWriter.writeRecords(leads);
}

// ── Entry ─────────────────────────────────────

run().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});