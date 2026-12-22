<p align="center">
  <img src="assets/brand/phoinix-logo.png" alt="Phoinix" width="160">
</p>

<h1 align="center">Phoinix</h1>

<p align="center">
  A Greek-inspired browser and Work environment for Windows, built on
  Microsoft Edge WebView2.
</p>

> **Status: stage 1 baseline (0.1.0).** Phoinix is a fresh fork of Zephium.
> Builds are **unsigned**, there is no auto-update, and things will break.
> Do not use it as your only browser.

This English README is the authoritative project description. The upstream
translated READMEs were removed because they still pointed at Zephium
downloads and services; there are no maintained translations yet.

## What Phoinix is

Phoinix keeps the Zephium browsing core and its **Work canvas, MCP, voice,
notes, tasks, and time** features, rebranded and repointed for Windows:

- Windows x64 only, rendering through the system **WebView2** runtime
  (the same engine family as Microsoft Edge), via Tauri. The main
  executable is `Phoinix.exe` (`mainBinaryName` in the desktop config).
- **Fresh profile** under `%APPDATA%\app.phoinix`. Phoinix does not import a
  Zephium profile, account, or settings.
- **Work and Ask AI stay, bring your own key:** point them at any
  OpenAI-compatible custom base URL with your own API key and model name,
  or use the 9Router preset when you run 9Router yourself. Phoinix ships
  no API key and runs no AI service of its own. Content you submit to
  AI/Work (prompts, page or file context, voice input where that feature
  uses a provider) goes to the endpoint you configured, under that
  provider's terms.
- **Off:** Zephium Cloud, accounts, billing, the hosted model catalog, and
  the updater. Phoinix has no account system, no cloud sync, and no
  Phoinix backend.

## Privacy boundaries, stated narrowly

"No Phoinix backend" does not mean "nothing leaves this PC":

- Websites you visit, and the AI/Work provider endpoint you configure,
  receive whatever you send them.
- **MCP servers are not sandboxed by Phoinix.** A stdio MCP server is a
  local program you configure; it runs as your Windows user, outside any
  Phoinix sandbox. A folder grant scopes what Phoinix's own tools may
  hand to a model or server; it is not an operating-system boundary
  against that server process. Only add MCP commands and servers you
  trust, and review which folders you grant.
- **WebView2 is a Microsoft component.** Its diagnostics behaviour follows
  your Windows and Microsoft Edge settings, and Windows SmartScreen may
  check unsigned downloads against Microsoft's reputation service.
  Phoinix does not control either.
- Profile data lives under `%APPDATA%\app.phoinix` and is not a vault
  against other processes running as your Windows user. See
  [`SECURITY.md`](SECURITY.md).

## Downloads

There are no published releases yet. The only build path today is the manual
GitHub Actions workflow in this repository
(**Actions → Phoinix Windows → Run workflow**), which produces a short-lived
artifact containing:

- `Phoinix-Windows-x64-setup.exe` - NSIS installer (current user).
  **WebView2 install mode: `downloadBootstrapper`** (set in the desktop
  Windows config). If the WebView2 runtime is missing, the installer
  downloads Microsoft's bootstrapper during setup, so first install may
  need an internet connection. The installer does not embed the full
  WebView2 runtime.
- `Phoinix-Windows-x64-portable.zip` - `Phoinix.exe` plus license notices.
  It needs the WebView2 runtime already installed; it does not install it.
  **"Portable" means no installation, not a portable profile:** the
  portable build reads and writes the same `%APPDATA%\app.phoinix` profile
  as an installed copy. Copies share that profile, and deleting the zip
  folder does not delete your profile data.
- `SHA256SUMS` - SHA-256 checksums for both files.

Builds are unsigned, so Windows SmartScreen may warn on first run. Always
verify downloads against the published `SHA256SUMS`.

## Build it yourself

Prerequisites: Windows 10/11 x64, Visual Studio Build Tools (MSVC),
the WebView2 runtime, Node from [`.node-version`](.node-version),
pnpm from `package.json` (`packageManager`), Rust from
[`rust-toolchain.toml`](rust-toolchain.toml), and Python 3 as `python`.

```powershell
pnpm install --frozen-lockfile
python scripts/release/third_party_notices.py target/THIRD_PARTY_NOTICES.txt
cd desktop
pnpm tauri build --target x86_64-pc-windows-msvc --bundles nsis
```

The installer lands in
`target/x86_64-pc-windows-msvc/release/bundle/nsis/`, next to
`target/x86_64-pc-windows-msvc/release/Phoinix.exe`. The manual workflow in
[`.github/workflows/phoinix-windows.yml`](.github/workflows/phoinix-windows.yml)
is the reference build; see [`.github/RELEASE.md`](.github/RELEASE.md).

## Attribution and license

Phoinix is based on **Zephium**, taken at commit
`ce4a2e38f6b5414f2fa76ecd7bde0b642957166f`, and is distributed under the
**Mozilla Public License 2.0** - see [`LICENSE`](LICENSE) and
[`NOTICE`](NOTICE). Third-party components keep their own licenses;
generated builds ship them in `THIRD_PARTY_NOTICES.txt`, and the bundled
blocker seed data keeps its CC-BY-SA-3.0 / GPL-3.0 notices under
`assets/blocker-seed/v1/`.

Zephium and its logo are trademarks of their respective owner. Phoinix is an
independent fork and is not affiliated with, sponsored by, or endorsed by
Zephium. The Phoinix name and logo are its own.

## Security

Please do not file security problems as public issues. See
[`SECURITY.md`](SECURITY.md) for how to report them through this repository.

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md) and
[`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).
