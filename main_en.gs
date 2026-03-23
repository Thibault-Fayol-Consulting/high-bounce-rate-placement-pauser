/**
 * --------------------------------------------------------------------------
 * High Bounce Rate Placement Pauser — Google Ads Script for SMBs
 * --------------------------------------------------------------------------
 * Identifies Display/Video placements with high spend and zero conversions
 * (proxy for high bounce rate) and excludes them. Since Google Ads Scripts
 * cannot directly access GA4 bounce rate data, this script uses
 * zero-conversion placements as a reliable proxy.
 *
 * Author:  Thibault Fayol — Consultant SEA PME
 * Website: https://thibaultfayol.com
 * License: MIT
 * --------------------------------------------------------------------------
 */

var CONFIG = {
  // -- General --
  TEST_MODE: true,                          // Set to false to apply exclusions
  EMAIL: 'contact@yourdomain.com',          // Alert recipient

  // -- Thresholds --
  MIN_CLICKS: 20,                           // Minimum clicks to evaluate a placement
  COST_THRESHOLD: 10.00,                    // Minimum spend (account currency) to flag
  DATE_RANGE: 'LAST_30_DAYS',              // Lookback period

  // -- Labels --
  EXCLUSION_LABEL: 'High_Bounce_Excluded',

  // -- Suspicious patterns (always excluded) --
  SUSPICIOUS_PATTERNS: [
    'mobileapp::',
    'anonymous.google',
    'adsenseformobileapps.com'
  ]
};

function main() {
  try {
    var today = Utilities.formatDate(new Date(), AdsApp.currentAccount().getTimeZone(), 'yyyy-MM-dd');
    Logger.log('High Bounce Placement Pauser — run started ' + today);

    createLabelIfNeeded_(CONFIG.EXCLUSION_LABEL);

    var costThresholdMicros = CONFIG.COST_THRESHOLD * 1000000;

    // GAQL query: placements with clicks but zero conversions
    var query = 'SELECT group_placement_view.display_name, '
      + 'group_placement_view.target_url, '
      + 'metrics.cost_micros, '
      + 'metrics.clicks, '
      + 'metrics.conversions, '
      + 'metrics.impressions, '
      + 'campaign.name, '
      + 'campaign.id, '
      + 'ad_group.id, '
      + 'ad_group.name '
      + 'FROM group_placement_view '
      + 'WHERE campaign.advertising_channel_type IN (\'DISPLAY\', \'VIDEO\') '
      + 'AND metrics.clicks > ' + CONFIG.MIN_CLICKS + ' '
      + 'AND metrics.cost_micros > ' + costThresholdMicros + ' '
      + 'AND metrics.conversions = 0 '
      + 'AND segments.date DURING ' + CONFIG.DATE_RANGE;

    var rows = AdsApp.search(query);
    var excluded = [];
    var totalWaste = 0;

    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      var placementUrl = row.groupPlacementView.targetUrl || row.groupPlacementView.displayName;
      var cost = (row.metrics.costMicros / 1000000);
      var clicks = row.metrics.clicks;
      var impressions = row.metrics.impressions;
      var campName = row.campaign.name;
      var adGroupId = row.adGroup.id;
      var adGroupName = row.adGroup.name;

      totalWaste += cost;

      Logger.log('Zero-conv placement: ' + placementUrl
        + ' | Cost: ' + cost.toFixed(2)
        + ' | Clicks: ' + clicks
        + ' | Campaign: ' + campName);

      excluded.push({
        url: placementUrl,
        cost: cost.toFixed(2),
        clicks: clicks,
        impressions: impressions,
        campaign: campName,
        adGroup: adGroupName,
        adGroupId: adGroupId
      });

      // Exclude at ad group level
      if (!CONFIG.TEST_MODE) {
        var adGroupIter = AdsApp.adGroups().withIds([adGroupId]).get();
        if (adGroupIter.hasNext()) {
          var adGroup = adGroupIter.next();
          adGroup.display().newPlacementExclusionBuilder()
            .withUrl(placementUrl)
            .build();
        }
      }
    }

    // Also exclude suspicious patterns from all campaigns
    var suspiciousExcluded = 0;
    if (!CONFIG.TEST_MODE) {
      var campIter = AdsApp.campaigns()
        .withCondition('Status = ENABLED')
        .get();

      while (campIter.hasNext()) {
        var camp = campIter.next();
        for (var p = 0; p < CONFIG.SUSPICIOUS_PATTERNS.length; p++) {
          camp.display().newPlacementExclusionBuilder()
            .withUrl(CONFIG.SUSPICIOUS_PATTERNS[p])
            .build();
          suspiciousExcluded++;
        }
      }
    }

    Logger.log('Zero-conversion placements found: ' + excluded.length);
    Logger.log('Total wasted spend: ' + totalWaste.toFixed(2));
    Logger.log('Suspicious pattern exclusions: ' + suspiciousExcluded);

    // Email report
    if (excluded.length > 0 && !CONFIG.TEST_MODE && CONFIG.EMAIL !== 'contact@yourdomain.com') {
      var lines = [
        'Date: ' + today,
        'Account: ' + AdsApp.currentAccount().getName(),
        'Period: ' + CONFIG.DATE_RANGE,
        'Placements excluded: ' + excluded.length,
        'Total wasted spend: ' + totalWaste.toFixed(2),
        '',
        '=== Zero-Conversion Placements ==='
      ];

      for (var j = 0; j < excluded.length; j++) {
        var e = excluded[j];
        lines.push(e.url
          + ' | Cost: ' + e.cost
          + ' | Clicks: ' + e.clicks
          + ' | ' + e.campaign + ' > ' + e.adGroup);
      }

      lines.push('');
      lines.push('Note: These placements had ' + CONFIG.MIN_CLICKS + '+ clicks and '
        + CONFIG.COST_THRESHOLD + '+ spend with zero conversions, used as a proxy for high bounce rate.');

      MailApp.sendEmail(
        CONFIG.EMAIL,
        'Bounce Proxy Alert — ' + excluded.length + ' placement(s) excluded (' + totalWaste.toFixed(2) + ' wasted)',
        lines.join('\n')
      );
    }

  } catch (e) {
    Logger.log('FATAL ERROR: ' + e.message);
    if (!CONFIG.TEST_MODE && CONFIG.EMAIL !== 'contact@yourdomain.com') {
      MailApp.sendEmail(CONFIG.EMAIL, 'High Bounce Placement Pauser — Error', e.message);
    }
  }
}

function createLabelIfNeeded_(name) {
  if (!AdsApp.labels().withCondition("Name = '" + name + "'").get().hasNext()) {
    AdsApp.createLabel(name);
  }
}
