# ShopLease: Branch-Based Android CI/CD Requirements

Repo: `shoplease-test`
Stack: Vite + React web app, wrapped with Capacitor (Android), Firebase (Auth/Firestore), GitHub Actions.

---

## 1. Pipeline Overview & Branch Strategy

Pushing to a branch automatically triggers GitHub Actions to produce the appropriate Android build output.

| Branch | Build Produced | Audience | Target Output |
|---|---|---|---|
| `develop` | Debug **APK** | Developers & Internal Testers | GitHub Pre-release (`dev-*`, keeps latest 10) & Artifact (`shoplease-debug-apk`) |
| `release` | Signed **APK / AAB** | Invited Testers / Staging | GitHub Pre-release (`rc-*`), Artifact (`shoplease-release-apk`) / Play testing track |
| `main` | Signed **APK / AAB** | Production Users | GitHub Release (`v*`), Artifact (`shoplease-production-apk`) / Play Production track |

**Git Flow:** `feature/*` → PR → `develop` → PR → `release` → PR → `main`.

---

## 2. GitHub Repository Secrets & Variables Reference

Navigate to **GitHub Repository → Settings → Secrets and variables → Actions**.

### A. Web Build Secrets (Required for `npm run build`)

These secrets pass environment variables to Vite during the GitHub Actions build step:

- `VITE_FIREBASE_API_KEY`: Firebase web API key
- `VITE_FIREBASE_AUTH_DOMAIN`: Firebase auth domain (`gen-lang-client-0364956344.firebaseapp.com`)
- `VITE_FIREBASE_PROJECT_ID`: Firebase project ID (`gen-lang-client-0364956344`)
- `VITE_FIREBASE_STORAGE_BUCKET`: Firebase storage bucket
- `VITE_FIREBASE_MESSAGING_SENDER_ID`: Firebase messaging sender ID
- `VITE_FIREBASE_APP_ID`: Firebase web app ID

### B. Release Signing Secrets (Required for Signed Release APKs & AABs)

These secrets enable Gradle to cryptographically sign release builds automatically:

1. **Generate Keystore locally:**
   ```bash
   keytool -genkey -v -keystore release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias shoplease
   ```
2. **Encode Keystore to Base64:**
   ```bash
   base64 -i release.jks | pbcopy  # on macOS
   ```
3. **Add Secrets in GitHub:**
   - `KEYSTORE_BASE64`: The full base64-encoded string of `release.jks`
   - `KEYSTORE_PASSWORD`: The password set for the keystore
   - `KEY_ALIAS`: `shoplease`
   - `KEY_PASSWORD`: The password set for the key alias

*(Note: If these signing secrets are not added yet, the GitHub Actions pipeline automatically builds a test/debug APK as a fallback).*

### C. Google Sign-In Keystore & SHA-1 Setup (Required for Google Sign-In in CI APKs)

Google Sign-In on Android validates both the APK **package name** (`com.himanshu.shoplease`) and **signing certificate SHA-1** against Firebase:

1. **For Debug APKs (`develop` or fallback builds):**
   - GitHub Actions generates an ephemeral `~/.android/debug.keystore` unless `DEBUG_KEYSTORE_BASE64` is provided:
     ```bash
     base64 -w 0 ~/.android/debug.keystore   # Linux
     base64 -i ~/.android/debug.keystore     # macOS
     ```
   - Add `DEBUG_KEYSTORE_BASE64` to GitHub Secrets so every CI debug APK uses your registered debug SHA-1 (`03:ef:02:fc:...`), OR copy the SHA-1 printed in the GitHub Actions **"Print Built APK Signing SHA-1"** log step into Firebase Console.
2. **For Release APKs (`release` / `main` with `KEYSTORE_BASE64`):**
   - Get the release keystore SHA-1:
     ```bash
     keytool -list -v -keystore release.jks -alias shoplease
     ```
   - Add that **SHA-1** (and SHA-256) in **Firebase Console → Project Settings → Your apps → Android (`com.himanshu.shoplease`) → Add fingerprint**, then download the updated `google-services.json` into `android/app/google-services.json`.

### D. Repository Variables (Under the "Variables" Tab)

- `VERSION_CODE_OFFSET`: Set value to `0` (or higher if manual builds were previously uploaded). Used to ensure `versionCode` continuously auto-increments.

---

## 3. Play Store Activation Guide (When Google Play Account is Acquired)

When you purchase a Google Play Developer Account:

1. **Play Console App Creation**:
   - Create an app on Google Play Console under package name `com.himanshu.shoplease`.
   - Manually upload the first signed AAB to the **Internal Testing** track.
2. **Google Cloud Service Account**:
   - Create a Google Cloud Service Account with Google Play Android Developer API enabled.
   - Download the JSON key file.
   - Invite the service account email in Play Console (**Users & Permissions**) with release access.
   - Add secret `PLAY_SERVICE_ACCOUNT_JSON` containing the JSON file text to GitHub Secrets.
3. **Uncomment Play Store Upload Steps**:
   - Open `.github/workflows/android.yml` and uncomment the `r0adkll/upload-google-play@v1` steps for the `release` and `main` jobs.
