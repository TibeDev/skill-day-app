# Release Guide

## Project release configuration

- Repository: `TibeDev/skill-day-app`
- Version source of truth: `package.json` (`version`).
- Version format: semantic versioning (`MAJOR.MINOR.PATCH`).
- Git tag format: `v<version>`, for example `v0.1.0`.
- Default release branch: `main`.
- Android app ID: `com.skillday.app`.
- Android version name: keep equal to the `package.json` version.
- Android version code: increment by one for every release.

The release workflow is `.github/workflows/release.yml`. Pushing a `v*` tag runs tests, builds the web app, builds the Android debug APK, creates the GitHub release, and attaches the APK. A second job on macOS builds an unsigned iOS `.ipa` and attaches it to the same release.

## Supported release types

### Stable

- Version: `MAJOR.MINOR.PATCH`
- Tag: `vMAJOR.MINOR.PATCH`
- Target branch: `main`
- GitHub release: not a pre-release
- Artifact: debug APK for sideloading, clearly labeled as a debug build
- Artifact: unsigned iOS `.ipa`, installable only after re-signing
- Workflow: `Release`

The project is experimental. A GitHub release is not a Play Store or App Store release. The APK is not production-signed, and the iOS `.ipa` is unsigned.

No beta, alpha, release-candidate, or nightly channels are configured.

## Release procedure

Run from the repository root.

1. Confirm you are on `main` and the working tree has no unintended changes.

   ```bash
   git status
   git branch --show-current
   git pull --ff-only origin main
   ```

2. Choose the next semantic version from the changes since the previous tag.

3. Update the version.

   ```bash
   npm version <version> --no-git-tag-version
   ```

   Then update `android/app/build.gradle`:

   - Set `versionName` to `<version>`.
   - Increment `versionCode` by one.

4. Run the checks locally.

   ```bash
   npm test
   npm run build
   ```

5. Commit and push the release changes.

   ```bash
   git add package.json package-lock.json android/app/build.gradle RELEASE_GUIDE.md
   git commit -m "chore(release): v<version>"
   git push origin main
   ```

6. Create and push the tag.

   ```bash
   git tag "v<version>"
   git push origin "v<version>"
   ```

   The `Release` workflow starts automatically. It fails if the tag does not match `package.json`.

7. Watch the workflow.

   ```bash
   gh run list --workflow Release --limit 1
   gh run watch
   ```

8. Verify the release.

   ```bash
   git ls-remote --tags origin "v<version>"
   gh release view "v<version>" --repo TibeDev/skill-day-app
   gh release download "v<version>" --repo TibeDev/skill-day-app --dir /tmp/skill-day-release-check
   ```

   Check that:

   - The tag exists remotely and points at the release commit.
   - The GitHub release exists and is marked latest.
   - The release is not a pre-release.
   - `skill-day-<version>-debug.apk` is attached.
   - `skill-day-<version>-unsigned.ipa` is attached.
   - The APK installs and launches on Android.
   - The `.ipa` is unsigned; install it only after re-signing with a tool such as Sideloadly or AltStore.

   ```bash
   adb install -r /tmp/skill-day-release-check/skill-day-<version>-debug.apk
   adb shell monkey -p com.skillday.app 1
   ```

## Manual fallback

If the workflow cannot run, build and publish manually:

```bash
npx cap sync android
cd android
./gradlew assembleDebug
cd ..
cp android/app/build/outputs/apk/debug/app-debug.apk "skill-day-<version>-debug.apk"
gh release create "v<version>" \
  --repo TibeDev/skill-day-app \
  --title "Skill Day v<version>" \
  --generate-notes \
  --latest \
  "skill-day-<version>-debug.apk"
rm "skill-day-<version>-debug.apk"
```

## Known limitations

- No release signing configuration exists. Do not call the attached APK production-ready or upload it to a store.
- The iOS `.ipa` is unsigned. It does not install directly on a device; it must be re-signed first. No App Store or TestFlight upload is configured.
- No changelog file is maintained. GitHub generates release notes from commits since the previous tag.
- The APK is signed with the GitHub Actions runner's debug keystore. This differs from a locally built debug APK, so `adb install -r` over a local debug install fails with a signature mismatch. Uninstall first, which wipes app data, or use a locally built APK for updates.
