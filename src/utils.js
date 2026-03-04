// ─────────────────────────────────────────────
//  utils.js — Shared helpers
// ─────────────────────────────────────────────

/**
 * Sleep for a random duration between min and max milliseconds.
 */
function randomDelay({ min, max }) {
  const ms = Math.floor(Math.random() * (max - min + 1)) + min;
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Generate a timestamped filename.
 * Example: cleaning_leads_2024-06-15_14-30-00.csv
 */
function timestampedFilename(prefix, ext = "csv") {
  const now = new Date();
  const date = now.toISOString().slice(0, 10); // YYYY-MM-DD
  const time = now.toTimeString().slice(0, 8).replace(/:/g, "-"); // HH-MM-SS
  return `${prefix}_${date}_${time}.${ext}`;
}

/**
 * Safely extract text content from a Playwright locator.
 * Returns empty string if element not found.
 */
async function safeText(locator) {
  try {
    return (await locator.first().innerText({ timeout: 2000 })).trim();
  } catch {
    return "";
  }
}

/**
 * Safely extract an attribute from a Playwright locator.
 * Returns empty string if element not found.
 */
async function safeAttr(locator, attr) {
  try {
    return (await locator.first().getAttribute(attr, { timeout: 2000 })) || "";
  } catch {
    return "";
  }
}

/**
 * Log a message with a timestamp prefix.
 */
function log(msg) {
  const ts = new Date().toISOString().slice(11, 19);
  console.log(`[${ts}] ${msg}`);
}

module.exports = { randomDelay, timestampedFilename, safeText, safeAttr, log };