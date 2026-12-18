# Privacy Policy for ShopLease

**Effective Date:** December 18, 2026  
**App Package:** `com.himanshu.shoplease`

ShopLease is a commercial shop lease deed, furniture hire agreement, and rent ledger workspace designed for property owners and authorized team helpers.

## 1. Information We Collect & Store
- **Account Information:** Name, email address, and authentication state via Firebase Authentication (Email/Password or Google Sign-In).
- **Property & Agreement Records:** Building profiles, lessor KYC details (stored only in your private workspace), shop unit metadata, tenant KYC/contact records, rent agreement terms, audit history, and monthly payment logs stored in Google Cloud Firestore (`buildings`, `users`, `accessRequests`).
- **Device Preferences:** Language, theme, PIN lock hash, and reminder preferences stored locally on your device (`localStorage`).

## 2. How Data Is Used
- To authenticate property owners and approved team members with role-based access rules (`firestore.rules`).
- To generate A4 legal lease/hire PDFs, payment receipts, CSV ledgers, and JSON backups locally on your device.
- To schedule optional offline phone rent reminders when you explicitly enable notifications.

## 3. Data Sharing & Third Parties
- **No Ads or Data Selling:** ShopLease does not display ads, sell personal data, or share data with third-party ad networks or analytics brokers.
- **User-Initiated Actions Only:** WhatsApp reminder links and Android Share sheets are triggered only when you tap a Share or WhatsApp button.

## 4. Device Permissions
- **Internet (`INTERNET`):** Required to sign in and sync property records with Firebase.
- **Notifications (`POST_NOTIFICATIONS`, Android 13+):** Optional runtime permission requested only when you turn on Offline Phone Reminders in Settings.
- **Legacy Storage (`WRITE_EXTERNAL_STORAGE`, Android 8–9 only):** Used only on older Android versions when saving exported PDFs/CSVs to `Downloads/ShopLease`. Android 10+ uses scoped `MediaStore.Downloads` with no broad storage permission prompt.

## 5. Data Export & Deletion
- Property owners can export all workspace records anytime via **Settings → Backup, Restore & CSV Export**.
- Property owners can permanently delete building data from **Settings → Clear Building Data & Start Fresh**, or request complete account deletion by contacting the workspace administrator (`pinghimanshu.in@gmail.com`).
