#!/usr/bin/env bash
#
# Builds the Android release APK and leaves a copy at ./app_release.apk.
#
#   ./build_release.sh                # build
#   ./build_release.sh --offline      # any extra argument goes straight to Gradle
#
# The native Android project is generated with Expo prebuild on the first run
# (android/ is gitignored), then Gradle builds the release variant.
#
# Unlike the debug build, this strips native libraries and bundles the JS in
# production mode (NODE_ENV=production, so .env.production is loaded), which is
# what brings the size down to roughly an Expo/EAS production APK.
#
# Signing: the Expo-generated Gradle project signs release with the checked-in
# debug.keystore, so the APK installs fine for testing. For Play Store uploads,
# generate a real keystore and point signingConfigs.release at it.
#
# Three machine-specific things this handles:
#   * A JDK. The default `java` can be 8, which Gradle rejects. The first JDK
#     found that is 17 or newer is used; an existing JAVA_HOME wins if it qualifies.
#   * The Android SDK. ANDROID_HOME is exported and written to android/local.properties.
#   * Where the APK landed. The copy gets one name in one place instead of being
#     hunted for under build/outputs.

set -euo pipefail

cd "$(dirname "$0")"

DEST=app_release.apk
MODULE=${MODULE:-app}
ANDROID_DIR=android

java_major() {
  "$1" -version 2>&1 | awk -F'"' '/version/ { print $2; exit }' |
    awk -F. '{ print ($1 == 1 ? $2 : $1) }'
}

pick_java_home() {
  if [ -n "${JAVA_HOME:-}" ] && [ -x "$JAVA_HOME/bin/java" ] &&
    [ "$(java_major "$JAVA_HOME/bin/java")" -ge 17 ] 2>/dev/null; then
    printf '%s\n' "$JAVA_HOME"
    return 0
  fi

  for candidate in \
    "/Applications/Android Studio.app/Contents/jbr/Contents/Home" \
    /usr/local/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home \
    /usr/local/opt/openjdk \
    /opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home \
    /opt/homebrew/opt/openjdk \
    "$HOME"/Library/Java/JavaVirtualMachines/*/Contents/Home; do
    [ -x "$candidate/bin/java" ] || continue
    if [ "$(java_major "$candidate/bin/java")" -ge 17 ] 2>/dev/null; then
      printf '%s\n' "$candidate"
      return 0
    fi
  done

  return 1
}

pick_android_sdk() {
  for candidate in \
    "${ANDROID_HOME:-}" \
    "${ANDROID_SDK_ROOT:-}" \
    "$HOME/Library/Android/sdk" \
    /usr/local/share/android-sdk \
    /opt/homebrew/share/android-commandlinetools; do
    [ -n "$candidate" ] || continue
    if [ -d "$candidate/platforms" ] && [ -d "$candidate/build-tools" ]; then
      printf '%s\n' "$candidate"
      return 0
    fi
  done

  return 1
}

if JDK=$(pick_java_home); then
  export JAVA_HOME="$JDK"
  echo "JDK: $JAVA_HOME (Java $(java_major "$JAVA_HOME/bin/java"))"
else
  echo "No JDK 17 or newer found; using the java on PATH (Gradle will refuse it)." >&2
fi

if SDK=$(pick_android_sdk); then
  export ANDROID_HOME="$SDK"
  export ANDROID_SDK_ROOT="$SDK"
  echo "Android SDK: $ANDROID_HOME"
else
  echo "No Android SDK found; set ANDROID_HOME or install the SDK with platforms/build-tools." >&2
  exit 1
fi

if [ ! -x "$ANDROID_DIR/gradlew" ]; then
  echo "Generating the Android project with Expo prebuild…"
  CI=1 pnpm exec expo prebuild --platform android --no-install
fi

if ! grep -q '^sdk\.dir=' "$ANDROID_DIR/local.properties" 2>/dev/null; then
  printf 'sdk.dir=%s\n' "$ANDROID_HOME" >> "$ANDROID_DIR/local.properties"
fi

# Release bundles the JS in production mode, which also selects .env.production.
export NODE_ENV=production

echo "Building assembleRelease…"
(
  cd "$ANDROID_DIR"
  ./gradlew assembleRelease "$@"
)

APK=""
for f in "$ANDROID_DIR/$MODULE"/build/outputs/apk/release/*.apk; do
  if [ -f "$f" ]; then
    APK=$f
    break
  fi
done

# A project whose application module is not called `app` still gets a usable result.
if [ -z "$APK" ]; then
  for f in "$ANDROID_DIR"/*/build/outputs/apk/release/*.apk; do
    if [ -f "$f" ]; then
      APK=$f
      break
    fi
  done
fi

if [ -z "$APK" ]; then
  echo "Build finished but no release APK was found under $ANDROID_DIR/$MODULE/build/outputs/apk/release/." >&2
  exit 1
fi

cp -f "$APK" "$DEST"

printf '\nAPK:     %s (%s)\n' "$PWD/$DEST" "$(du -h "$DEST" | cut -f1)"
printf 'Install: adb install -r %s\n' "$PWD/$DEST"
