const fs = require("node:fs");
const path = require("node:path");

const expoRoot = path.dirname(require.resolve("expo/package.json"));
const autolinkingManifest = require.resolve("expo-modules-autolinking/package.json", { paths: [expoRoot] });

// Expo SDK 58's autolinker gives the Swift scanner five seconds during the Xcode build.
if (require(autolinkingManifest).version === "58.1.0") {
  const scanner = path.join(path.dirname(autolinkingManifest), "build/platforms/apple/moduleScanner.js");
  const source = fs.readFileSync(scanner, "utf8");
  const original = "timeout: 5000";
  const extended = "timeout: 30000";
  if (source.includes(original)) {
    fs.writeFileSync(scanner, source.replace(original, extended));
  } else if (!source.includes(extended)) {
    throw new Error("Expo's iOS module scanner changed. Review the build timeout workaround.");
  }
}
