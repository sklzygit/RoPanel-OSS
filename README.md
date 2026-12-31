<p align="center">
  <img src="src-tauri/icons/128x128.png" width="84" alt="">
</p>

<h1 align="center">RoPanel</h1>

<p align="center">
  Manage Roblox accounts, saved servers and launch preferences from one Windows desktop app.
</p>

<p align="center">
  <a href="https://sklzy.org/ropanel/"><strong>Download for Windows</strong></a> ·
  <a href="ROADMAP.md">Roadmap</a> ·
  <a href="CONTRIBUTING.md">Contribute</a> ·
  <a href="LICENSE">GPL v3</a>
</p>

![RoPanel Accounts with sample players and a saved server](docs/preview.png)

## New in 4.2.0

- **Friends** shows who is online and lets you join when Roblox permits it.
- **Quick Play** puts favorites, recent games and search in the account panel.
- **Presets** save selected accounts, the destination and launch delay on this device.
- **Light and dark themes** cover the account list, server browser, settings and dialogs.
- **Ctrl+K** searches accounts, saved servers and actions. Use the arrow keys and Enter to select a result.

## What you can do

- **Accounts** — Organize accounts into groups, assign aliases and pin the ones you use most.
- **Servers** — Save a server and return to it without looking up its details again.
- **Launch controls** — Start accounts in sequence and adjust the delay between launches.
- **Settings** — Change the language, replay the walkthrough or check for updates.

## Get started

Download the installer from the [RoPanel website](https://sklzy.org/ropanel/). Open **Accounts → Add Account** to get started. You can replay the tour from **Settings → General → First-Time Walkthrough**.

RoPanel 4.2.0 uses the stable update channel. Earlier beta builds also receive this update. To check manually, open **Settings → General → Check Now**.

> [!IMPORTANT]
> Keep account data private. Never include session cookies, passwords, backups or unedited logs in an issue. See [reporting security concerns](SECURITY.md).

## Build from source

On Windows, install Node.js 22.12 or newer, npm, stable Rust with the MSVC toolchain and the [Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/). Run these commands from the repository root.

```powershell
npm ci
npm run tauri dev
```

The desktop build connects the React interface to native Rust commands. Running `npm run dev` alone starts just the Vite server.

## Explore the code

| Area | Where to start |
| --- | --- |
| React and TypeScript | [App shell](src/App.tsx), [shared state](src/store.tsx), [components](src/components) |
| Native desktop features | [Rust backend](src-tauri/src), [Tauri configuration](src-tauri/tauri.conf.json) |
| Translations | [Language resources](src/locales), [i18n setup](src/i18n) |
| Distribution | [Windows bootstrapper](bootstrapper/native) and [build instructions](#build-from-source) |

For a first contribution, pick a workflow you can test, check the [roadmap](ROADMAP.md) and follow the [contributor guide](CONTRIBUTING.md).

## License and origins

RoPanel is distributed under the [GNU General Public License v3](LICENSE). This independent project builds on Roblox Account Manager by [ic3w0lf22](https://github.com/ic3w0lf22) and the [continuation by niccsprojects](https://github.com/niccsprojects/Roblox-Account-Manager). We thank the upstream authors and contributors for their work.

This repository starts with a source snapshot of RoPanel 4.1.29. Earlier development history is omitted for privacy. The snapshot includes the desktop app and Windows bootstrapper. Release signing and website deployment are managed separately.

Some internal names still use `RAM` for compatibility with migrated data.

RoPanel is an independent project and is not affiliated with Roblox Corporation.
