// react-native-sensors@7.3.6 ships android/build.gradle calling jcenter()
// twice, a repository shut down for years - modern Gradle (this project is
// on 9.3.1) doesn't have the method at all, so any build fails immediately.
// patch-package couldn't generate a patch for this on Windows (its temp-dir
// npm install spawn fails here), so this idempotent postinstall script
// does the same fix directly instead.
const fs = require('fs');
const path = require('path');

const target = path.join(__dirname, '..', 'node_modules', 'react-native-sensors', 'android', 'build.gradle');

if (!fs.existsSync(target)) process.exit(0); // not installed (e.g. iOS-only CI) - nothing to patch

const original = fs.readFileSync(target, 'utf8');
if (!original.includes('jcenter()')) process.exit(0); // already patched or upstream fixed it

// Duplicate mavenCentral() entries in one repositories{} block are harmless
// (Gradle just checks the same repo twice), so a blanket swap is safe even
// though one of the two occurrences sits in a block that already has it.
fs.writeFileSync(target, original.replace(/jcenter\(\)/g, 'mavenCentral()'));
console.log('[patch-native-deps] Patched react-native-sensors/android/build.gradle (jcenter() -> mavenCentral())');
