const fs = require('node:fs/promises');
const path = require('node:path');
const {
  withAndroidManifest,
  withAppBuildGradle,
  withDangerousMod,
} = require('@expo/config-plugins');

const DEBUG_MANIFEST = [
  '<manifest xmlns:android="http://schemas.android.com/apk/res/android"',
  '    xmlns:tools="http://schemas.android.com/tools">',
  '    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />',
  '    <application android:usesCleartextTraffic="true" tools:targetApi="28"',
  '        tools:replace="android:usesCleartextTraffic" />',
  '</manifest>',
  '',
].join('\n');

function withAndroidReleaseSecurity(config) {
  config = withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    const application = manifest.application?.[0];
    if (!application) throw new Error('Android manifest is missing its application element');
    for (const permissionTag of ['uses-permission', 'uses-permission-sdk-23']) {
      if (Array.isArray(manifest[permissionTag])) {
        manifest[permissionTag] = manifest[permissionTag].filter(
          (permission) => permission.$?.['android:name'] !== 'android.permission.SYSTEM_ALERT_WINDOW'
        );
      }
    }
    application.$ = application.$ || {};
    application.$['android:allowBackup'] = 'false';
    application.$['android:usesCleartextTraffic'] = 'false';
    return mod;
  });

  config = withAppBuildGradle(config, (mod) => {
    const source = mod.modResults.contents;
    if (!source.includes("storeFile file('debug.keystore')")) {
      throw new Error('Unexpected Android signing configuration; refusing unsafe Gradle rewrite');
    }

    let updated = source.replace(
      /    signingConfigs \{\s*debug \{\s*storeFile file\('debug\.keystore'\)\s*storePassword 'android'\s*keyAlias 'androiddebugkey'\s*keyPassword 'android'\s*\}\s*\}/m,
      [
        '    signingConfigs {',
        '        debug {',
        "            storeFile file('debug.keystore')",
        "            storePassword 'android'",
        "            keyAlias 'androiddebugkey'",
        "            keyPassword 'android'",
        '        }',
        '        if (releaseSigningConfigured) {',
        '            release {',
        '                storeFile file(releaseStoreFile)',
        '                storePassword releaseStorePassword',
        '                keyAlias releaseKeyAlias',
        '                keyPassword releaseKeyPassword',
        '            }',
        '        }',
        '    }',
      ].join('\n')
    );
    if (updated === source) throw new Error('Could not safely locate Android signingConfigs block');

    updated = updated.replace(
      /        release \{\s*\/\/ Caution! In production, you need to generate your own keystore file\.\s*\/\/ see https:\/\/reactnative\.dev\/docs\/signed-apk-android\.\s*signingConfig signingConfigs\.debug/m,
      [
        '        release {',
        '            if (releaseSigningConfigured) {',
        '                signingConfig signingConfigs.release',
        '            }',
      ].join('\n')
    );
    if (updated === source) {
      throw new Error('Could not safely remove debug signing from the release build type');
    }

    const prelude = [
      "def releaseStoreFile = findProperty('MYAPP_UPLOAD_STORE_FILE') ?: System.getenv('MYAPP_UPLOAD_STORE_FILE')",
      "def releaseStorePassword = findProperty('MYAPP_UPLOAD_STORE_PASSWORD') ?: System.getenv('MYAPP_UPLOAD_STORE_PASSWORD')",
      "def releaseKeyAlias = findProperty('MYAPP_UPLOAD_KEY_ALIAS') ?: System.getenv('MYAPP_UPLOAD_KEY_ALIAS')",
      "def releaseKeyPassword = findProperty('MYAPP_UPLOAD_KEY_PASSWORD') ?: System.getenv('MYAPP_UPLOAD_KEY_PASSWORD')",
      'def releaseSigningConfigured = [releaseStoreFile, releaseStorePassword, releaseKeyAlias, releaseKeyPassword].every { it != null && !it.toString().trim().isEmpty() }',
      '',
    ].join('\n');
    updated = updated.replace('android {', prelude + 'android {');

    updated += [
      '',
      'tasks.register("verifyReleaseSigning") {',
      '    doLast {',
      '        def requiredPublicConfig = [',
      "            'EXPO_PUBLIC_AUTH0_DOMAIN': System.getenv('EXPO_PUBLIC_AUTH0_DOMAIN'),",
      "            'EXPO_PUBLIC_AUTH0_AUDIENCE': System.getenv('EXPO_PUBLIC_AUTH0_AUDIENCE'),",
      "            'EXPO_PUBLIC_AUTH0_CLIENT_ID': System.getenv('EXPO_PUBLIC_AUTH0_CLIENT_ID'),",
      "            'EXPO_PUBLIC_NABUUMA_API_BASE_URL': System.getenv('EXPO_PUBLIC_NABUUMA_API_BASE_URL')",
      '        ]',
      '        def missingPublicConfig = requiredPublicConfig.findAll { key, value -> value == null || value.toString().trim().isEmpty() }.keySet()',
      '        if (!missingPublicConfig.isEmpty()) throw new GradleException("Release public configuration is missing: " + missingPublicConfig.join(", "))',
      '        try {',
      "            def apiUri = new java.net.URI(requiredPublicConfig['EXPO_PUBLIC_NABUUMA_API_BASE_URL'].toString())",
      "            if (apiUri.scheme != 'https' || !apiUri.host || apiUri.userInfo || apiUri.query || apiUri.fragment || (apiUri.path && apiUri.path != '/')) throw new GradleException('Academy API base URL must be an HTTPS origin without credentials, path, query, or fragment')",
      '        } catch (java.net.URISyntaxException ignored) {',
      "            throw new GradleException('Academy API base URL is not a valid URI')",
      '        }',
      '        def required = [',
      "            'MYAPP_UPLOAD_STORE_FILE': releaseStoreFile,",
      "            'MYAPP_UPLOAD_STORE_PASSWORD': releaseStorePassword,",
      "            'MYAPP_UPLOAD_KEY_ALIAS': releaseKeyAlias,",
      "            'MYAPP_UPLOAD_KEY_PASSWORD': releaseKeyPassword",
      '        ]',
      '        def missing = required.findAll { key, value -> value == null || value.toString().trim().isEmpty() }.keySet()',
      '        if (!missing.isEmpty()) {',
      '            throw new GradleException("Release signing is not configured. Missing required signing inputs: " + missing.join(", "))',
      '        }',
      '        def releaseKeystore = file(releaseStoreFile).canonicalFile',
      '        def debugKeystore = file("debug.keystore").canonicalFile',
      '        if (releaseKeystore == debugKeystore) throw new GradleException("Release signing must not use the Android debug keystore")',
      '        if (!releaseKeystore.isFile()) throw new GradleException("Configured release keystore file does not exist")',
      '    }',
      '}',
      'tasks.matching { it.name == "assembleRelease" || it.name == "bundleRelease" }.configureEach {',
      '    dependsOn(tasks.named("verifyReleaseSigning"))',
      '}',
      '',
    ].join('\n');
    mod.modResults.contents = updated;
    return mod;
  });

  config = withDangerousMod(config, ['android', async (mod) => {
    const manifestPath = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'debug', 'AndroidManifest.xml');
    await fs.mkdir(path.dirname(manifestPath), { recursive: true });
    await fs.writeFile(manifestPath, DEBUG_MANIFEST, 'utf8');
    return mod;
  }]);

  return config;
}

module.exports = withAndroidReleaseSecurity;
