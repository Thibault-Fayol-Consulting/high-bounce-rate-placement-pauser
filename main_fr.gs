/**
 * --------------------------------------------------------------------------
 * High Bounce Rate Placement Pauser — Script Google Ads pour PME
 * --------------------------------------------------------------------------
 * Identifie les emplacements Display/Video avec depense elevee et zero
 * conversion (proxy pour taux de rebond eleve) et les exclut.
 * Les scripts Google Ads ne peuvent pas acceder directement aux donnees
 * de rebond GA4, donc ce script utilise les emplacements sans conversion
 * comme indicateur fiable.
 *
 * Auteur :  Thibault Fayol — Consultant SEA PME
 * Site :    https://thibaultfayol.com
 * Licence : MIT
 * --------------------------------------------------------------------------
 */

var CONFIG = {
  // -- General --
  TEST_MODE: true,                          // Passer a false pour appliquer
  EMAIL: 'contact@votredomaine.com',        // Destinataire des alertes

  // -- Seuils --
  MIN_CLICKS: 20,                           // Clics min pour evaluer un emplacement
  COST_THRESHOLD: 10.00,                    // Depense min (devise du compte) pour signaler
  DATE_RANGE: 'LAST_30_DAYS',              // Periode d analyse

  // -- Labels --
  EXCLUSION_LABEL: 'High_Bounce_Exclu',

  // -- Patterns suspects (toujours exclus) --
  SUSPICIOUS_PATTERNS: [
    'mobileapp::',
    'anonymous.google',
    'adsenseformobileapps.com'
  ]
};

function main() {
  try {
    var today = Utilities.formatDate(new Date(), AdsApp.currentAccount().getTimeZone(), 'yyyy-MM-dd');
    Logger.log('High Bounce Placement Pauser — execution du ' + today);

    createLabelIfNeeded_(CONFIG.EXCLUSION_LABEL);

    var costThresholdMicros = CONFIG.COST_THRESHOLD * 1000000;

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

      Logger.log('Emplacement sans conversion : ' + placementUrl
        + ' | Cout : ' + cost.toFixed(2)
        + ' | Clics : ' + clicks
        + ' | Campagne : ' + campName);

      excluded.push({
        url: placementUrl,
        cost: cost.toFixed(2),
        clicks: clicks,
        impressions: impressions,
        campaign: campName,
        adGroup: adGroupName,
        adGroupId: adGroupId
      });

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

    Logger.log('Emplacements sans conversion : ' + excluded.length);
    Logger.log('Depense gaspillee totale : ' + totalWaste.toFixed(2));

    if (excluded.length > 0 && !CONFIG.TEST_MODE && CONFIG.EMAIL !== 'contact@votredomaine.com') {
      var lines = [
        'Date : ' + today,
        'Compte : ' + AdsApp.currentAccount().getName(),
        'Periode : ' + CONFIG.DATE_RANGE,
        'Emplacements exclus : ' + excluded.length,
        'Depense gaspillee : ' + totalWaste.toFixed(2),
        '',
        '=== Emplacements sans conversion ==='
      ];

      for (var j = 0; j < excluded.length; j++) {
        var e = excluded[j];
        lines.push(e.url
          + ' | Cout : ' + e.cost
          + ' | Clics : ' + e.clicks
          + ' | ' + e.campaign + ' > ' + e.adGroup);
      }

      lines.push('');
      lines.push('Note : Ces emplacements avaient ' + CONFIG.MIN_CLICKS + '+ clics et '
        + CONFIG.COST_THRESHOLD + '+ de depense sans aucune conversion (proxy pour taux de rebond eleve).');

      MailApp.sendEmail(
        CONFIG.EMAIL,
        'Alerte Rebond — ' + excluded.length + ' emplacement(s) exclu(s) (' + totalWaste.toFixed(2) + ' gaspille)',
        lines.join('\n')
      );
    }

  } catch (e) {
    Logger.log('ERREUR FATALE : ' + e.message);
    if (!CONFIG.TEST_MODE && CONFIG.EMAIL !== 'contact@votredomaine.com') {
      MailApp.sendEmail(CONFIG.EMAIL, 'High Bounce Placement Pauser — Erreur', e.message);
    }
  }
}

function createLabelIfNeeded_(name) {
  if (!AdsApp.labels().withCondition("Name = '" + name + "'").get().hasNext()) {
    AdsApp.createLabel(name);
  }
}
