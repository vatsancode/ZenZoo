# ZenZoo POS app: build, install and printer set-up

Status: written 4 Dec 2026, with checklist item 1 (installable app) and the device half of item 3 (real printing). Plan: [pos-app-build-and-devices.md](pos-app-build-and-devices.md).

The till no longer runs in Expo Go: printing needs the app's own native code. You build the app once with Expo's free build service, install it on the tablet (or your Android phone), and keep coding as before.

---

## 1. One-time: your Expo account

You never share your password with anyone (or with Claude). You sign in on your own PC once.

1. Create a free account at **https://expo.dev/signup**.
2. In PowerShell:

```powershell
cd C:\Project\ZenZoo\apps\pos
```

```powershell
npx eas-cli@latest login
```

Type your Expo email/username and password when asked. It stays signed in on this PC.

```powershell
npx eas-cli@latest init
```

Answer **Yes** to create the project. This adds the project id to `app.json` (commit that change).

## 2. Build the development app (replaces Expo Go)

```powershell
npx eas-cli@latest build --profile development --platform android
```

- Takes about 10–20 minutes in Expo's cloud (the free plan may queue a little).
- First time it asks to **generate a new Android keystore**: answer **Yes**. Expo keeps it safe, so every later app installs over the old one.
- At the end it shows a link and a QR code. Open it on the tablet/phone, download the APK and install it (allow "Install unknown apps" for the browser when Android asks).

Then run the code as before, but for the dev app:

```powershell
npx expo start --dev-client
```

Open **ZenZoo POS** on the tablet; it finds the PC on the same Wi-Fi (or scan the QR from the app). Code changes reload as they did in Expo Go.

**Rebuild the APK only when native parts change** (a new library with native code, the printer module, permissions, app name/icon). Everyday screen and logic changes don't need a rebuild.

## 3. A test APK without the PC (preview)

The preview build runs on its own, with no Metro, and talks to the server address it was built with. Set that address in Expo (once), then build:

```powershell
npx eas-cli@latest env:create --name EXPO_PUBLIC_API_URL --value http://192.168.1.10:4000 --environment preview --visibility plaintext
```

(use your server's real address, the same as in `apps/pos/.env`), then:

```powershell
npx eas-cli@latest build --profile preview --platform android
```

The **production** profile is the same with `--profile production`, for shops, once the server is hosted with HTTPS.

**Note:** plain `http://` addresses are allowed in the app for now, because the server is on the shop network. Switch this off (`usesCleartextTraffic` in `app.json`) once the server has HTTPS.

## 4. Code updates without reinstalling

Preview and production apps get JavaScript-only changes with Expo Updates:

```powershell
npx eas-cli@latest update --channel preview --message "what changed"
```

The app downloads it in the background and uses it from the next start. Native changes still need a new APK with a higher `versionCode` and `version` in `app.json` (the update only reaches apps with the same `version`).

---

## 5. Setting up a printer

Settings → **Receipt printer** → **Choose printer**.

| Printer | What to do |
|---|---|
| **Bluetooth** (most portable printers) | Pair it first in Android's Bluetooth settings (PIN usually 0000 or 1234). In ZenZoo, choose **Bluetooth**, allow **Nearby devices**, and pick it from the list. |
| **Wi-Fi / LAN** | Printer and tablet on the same Wi-Fi (not guest Wi-Fi). Choose **Wi-Fi**; it searches the network for printers (port 9100). Not found? Print the printer's self-test slip (hold FEED while switching on) to see its IP, and type it in. Give the printer a fixed IP in the router so it doesn't move. |
| **USB** | Plug it into the tablet (USB-OTG cable). Choose **USB**, pick it, and allow the USB permission when Android asks. |

Then **Print a test receipt**:
- The `|====|` bars should reach both edges. Cut off? Tap **−** (narrower). Lots of space? Tap **+**. Usually 32 for 58 mm paper and 48 for 80 mm.
- The digits line shows how many characters fit.
- **Text size** Small fits more per line; Large is double size.
- **Open the cash drawer**: for a drawer plugged into the printer; it opens with cash sales' receipts (and with the test print).

Receipts show the store name on top (no logo yet), "Rs" for money, and no address until the admin receipt header is built (checklist item 3).

### Testing with your Android phone

The same APK installs on a phone. Pair a Bluetooth printer with the phone and follow the steps above. The screen is laid out for a tablet in landscape, so it's cramped on a phone, but everything works.

## 6. Barcode scanners

- **USB or Bluetooth scanner** (keyboard mode, the default): pair/plug it in, open Billing, tap **Scan**, and scan. The item with that SKU is added. The popup stays open for more items; tap **Done** when finished.
- **Camera**: tap **Scan** beside the search box. Each item is added as it is read; tap **Done** when finished.
- A product's barcode is its **SKU** in admin (Inventory → the variant's SKU). Unknown barcode: "No item with barcode …". Switched-off item: says so.
- Scanning while typing in the search box also works: the exact barcode adds the item.

---

## 7. If something goes wrong

| What you see | What to do |
|---|---|
| "Printing needs the ZenZoo POS app…" | You're in Expo Go or the browser. Open the installed ZenZoo POS app. |
| "Couldn't reach the printer at …" | Printer off, on another Wi-Fi, or its IP changed: **Search again**. |
| "The printer is out of paper" / "cover is open" | Fix it, then **Print again**. The sale is already saved. |
| "This printer isn't paired" | Pair it in Android's Bluetooth settings first. |
| Bluetooth list empty | Allow **Nearby devices** for ZenZoo POS in Android Settings → Apps → ZenZoo POS → Permissions. |
| Strange characters on paper | The printer may not use the standard character set; tell us the model. |
| Build fails on Expo | Copy the error from the build page on expo.dev and share it. |

## What was tested without a printer

A pretend network printer on the PC that reads the printer commands back into text: receipts at 16–64 characters match the screen preview exactly, nothing runs past the paper edge, bold header/total, one cut per receipt, ten receipts at once print in order with no mixing or doubles, a restarted printer reconnects and prints once, out-of-paper and cover-open are reported, a printer that never answers status still prints, and a warm connection delivers a receipt in well under 0.1 s. Settings survive a restart; scans match SKUs. **Not yet tested on real hardware:** Bluetooth, USB and the camera scanner need a real device.
