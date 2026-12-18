## Google Play Store & Android Release Checklist

Use this checklist whenever releasing a new version of **ShopLease** (`com.himanshu.shoplease`) from this repository to Android Studio / Google Play Console.

## 1. Automatic Versioning (Single Source of Truth)
- Update `"version"` in `package.json` (for example `1.0.3` -> `1.0.4` or `1.1.0`).
- `vite.config.ts` automatically exposes it to the Web & Mobile UI (`__APP_VERSION__`).
- `android/app/build.gradle` automatically reads `package.json` and computes:
  - `versionName` = `"1.0.3"`
  - `versionCode` = `major * 10000 + minor * 100 + patch` (e.g. `1.0.3` -> `10003`, `1.1.0` -> `10100`).
- **Rule:** Always bump `"version"` in `package.json` before generating a Play Store release so `versionCode` strictly increases.

## 2. Build & Sync Before Opening Android Studio
```bash
npm install
npm run build
npx cap sync android
```
Then open the `android/` folder in Android Studio.

## 3. One-Time Firebase + Google Sign-In Setup for APK / Play Store
Email/password login works out of the box. To enable **Continue with Google** inside the native Android app:
1. Open **Firebase Console → Project Settings → Your apps → Add Android app** with package name `com.himanshu.shoplease`.
2. Add **both** SHA-1 fingerprints:
   - Your local **Debug / Upload Key SHA-1** (`./gradlew signingReport` inside `android/`).
   - Your **Google Play App Signing SHA-1** (Play Console → *Release → Setup → App integrity*).
3. Enable **Google** under **Firebase Console → Authentication → Sign-in method**.
4. Download `google-services.json` and place it in `android/app/google-services.json` (gitignored by default so project configs stay local; JS also passes `firebaseConfig.oAuthClientId` automatically).

## 4. Play Store Build & Policy Requirements
- **Bundle Format:** Play Store requires a signed **Android App Bundle (`.aab`)**, produced by `./gradlew bundleRelease` (or GitHub Actions `shoplease-release-aab` / `shoplease-production-aab`).
- **Keystore Safety:** Keep your `.jks` upload keystore backed up outside the repo and never commit keystore passwords.
- **Privacy Policy:** Host `PRIVACY_POLICY.md` at a public HTTPS URL (e.g., GitHub Pages or your website) and paste that URL in Play Console → *App content → Privacy policy*. ShopLease also includes an in-app Privacy Policy viewer on the Sign-In screen and Settings.
- **Data Safety Form (Play Console):**
  - Account info (Name, Email) — collected for app functionality & authentication (not shared with advertisers, encrypted in transit).
  - App activity / user-generated property & financial records — stored in Cloud Firestore for your workspace.
- **Permissions Justification:**
  - `POST_NOTIFICATIONS` (Android 13+): Optional, only prompted when the user turns on Offline Phone Reminders.
  - `WRITE_EXTERNAL_STORAGE` (`maxSdkVersion="28"`): Legacy fallback only; Android 10+ uses `MediaStore.Downloads` with no runtime storage popup.
  - No `USE_EXACT_ALARM`, `SCHEDULE_EXACT_ALARM`, or `MANAGE_EXTERNAL_STORAGE` permission is requested.
