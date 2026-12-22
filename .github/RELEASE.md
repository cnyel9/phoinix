# Building Phoinix (stage 1)

Phoinix has no release pipeline yet. There are no tags, no published
releases, no code signing, and no auto-update. The only build is a manual
GitHub Actions workflow that produces a short-lived artifact.

## Manual workflow

**Actions → Phoinix Windows → Run workflow**
([`workflows/phoinix-windows.yml`](workflows/phoinix-windows.yml))

- Trigger: `workflow_dispatch` only. It never runs on push, pull request,
  tag, or a schedule, and it never creates a release.
- Permissions: `contents: read`. It uses no secrets.
- Runner: `windows-latest`, Node from `.node-version`, pnpm from
  `package.json`, Rust from `rust-toolchain.toml`.
- Steps: `pnpm install --frozen-lockfile`, generate
  `target/THIRD_PARTY_NOTICES.txt` with
  `scripts/release/third_party_notices.py`, then build the desktop app with
  Tauri as an NSIS bundle with updater artifacts disabled.
- Artifact `phoinix-windows-x64`, retained 7 days:
  - `Phoinix-Windows-x64-setup.exe` — unsigned NSIS installer.
  - `Phoinix-Windows-x64-portable.zip` — `Phoinix.exe`,
    `README-PORTABLE.txt`, `LICENSE.txt`, `THIRD_PARTY_NOTICES.txt`, and the
    blocker-seed license notices.
  - `SHA256SUMS` — SHA-256 for the installer and the portable zip.

The installer and executable file names inside the build still follow
`desktop/tauri.conf.json` and the desktop crate while the stage 1 rename is
in progress; the workflow matches the single produced setup and executable
and stages them under the Phoinix names above.

## Before sharing a build

1. Download the artifact and verify both files against `SHA256SUMS`.
2. Install or unzip on a clean Windows profile and confirm Phoinix starts
   with a fresh profile under `%APPDATA%\app.phoinix`.
3. Remember the build is unsigned: SmartScreen warnings are expected, and
   there is no update channel, so users must replace builds manually.

Do not push version tags or publish GitHub releases until a signed release
process exists and this document is rewritten for it.
