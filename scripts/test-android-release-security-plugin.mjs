import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const generated = process.argv.includes("--generated");

if (generated) {
  const gradleSource = await fs.readFile(
    new URL("../android/app/build.gradle", import.meta.url),
    "utf8",
  );
  const mainManifest = await fs.readFile(
    new URL("../android/app/src/main/AndroidManifest.xml", import.meta.url),
    "utf8",
  );
  const debugManifest = await fs.readFile(
    new URL("../android/app/src/debug/AndroidManifest.xml", import.meta.url),
    "utf8",
  );

  assert.match(mainManifest, /android:allowBackup="false"/);
  assert.match(mainManifest, /android:usesCleartextTraffic="false"/);
  assert.doesNotMatch(mainManifest, /android\.permission\.SYSTEM_ALERT_WINDOW/);
  assert.match(debugManifest, /android:usesCleartextTraffic="true"/);
  assert.match(debugManifest, /tools:replace="android:usesCleartextTraffic"/);
  assert.match(debugManifest, /android\.permission\.SYSTEM_ALERT_WINDOW/);
  assert.match(gradleSource, /def releaseSigningConfigured/);
  assert.match(gradleSource, /if \(releaseSigningConfigured\) \{\s*release \{/);
  assert.match(
    gradleSource,
    /release \{\s*if \(releaseSigningConfigured\) \{\s*signingConfig signingConfigs\.release/,
  );
  assert.match(gradleSource, /tasks\.register\("verifyReleaseSigning"\)/);
  assert.match(
    gradleSource,
    /tasks\.matching \{ it\.name == "assembleRelease" \|\| it\.name == "bundleRelease" \}/,
  );
  assert.match(gradleSource, /Academy API base URL must be an HTTPS origin/);
  console.log("ANDROID_CNG_SECURITY=PASS assertions=12");
} else {
  const require = createRequire(import.meta.url);
  const Module = require("node:module");
  const originalLoad = Module._load;
  let dangerousMod;
  Module._load = function (request, parent, isMain) {
    if (request === "@expo/config-plugins") {
      return {
        withAndroidManifest: (config, action) => {
          const mod = {
            modResults: {
              manifest: {
                "uses-permission": [
                  {
                    $: {
                      "android:name": "android.permission.SYSTEM_ALERT_WINDOW",
                    },
                  },
                  { $: { "android:name": "android.permission.INTERNET" } },
                ],
                application: [{ $: {} }],
              },
            },
          };
          action(mod);
          config.manifest = mod.modResults;
          return config;
        },
        withAppBuildGradle: (config, action) => {
          const mod = { modResults: { contents: config.gradleSource } };
          action(mod);
          config.gradleSource = mod.modResults.contents;
          return config;
        },
        withDangerousMod: (config, [, action]) => {
          dangerousMod = action;
          return config;
        },
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  try {
    const plugin = require("../plugins/with-android-release-security.js");
    const gradleFixture = [
      "    signingConfigs {",
      "        debug {",
      "            storeFile file('debug.keystore')",
      "            storePassword 'android'",
      "            keyAlias 'androiddebugkey'",
      "            keyPassword 'android'",
      "        }",
      "    }",
      "android {",
      "    buildTypes {",
      "        release {",
      "            // Caution! In production, you need to generate your own keystore file.",
      "            // see https://reactnative.dev/docs/signed-apk-android.",
      "            signingConfig signingConfigs.debug",
      "        }",
      "    }",
      "}",
      "",
    ].join("\n");
    const config = plugin({ gradleSource: gradleFixture });
    assert.equal(
      config.manifest.manifest.application[0].$["android:allowBackup"],
      "false",
    );
    assert.deepEqual(
      config.manifest.manifest["uses-permission"].map(
        (item) => item.$["android:name"],
      ),
      ["android.permission.INTERNET"],
    );
    assert.equal(
      config.manifest.manifest.application[0].$["android:usesCleartextTraffic"],
      "false",
    );
    assert.match(config.gradleSource, /def releaseSigningConfigured/);
    assert.match(config.gradleSource, /signingConfig signingConfigs\.release/);
    assert.match(
      config.gradleSource,
      /release \{\s*if \(releaseSigningConfigured\) \{\s*signingConfig signingConfigs\.release/,
    );
    assert.match(
      config.gradleSource,
      /tasks\.register\("verifyReleaseSigning"\)/,
    );
    assert.match(config.gradleSource, /assembleRelease.*bundleRelease/);
    assert.match(config.gradleSource, /EXPO_PUBLIC_NABUUMA_API_BASE_URL/);
    assert.match(
      config.gradleSource,
      /Academy API base URL must be an HTTPS origin/,
    );

    const root = await fs.mkdtemp(
      path.join(os.tmpdir(), "nabuuma-android-security-"),
    );
    try {
      await dangerousMod({ modRequest: { platformProjectRoot: root } });
      const debugManifest = await fs.readFile(
        path.join(root, "app/src/debug/AndroidManifest.xml"),
        "utf8",
      );
      assert.match(debugManifest, /android:usesCleartextTraffic="true"/);
      assert.match(
        debugManifest,
        /tools:replace="android:usesCleartextTraffic"/,
      );
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
    console.log("ANDROID_RELEASE_SECURITY_PLUGIN=PASS assertions=12");
  } finally {
    Module._load = originalLoad;
  }
}
