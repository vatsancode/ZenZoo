# App build and devices: plan

Status: **built 4 Dec 2026** (see "What was built" at the end and [pos-app-install-guide.md](pos-app-install-guide.md)). Covers item 1 of [pos-mvp-checklist.md](pos-mvp-checklist.md) and the device half of item 3 (real printing). The receipt header from admin stays in item 3. Code facts checked 4 Dec 2026.

**Result:** a ZenZoo POS app the shop installs on an Android tablet. It prints receipts fast and cleanly on common receipt printers over Wi-Fi, Bluetooth or USB, and reads barcodes from a scanner or the camera.

**Today:** the till runs inside Expo Go (Expo SDK 52, React Native 0.76). There is no build setup (`eas.json`, `android/`). The printer is pretend (`services/printer`), and printer settings are lost when the app closes. Expo Go can't load native code, so real printing is impossible until this is done.

---

## 1. What "best" means here

| Goal | Target |
|---|---|
| **Speed** | Paper starts moving within 0.5 s of **Complete sale** on Wi-Fi, 1 s on Bluetooth. A whole receipt goes in one send. |
| **Accuracy** | What the screen preview shows is exactly what prints, at the paper's width. A print is never sent twice by accident and never lost silently. |
| **Quality** | Sharp text in the printer's own font. ₹, Indian languages and a logo print as a crisp image where the font can't. Clean cut every time. |
| **Reliability** | The printer being off or out of paper never blocks a sale. The cashier is told clearly and can print again. |
| **Any common printer** | Works with ESC/POS receipt printers (Epson TM, TVS, Xprinter, Rugtek, Everycom and the like) in 58 mm and 80 mm. |

---

## 2. The installable app

**Story:** the owner gets a link, installs "ZenZoo POS" on the shop tablet, pairs it, and later updates arrive by themselves.

| Part | Plan |
|---|---|
| Build system | Expo's build service (EAS Build) makes the app in the cloud: no Android Studio needed on your PC. |
| Three builds | **Development** (replaces Expo Go while building), **Preview** (an APK to install on test tablets), **Production** (for shops). |
| Identity | Name, icon, splash screen, package `com.zenzoo.pos`, version number that rises with each release. |
| Signing | The signing key is kept by the build service, so updates always install over the old app. |
| Permissions | Bluetooth, nearby devices, USB, local network, camera. Each is asked only when first needed, with a reason. |
| Tablet behaviour | Landscape only, screen stays on while the till is open. |
| Updates | Code-only changes go out instantly with Expo Updates (already installed). Changes to native parts (printer, scanner) need a new APK. The app shows when an update is ready. |
| Data | The till's database and its unsent sales survive every update. Tested on an install that has sales waiting. |

---

## 3. One device layer for all hardware

A small native module, written for this app (`modules/zenzoo-devices`, Kotlin, Expo Modules API). Owning it means no dependence on abandoned printer libraries, and full control of speed and errors.

| Connection | How |
|---|---|
| **Wi-Fi / LAN** | Raw socket to the printer's port 9100. **Find printers:** scans the shop network for port 9100 (about 2 seconds); an IP can also be typed in. |
| **Bluetooth** | Classic Bluetooth (most receipt printers). Lists printers already paired in Android settings, connects, and sends in small chunks so cheap printers don't drop data. |
| **USB** | Android USB host. Lists plugged-in printers and asks the user's permission once. |
| **Connection kept warm** | The connection stays open between receipts and reconnects by itself, so the next receipt doesn't wait to connect. |
| **Status** | Asks the printer whether it is online, has paper and the cover is shut (ESC/POS status request) before and after printing, where the printer supports it. |

The rest of the app keeps using the existing `printer` service; only its inside changes from pretend to real.

---

## 4. Turning a receipt into printer commands

Written in TypeScript in the app (`services/printer/escpos.ts`), so it is easy to test without a printer.

| Piece | Logic |
|---|---|
| Text | Starts from today's receipt lines (`renderReceiptText`), adds bold, size and alignment. |
| ₹ and Indian languages | Most printers' fonts lack them. Lines with such characters are drawn as a sharp black-and-white image at the printer's resolution. Plain lines stay as fast text. "Rs" is used where an image isn't wanted. |
| Logo | Converted once to the printer's resolution and kept; printed as an image. |
| Paper | 58 mm and 80 mm widths, matching the preview. Feed and cut at the end. |
| Extras | Cash drawer kick (through the printer), and a QR code for UPI or a bill link later. |
| One job at a time | A print queue per printer. A failed job stays visible with **Print again**; a job is never re-sent by itself, so the same receipt never prints twice by accident. |

---

## 5. Barcode scanners

| Kind | How |
|---|---|
| **USB or Bluetooth scanner** (keyboard mode, the default for almost all) | The native module catches the scanner's fast keystrokes before they reach any text box, so a scan works whatever is on screen and the on-screen keyboard never pops up. |
| **Camera** | A **Scan** button on billing uses the tablet's camera, for shops without a scanner. |
| **What a scan does** | On billing: finds the item by its barcode or SKU and adds it to the bill. Unknown barcode: a short "Not found" message. |

**Note:** the till's catalogue doesn't yet carry barcodes. The server already has SKUs and batch barcodes; these would be added to the catalogue pull.

---

## 6. Settings that last

- The chosen printer, paper width, text size and auto-print are saved on the tablet (today they're lost on close).
- **Test print** shows the width, characters and a sample receipt, to confirm the set-up in one go.

---

## 7. What can go wrong

| Case | What happens |
|---|---|
| Printer off, out of paper, cover open | The sale is already saved. The cashier sees the reason and **Print again**. |
| Wi-Fi printer changed its IP address | "Couldn't reach the printer"; **Find printers** finds it again. Tip shown: give the printer a fixed IP. |
| Bluetooth printer not paired | Shown how to pair it in Android settings first. |
| USB permission refused | Asked again next time, with the reason. |
| Two tills, one printer | Each connects in turn; jobs don't mix. |
| Very long receipt | Sent in pieces the printer can take; speed stays steady. |
| App updated while jobs wait | Waiting print jobs are dropped; the sales stay and can be reprinted. |
| Scanner types into a text box | The module takes the scan first, so text boxes don't get barcodes. |

---

## 8. How it is tested

1. **A pretend printer on the PC** that receives ESC/POS over the network and draws the receipt as an image, so prints are checked automatically: widths, ₹, images, cut, no doubles.
2. The command builder tested against known byte sequences.
3. Real hardware: at least one Wi-Fi, one Bluetooth and one USB printer, in 58 mm and 80 mm, plus one scanner. Timed from **Complete sale** to paper.
4. Update test: install, make unsent sales, update the app, check sales are intact and upload.

---

## 9. Order of work

| # | Step | Result |
|---|---|---|
| 1 | Build setup and development build | The till runs as its own app on the tablet. |
| 2 | Native module: Wi-Fi printing with status | Real receipts on a network printer. |
| 3 | Command builder, images, print queue, saved settings | Fast, clean receipts; ₹ and logo. |
| 4 | Bluetooth and USB | All three connections. |
| 5 | Scanner and camera scan | Items added by barcode. |
| 6 | Preview and production builds, updates | An APK to hand to shops. |

---

## What you need to do

- Create a free Expo account (for the build service) and sign in once on this PC.
- Have at least one real receipt printer for step 2, and a scanner for step 5.

## Not in this item

The receipt header from admin (checklist item 3), GST lines on the receipt (item 2), iPad, customer-facing display, weighing scales, card terminals.

---

## Questions for you

| # | Question | Recommendation |
|---|---|---|
| 1 | Android tablets only for the MVP? | Yes; iPad later. |
| 2 | Hand out an APK now, Play Store later? | Yes. |
| 3 | Build in the cloud with Expo's service (free account) rather than Android Studio on your PC? | Yes. |
| 4 | Our own native module rather than third-party printer libraries? | Yes, for speed and control. |
| 5 | Order of connections: Wi-Fi, then Bluetooth, then USB? | Yes, unless your shops mostly use Bluetooth. |
| 6 | Scanners in keyboard mode plus the camera? | Yes. |
| 7 | Which printer do you have to test with? | Tell me the model. |

---

## What was built (4 Dec 2026)

Your answers: all recommendations accepted; "Rs" instead of the rupee sign; the store name instead of a logo (no image storage yet); no printer to test with.

| Part | Built | Differs from the plan |
|---|---|---|
| Build set-up | `eas.json` (development / preview / production APKs, environments), `app.json` (version 0.1.0, versionCode 1, landscape, permissions, camera plugin), dev client, keep-awake | Icon and splash still Expo's default. Plain `http://` allowed until the server has HTTPS. |
| Native module | `modules/zenzoo-devices` (Kotlin): Wi-Fi socket, Bluetooth SPP (secure then insecure), USB bulk; network scan of the /24 on port 9100; kept-open links per printer; ESC/POS status (paper, cover); one write per receipt | Wi-Fi links idle over 20 s, or closed by the printer, are reopened, so a receipt is never written into a dead connection. A link that breaks part-way is not re-sent (no half + full copy). |
| Printer commands | `services/printer/escpos.ts`: reset, code page, font B for small, double size for large, bold header/total, feed and cut, drawer kick | **No image printing:** text the printer can't show is replaced (₹ → Rs, accents dropped, other scripts → ?) before layout, so the preview matches the paper. Logo, ₹ glyph and Indian-language lines as images: later, with the admin receipt header. |
| Receipt layout | Store name from pairing on top (wraps, never cut), long values move to their own line on narrow paper, TOTAL shows "Rs" | No address/phone until the admin header (item 3). |
| Print queue | One job at a time; never re-sent by itself; status asked after sending | |
| Settings | Saved in the till's database (`meta`, key `setting:printer`), repaired if damaged; cash drawer switch | |
| Scanner | Hidden scan catcher on Billing (no on-screen keyboard), exact SKU typed/scanned into search, camera **Scan** popup | Keystrokes are caught in JavaScript, not the native module: simpler, no Activity hooks. A scan while another popup's box has focus goes to that box. |
| Catalogue | Server sends each variant's SKU; till step 7 adds `sku` and re-pulls variants | Batch barcodes aren't matched; a product's barcode goes in its SKU. |
