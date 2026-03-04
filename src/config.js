// ─────────────────────────────────────────────
//  config.js — Edit these settings before running
// ─────────────────────────────────────────────

const config = {
  // Search settings
  searchQuery: "house cleaning",
  city: "Los Angeles",

  // Browser settings
  headless: true, // Set to false to watch the browser

  // Scraping behavior
  maxResults: 60, // Max number of listings to scrape (Google Maps shows ~60–120)
  scrollPause: { min: 1500, max: 3000 }, // ms between scrolls
  actionDelay: { min: 800, max: 2000 },  // ms between clicks/actions

  // Output
  outputDir: "./", // Where to save the CSV
  outputPrefix: "cleaning_leads",
};

module.exports = config;