# Releasing Promille-Pilot for iPhone

The iOS app is the web app in `web/` inside a Capacitor shell (`web/ios/`), with a native AdMob
banner, a one-time "remove ads" purchase and native haptics. Bundle id `com.promillepilot.app`, version 2.0.0, iPhone only, portrait,
iOS 16 or newer.

## What is verified and what is not

**Verified on Linux:** type check, `npm test`, the three web builds, that the web builds contain no
AdMob or StoreKit code, that the Capacitor CLI generates and syncs the project, and the native ad and
purchase logic against fake plugins.

**Verified on GitHub's Mac** (`.github/workflows/ios-check.yml`, Xcode 26.6): the app compiles, and it
opens in the iPhone simulator without crashing. Google's test banner shows on Verlauf above the tab bar,
and the purchase card is in the profile.

**Not verified:** nothing has run on a real iPhone. Consent form, real ads, real purchase and
restore, and haptics are untested. The Apple and Google steps
below are from general knowledge; their menus and rules change, so follow what the sites show today.

## 1. Accounts you need

- A Mac with a current Xcode (from the Mac App Store) and [Node.js 24 or newer](https://nodejs.org)
  (the Capacitor CLI refuses older versions).
- Apple Developer Program membership (paid, yearly).
- A Google AdMob account, with payment details so Google can pay you.

## 2. Try it on your iPhone with test ads

```bash
cd web
npm ci
npm run ios:sync       # builds the native channel and copies it into ios/
npx cap open ios       # opens Xcode
```

In Xcode: select the **App** target → **Signing & Capabilities** → choose your team. Plug in the
iPhone, select it as the run destination, press ▶. Xcode downloads the Swift packages first.

Check on the device:

- The consent message appears if your region needs one.
- A test banner appears only on **Verlauf** and **Rückblick**, sits above the tab bar, covers
  nothing, and disappears on **Jetzt** and when a sheet opens.
- Turn on airplane mode: the app still works, just without an ad.
- **Profil → Ohne Werbung:** shows "Gerade nicht verfügbar" until section 4 is done.
- Haptics, safe areas (notch, home indicator), app icon and launch screen look right.

Run `npm run ios:sync` again after every change to the web code.

## 3. AdMob

1. Add an iOS app in AdMob and create one **banner** ad unit.
2. Put both ids into `web/ads.config.json` (app id contains `~`, ad unit id contains `/`), then
   `npm run ios:sync`. It writes the app id into `Info.plist`.
3. **Privacy & messaging:** create and publish the European (GDPR) consent message for the app. Do
   **not** publish an IDFA / App Tracking Transparency message: 2.0 has no tracking prompt and no
   `NSUserTrackingUsageDescription`.
4. **Blocking controls:** block the sensitive categories alcohol and gambling (and anything else you
   do not want next to a drinking tracker).
5. `ios/App/App/Info.plist` holds Google's full SKAdNetwork list (50 ids, Google's version of
   30 January 2026). Before a release, compare it with
   <https://developers.google.com/admob/ios/3p-skadnetworks>.
6. With your own ids, never tap your own ads. Register your iPhone as a test device in AdMob first.
7. AdMob asks for an `app-ads.txt` on your developer website once the app is listed.

The test ids now in the repository are Google's public samples. The banner unit id is confirmed by
the plugin's own docs, the app id by Google's quick-start guide.

## 4. "Remove ads" purchase

One non-consumable purchase; the product id is `iosRemoveAdsProductId` in `web/ads.config.json`. Buyers
get no banner, no consent dialog and no ad SDK start. Apple's own list of purchases decides; there is
no server and no account.

1. App Store Connect → **Business**: accept the Paid Apps agreement and enter bank and tax details.
   Without it no product is delivered and the button stays "Gerade nicht verfügbar".
2. In the app: create an in-app purchase of type **Non-Consumable** with product id
   `com.promillepilot.app.removeads`. It can never be changed or reused, so decide before creating it.
   Set price, German name and description, and the review screenshot (Profil → Ohne Werbung).
3. Xcode → App target → **Signing & Capabilities** → add **In-App Purchase** if it is missing.
4. Test in TestFlight or with a sandbox Apple account: buy (banner disappears at once), cancel,
   restart, delete and reinstall → "Kauf wiederherstellen", refund (ads come back).
5. Submit the first purchase together with the app version.

## 5. Operator details

Fill `operatorName`, `address` and `email` in `web/src/data/legal.ts` with your real details. A
German app with ads normally needs an imprint and a privacy policy; have them checked. You also need
a public **privacy policy URL** for App Store Connect.

Then:

```bash
npm run check:release   # must print "Release check passed."
npm run ios:sync
```

## 6. App Store Connect

- Create the app with bundle id `com.promillepilot.app`.
- **App Privacy:** declare what the Google Mobile Ads SDK collects. As of SDK 13.12.0
  [Google names](https://developers.google.com/admob/ios/privacy/data-disclosure): crash data,
  performance data, device ID, advertising data, coarse location (also from the IP address) and
  product interaction, used for advertising and analytics. The app uses SDK 13.13.0; re-check the
  page before submitting. The app itself stores everything on the device and has no analytics. Because 2.0 asks for
  no tracking permission, do not declare tracking without adding the ATT prompt first; if AdMob
  settings lead to tracking, this has to change.
- **Age rating:** answer the alcohol and advertising questions truthfully; expect the highest or
  second-highest rating. The app itself asks for 18+.
- **Review notes** (adapt as needed):

  > Promille-Pilot estimates blood alcohol from drinks the user enters (Widmark formula with the
  > Seidl factor). It is not a medical device, never states that someone may drive, and does not
  > reward drinking. It encourages water and shows when the level is expected to fall. No account,
  > data stays on the device. Ads appear only on the history screens, never on the forecast screen.
  > A one-time purchase removes them; "Kauf wiederherstellen" is in the profile.

  Apple has rejected some blood-alcohol apps (guideline 1.4.3 and safety concerns), so a rejection
  with questions is possible.
- **Privacy manifest:** the app target has none on purpose. Its own code uses no "required reason" API
  and collects nothing; Capacitor, the AdMob plugin and Google's SDK bring their own. After
  archiving, check it with Organizer → right-click the archive → **Generate Privacy Report**.
- Export compliance is pre-answered (`ITSAppUsesNonExemptEncryption` = false).
- Screenshots: take them on the device or the simulator.

## 7. TestFlight and release

In Xcode: raise the **Build** number for each upload, choose "Any iOS Device (arm64)", then
**Product → Archive → Distribute App → App Store Connect**. After processing, add the build in
TestFlight, test it, then submit it for review.

## Notes

- The 1024 px app icon is upscaled from `web/assets/icon-512.png`. Replace it with a native 1024 px
  artwork if it looks soft.
- `Package.resolved` (inside `App.xcodeproj`) keeps every build on the same package versions. The AdMob
  plugin allows newer ones for two of its packages; commit the file again only after a wanted update.
- The launch screen is that icon on navy.
- `ios/App/CapApp-SPM/Package.swift` is generated by Capacitor; do not edit it.
