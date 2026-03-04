// ─────────────────────────────────────────────
//  filters.js — Lead qualification logic
// ─────────────────────────────────────────────

// Social / link-in-bio platforms we WANT to include
const SOCIAL_DOMAINS = [
  "instagram.com",
  "facebook.com",
  "linktr.ee",
  "linkinbio",
  "bio.link",
  "beacons.ai",
  "msha.ke",
];

// Free / basic website builder signals we WANT to include
const FREE_BUILDER_SIGNALS = [
  "wix.com",
  "wixsite.com",
  ".wixsite.",
  "weebly.com",
  "yolasite.com",
  "jimdo.com",
  "squarespace.com/template",
  "godaddysites.com",
  "wordpress.com",          // wordpress.com (hosted) — not .org self-hosted
  "sites.google.com",
  "webnode.com",
  "webstarts.com",
  "sitebuilder.com",
  "mystrikingly.com",
  "strikingly.com",
  "carrd.co",
  "netlify.app",
  "github.io",
];

// Franchise / chain keywords to EXCLUDE (business name match)
const FRANCHISE_KEYWORDS = [
  "molly maid",
  "merry maids",
  "the maids",
  "two maids",
  "cleaning authority",
  "maidpro",
  "jan-pro",
  "jani-king",
  "coverall",
  "servicemaster",
  "stanley steemer",
  "servpro",
  "coit",
  "zerorez",
  "angi",
  "handy",
  "homejoy",
];

/**
 * Determine whether a website URL is a "weak" web presence
 * (social profile, link-in-bio, or basic free builder).
 *
 * @param {string} url
 * @returns {boolean} true = weak presence (include the lead)
 */
function isWeakWebsite(url) {
  if (!url) return false; // No website — handled separately

  const lower = url.toLowerCase();

  // Social / link-in-bio
  if (SOCIAL_DOMAINS.some((d) => lower.includes(d))) return true;

  // Free website builders
  if (FREE_BUILDER_SIGNALS.some((signal) => lower.includes(signal))) return true;

  return false;
}

/**
 * Decide whether a scraped business should be included as a lead.
 *
 * Include when:
 *  - No website at all, OR
 *  - Website is a social/linktree profile, OR
 *  - Website is a free-builder site
 *
 * Exclude when:
 *  - Business name matches a known franchise/chain
 *  - Business has a real standalone professional domain
 *
 * @param {{ name: string, website: string }} business
 * @returns {{ include: boolean, reason: string }}
 */
function shouldInclude(business) {
  const nameLower = (business.name || "").toLowerCase();

  // 1. Exclude known franchises / chains
  for (const keyword of FRANCHISE_KEYWORDS) {
    if (nameLower.includes(keyword)) {
      return { include: false, reason: `Franchise/chain match: "${keyword}"` };
    }
  }

  const website = (business.website || "").trim();

  // 2. No website → great lead
  if (!website) {
    return { include: true, reason: "No website" };
  }

  // 3. Weak website → good lead
  if (isWeakWebsite(website)) {
    return { include: true, reason: "Weak web presence" };
  }

  // 4. Has a real website → skip
  return { include: false, reason: "Has professional website" };
}

module.exports = { shouldInclude, isWeakWebsite };