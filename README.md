# High Bounce Rate Placement Pauser

> Google Ads Script for SMBs — Exclude Display/Video placements with zero conversions as a proxy for high bounce rate.

## What it does

Since Google Ads Scripts cannot directly access GA4 bounce rate data, this script uses a reliable proxy: it identifies placements with significant clicks and spend but zero conversions. These placements are excluded at the ad group level, and an email report details the wasted spend recovered. Known suspicious patterns (mobile apps, anonymous placements) are also excluded automatically.

## Setup

1. Open Google Ads > Tools > Scripts
2. Create a new script and paste the code from `main_en.gs` (or `main_fr.gs` for French)
3. Update the `CONFIG` block at the top
4. Authorize and run a preview first
5. Schedule: **Weekly**

## CONFIG reference

| Parameter | Default | Description |
|-----------|---------|-------------|
| `TEST_MODE` | `true` | When true, logs placements without excluding them |
| `EMAIL` | `contact@yourdomain.com` | Email address for exclusion reports |
| `MIN_CLICKS` | `20` | Minimum clicks to evaluate a placement |
| `COST_THRESHOLD` | `10.00` | Minimum spend to flag a placement |
| `DATE_RANGE` | `LAST_30_DAYS` | Lookback period for placement data |
| `EXCLUSION_LABEL` | `High_Bounce_Excluded` | Label for tracking excluded placements |
| `SUSPICIOUS_PATTERNS` | `['mobileapp::',...]` | URL patterns always excluded |

## How it works

1. Runs a GAQL query on `group_placement_view` for Display/Video campaigns
2. Filters placements with 20+ clicks, significant spend, and zero conversions
3. Excludes each placement at the ad group level using `newPlacementExclusionBuilder()`
4. Excludes suspicious URL patterns from all campaigns
5. Sends an email report with total wasted spend and placement details

**Why zero-conversion as proxy?** Google Ads Scripts run server-side and cannot access GA4 Analytics data directly. Placements that receive many clicks but produce zero conversions strongly correlate with high bounce rates, making this a practical and effective proxy.

## Requirements

- Google Ads account with Display or Video campaigns
- Google Ads Scripts access

## License

MIT — Thibault Fayol Consulting
