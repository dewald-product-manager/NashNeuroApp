// Config plugin: nothing the app stores may leave the device by backup or transfer.
//
// android:allowBackup="false" alone is not enough. On Android 12+ a
// phone-to-phone transfer still follows the data-extraction rules, and the
// expo-secure-store defaults exclude only the keystore, so anything else (for
// example a cached document) would move to the new phone. These rules exclude
// every storage domain from both cloud backup and device transfer.

const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const DOMAINS = ['root', 'file', 'database', 'sharedpref', 'external'];
const excludeAll = (indent) =>
  DOMAINS.map((domain) => `${indent}<exclude domain="${domain}" path="." />`).join('\n');

const DATA_EXTRACTION_RULES = `<?xml version="1.0" encoding="utf-8"?>
<!-- Android 12 and higher: no cloud backup and no device-to-device transfer of app data. -->
<data-extraction-rules>
  <cloud-backup>
${excludeAll('    ')}
  </cloud-backup>
  <device-transfer>
${excludeAll('    ')}
  </device-transfer>
</data-extraction-rules>
`;

const FULL_BACKUP_CONTENT = `<?xml version="1.0" encoding="utf-8"?>
<!-- Android 11 and lower: no auto backup of app data. -->
<full-backup-content>
${excludeAll('  ')}
</full-backup-content>
`;

function withNoBackup(config) {
  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const xmlDir = path.join(cfg.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'xml');
      fs.mkdirSync(xmlDir, { recursive: true });
      fs.writeFileSync(path.join(xmlDir, 'nns_data_extraction_rules.xml'), DATA_EXTRACTION_RULES);
      fs.writeFileSync(path.join(xmlDir, 'nns_backup_rules.xml'), FULL_BACKUP_CONTENT);
      return cfg;
    },
  ]);

  return withAndroidManifest(config, (cfg) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    application.$['android:allowBackup'] = 'false';
    application.$['android:fullBackupContent'] = '@xml/nns_backup_rules';
    application.$['android:dataExtractionRules'] = '@xml/nns_data_extraction_rules';
    return cfg;
  });
}

module.exports = withNoBackup;
