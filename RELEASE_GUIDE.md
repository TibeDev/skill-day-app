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

There are currently no GitHub Actions workflows, release scripts, or signed release builds in this repository. Releases are created manually.

## Supported release types

### Stable

- Version: `MAJOR.MINOR.PATCH`
- Tag: `vMAJOR.MINOR.PATCH`
- Target branch: `main`
- GitHub release: not a pre-release
- Artifact: debug APK for sideloading, clearly labeled as a debug build

The project is experimental. A GitHub release is not a Play Store release, and the APK is not production-signed.

No beta, alpha, release-candidate, or nightly channels are configured.

## Release procedure

Run from the repository root.

1. Confirm you are on `main` and the working tree has no unintended changes.

   ```bash
   git status
   git branch --show-current
   git pull --ff-only origin main
   ```

2. Choose the next semantic version from `package.json` and the changes since the previous tag.

3. Update the version in:

   - `package.json`
   - `package-lock.json` (if present)
   - `android/app/build.gradle`: `versionName`
   - `android/app/build.gradle`: `versionCode` (increment by one)

4. Run the checks.

   ```bash
   npm test
   npm run build
   ```

5. Build the Android shell and APK.

   ```bash
   npx cap sync android
   cd android
   ./gradlew assembleDebug
   cd ..
   ```

6. Copy the APK to a release-named file.

   ```bash
   cp android/app/build/outputs/apk/debug/app-debug.apk "skill-day-<version>-debug.apk"
   ```

7. Commit the release changes.

   ```bash
   git add package.json package-lock.json android/app/build.gradle RELEASE_GUIDE.md
   git commit -m "chore(release): v<version>"
   ```

8. Push the release commit and create the tag.

   ```bash
   git push origin main
   git tag "v<version>"
   git push origin "v<version>"
   ```

9. Create the GitHub release and attach the APK.

   ```bash
   gh release create "v<version>" \
     --repo TibeDev/skill-day-app \
     --title "Skill Day v<version>" \
     --notes-file <release-notes-file> \
     --latest \
     "skill-day-<version>-debug.apk"
   ```

   Draft user-facing notes first, grouped where applicable:

   - New features
   - Improvements
   - Bug fixes
   - Breaking changes
   - Deprecations and removals
   - Security
   - Maintenance

   Add upgrade or migration notes only when users must do something.

10. Remove the copied APK after the release is published.

    ```bash
    rm "skill-day-<version>-debug.apk"
    ```

## Verification

Confirm all of the following:

```bash
git ls-remote --tags origin "v<version>"
gh release view "v<version>" --repo TibeDev/skill-day-app
gh release download "v<version>" --repo TibeDev/skill-day-app --dir /tmp/skill-day-release-check
```

Check that:

- The tag exists remotely and points at the release commit.
- The GitHub release exists.
- The release is marked latest and is not a pre-release.
- `skill-day-<version>-debug.apk` is attached.
- The APK installs and launches on Android.

```bash
adb install -r /tmp/skill-day-release-check/skill-day-<version>-debug.apk
adb shell monkey -p com.skillday.app 1
```

## Known limitations

- No release signing configuration exists. Do not call the attached APK production-ready or upload it to a store.
- No CI verifies builds or publishes releases. Every release is manual.
- No changelog file is maintained. Release notes come from the commit history since the previous tag.
