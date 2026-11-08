# Call Guard (Android)

A call & SMS blocker for Android 10+ (API 29+). No ads, no internet permission, all data stays on the phone.

**Install:** download [`CallGuard.apk`](CallGuard.apk) to the phone, open it, allow "Install unknown apps" when asked.
On first launch tap **Allow Call Guard to screen calls** and pick Call Guard, then allow SMS / contacts / notifications.

## Features

| Requirement | How Call Guard does it |
|---|---|
| View blocked numbers & messages with time of blocking | **Blocked log** – every blocked call/SMS with date, time, number, reason, action and the SMS text. Filter All / Calls / Messages; tap an entry to blacklist, whitelist or delete it. |
| Block specific numbers, or send them to voicemail, or to another number | Each blacklist entry has an action: **Block** (hang up, hidden from call log), **Voicemail** (phone stays silent, caller goes to voicemail), **Forward** (rejected as busy → carrier forwards to your number, see below). |
| Receive text messages with details of blocked calls | Settings → *Send me a text message…*: an SMS report (number, time, reason) goes to the number you choose. Optional notification on the phone too. |
| Permanent blacklist for calls & messages | Blacklist – per number choose Calls and/or Messages. |
| Permanent whitelist, block everyone else | Whitelist – when active only whitelisted numbers (and optionally your contacts) get through. |
| Activate / deactivate lists any time | Separate switches for Blacklist and Whitelist on the main screen. |
| Local or international numbers | `0501234567`, `+966501234567`, `00966501234567` all match each other (uses the SIM's country). End with `*` for prefixes: `+44*`, `0800*`. Pick from contacts too. |
| Temporarily stop / reactivate | Master switch, *Pause 1 h / 8 h / 15 min … / until I resume*, *Resume now*. |
| Schedule blocking and receiving | Schedule screen: days of week + from/to time (can cross midnight). Outside the window everything is received normally. |

## Android limitations (good to know)

* **Forward to another number:** Android apps cannot redirect a single call. Call Guard rejects the call as *busy*;
  set your *forward-when-busy* number in Settings and tap **Enable at carrier** (dials the standard `*67*number#` code).
  **Disable** (`##67#`) puts the carrier default (voicemail) back. Works with most GSM/LTE/VoLTE carriers.
* **Messages:** Android only allows the *default SMS app* to delete incoming texts. Call Guard detects texts from blocked
  numbers, records them (with their text) in the log and alerts you, but the stock messaging app may still show them.
* On some Android versions call screening apps are not consulted for numbers saved in your contacts.

## Build

```bash
cd callguard
./gradlew assembleRelease     # needs Android SDK 35 (set sdk.dir in local.properties or ANDROID_HOME)
# → app/build/outputs/apk/release/app-release.apk
```
The GitHub workflow `.github/workflows/callguard-apk.yml` builds the APK on every push that touches `callguard/` and
uploads it as an artifact. The APK is signed with a debug key (fine for sideloading, not for the Play Store).
