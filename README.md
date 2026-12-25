# ByajBook

A simple, minimal, offline-first **Digital Byaj Khata & Interest Calculator** for Android and iPhone — built to replace paper notebooks for tracking money lent (*Diya*) or borrowed (*Liya*) over months and years.

> **Disclaimer:** ByajBook is strictly a personal record-keeping diary and calculation tool. It does not issue loans, disburse money, or connect to any bank or credit bureau.

## Key Features
- **Indian Byaj Math Engine:** Integer paise arithmetic supporting `₹ / ₹100 / mo` (*saikda*), `% / mo`, and `% / yr`; Simple, Compound (Monthly & Yearly); 30-day month vs Actual calendar days.
- **Event-Sourced Ledger Timeline:** Track partial principal returns, interest-only payments, mid-period top-ups, and full settlement.
- **Persistent Local Vault:** Offline-first `AsyncStorage` + internal `Documents/byajbook_vault.json` mirror + optional uninstall-proof external folder linking (`expo-file-system`) + backup/restore `.json` file picker (`expo-document-picker`).
- **App Lock:** 4-digit hashed PIN (`expo-secure-store`) + Face ID / Fingerprint (`expo-local-authentication`) with background re-lock.
- **Date Picker & Sharing:** Cross-platform calendar picker with year jumps, 1-tap WhatsApp text summary, and printable PDF statement export.

## Local Development
```bash
npm install
npm start          # Run on Android / iPhone via Expo Go
npm run web        # Preview in browser
npm run typecheck  # TypeScript check
npm test           # Run Byaj math engine unit tests
```

## CI/CD Pipeline (GitHub Actions + EAS Build)
- **CI (`.github/workflows/ci.yml`):** Automatically runs `typecheck`, `test`, and `expo export --platform web` on every push and PR to `main`.
- **Release (`.github/workflows/release.yml`):** Trigger manually via **Actions → Mobile Release Build (EAS)** (pick `android` / `ios` / `all` and `preview` APK or `production` AAB/IPA), or push a semantic version tag like `v1.0.0`.

### One-Time EAS Release Setup
1. Install EAS CLI & link project:
   ```bash
   npx eas-cli login
   npx eas-cli init
   ```
2. Create an Expo access token at https://expo.dev/settings/access-tokens
3. Add it as a GitHub repository secret named **`EXPO_TOKEN`**:
   **GitHub Repo → Settings → Secrets and variables → Actions → New repository secret**
4. Enable **GitHub Pages** from `/docs` (branch `main`) to get a free live HTTPS Privacy Policy URL (`docs/privacy-policy.html`) for Play Store & App Store submission.
