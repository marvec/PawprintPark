# Pawprint Park for iPad (Capacitor)

The iOS app is a Capacitor 9 shell around the same bundle as the website (handbook §10). `ios/` is committed, and
`www/` is built and git-ignored. Native packages live only here: the web bundle has no npm dependency on Capacitor,
and `src/engine/platform.js` talks to the bridge Capacitor injects.

- Names: the app is **Pawprint Park** (the product, the scheme and the name under the icon). The Xcode project and
  its target stay **App**, because Capacitor's tools expect them; `capacitor.config.json`'s `ios.scheme` points the
  CLI at the renamed scheme.
- App id: `org.marvec.pawprintpark`. It's permanent once the app exists in App Store Connect.
- Plugins:
  - `app`: going to the background, which saves the zoo;
  - `filesystem`: the save mirror, and the files to share;
  - `share`: photos and exported zoos.
- **Saves**: localStorage as on the web, mirrored to `Library/saves/` (`src/engine/mirror.js`), because iOS may
  clear a WebView's localStorage. On start-up, if localStorage has lost its zoos, the mirror puts them back.

## Requirements

- Xcode (from the App Store), with an iOS platform installed. Open it once to accept the licence, then:
  `sudo xcode-select -s /Applications/Xcode.app/Contents/Developer`.
- Node 24 or newer, for the Capacitor CLI, and Bun.
- For the icons only: `rsvg-convert` (librsvg) and macOS's `sips`.

## Build and open

```sh
cd mobile
npm install        # once, and after changing package.json
npm run sync       # bun ../scripts/build-app.js → www/, then cap sync ios (copies www/ into the Xcode project)
npm run ios        # sync, then open the project in Xcode
sh icons.sh        # only after changing public/icon.svg: the app icon and the launch image
```

Run `npm run sync` after every change to the game; Xcode builds whatever `www/` held at the last sync. From the
repository root, `bun run build:app` builds `www/` alone.

## First run on your iPad (cable)

1. In Xcode, select the **App** target, open **Signing & Capabilities**, tick **Automatically manage signing** and
   pick your **Team** (your Apple Developer account; add it under Xcode → Settings → Accounts).
2. Plug in the iPad and trust the Mac. On the iPad, turn on **Settings → Privacy & Security → Developer Mode** (it
   restarts).
3. Pick the iPad as the run destination and press **Run** (⌘R).

## TestFlight

1. **App Store Connect** (appstoreconnect.apple.com) → Apps → **+** → New App:
   - platform iOS;
   - name "Pawprint Park" (it must be unique on the store; add a word if it's taken);
   - primary language English;
   - bundle ID `org.marvec.pawprintpark` (register it under Certificates, IDs & Profiles → Identifiers if it isn't
     listed);
   - SKU `pawprint-park`.
2. Raise the **build number** for every upload: the App target → General → Build, which is
   `CURRENT_PROJECT_VERSION`. The version, `MARKETING_VERSION`, is 0.1.0.
3. In Xcode, set the run destination to **Any iOS Device (arm64)**, then **Product → Archive**.
4. The Organizer opens. Choose **Distribute App → TestFlight & App Store** (or **TestFlight Internal Only**) →
   Distribute. Xcode signs and uploads the archive.
5. After about 10–30 minutes, the build shows under the app's **TestFlight** tab in App Store Connect.
   `ITSAppUsesNonExemptEncryption` is false in Info.plist, so no export-compliance question is asked.
6. Under **Internal Testing**, add a group, add yourself (your Apple Account email) and add the build.
7. On the iPad, install **TestFlight** from the App Store, sign in with the same Apple Account, and install Pawprint
   Park. TestFlight builds expire after 90 days; upload a new one before then.

Outside testers (External Testing, by email or a public link) need a short Beta App Review of the first build. They
also need a privacy policy URL and a feedback email in the Test Information page.

## Notes

- The app is for iPad only (`TARGETED_DEVICE_FAMILY = 2`), in every orientation (which iPad multitasking needs), with the status bar hidden. The minimum is iOS 16. For iPhone too: set the family to `1,2` and give `UISupportedInterfaceOrientations` an iPhone list again.
- Audio follows the iPad's silent switch, like a browser's Web Audio.
- **Export** in the slots opens the share sheet; **Save to Files** keeps the `.pawprint.json`. **Import** opens the
  Files picker.
- Inspecting the WebView: Safari on the Mac → Develop → the iPad → Pawprint Park. This works with debug builds run
  from Xcode, and needs Settings → Apps → Safari → Advanced → Web Inspector turned on on the iPad.
- Android isn't set up yet (`npx cap add android`, handbook §10).
