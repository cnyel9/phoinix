# Contributing to Phoinix

Phoinix is a stage 1 fork of Zephium (MPL-2.0): a Windows browser on
WebView2 that **keeps** the upstream Work canvas, MCP, voice, notes, tasks,
and time features. Contributions are welcome within that scope. This
English documentation is authoritative; the upstream translated READMEs
were removed rather than left pointing at Zephium downloads.

## Scope

In scope: browsing, tabs, privacy and protection, extensions, settings,
performance, the Windows installer and portable build, Work, MCP, voice,
notes, tasks, and time, and Ask AI / Work AI with a user-configured
OpenAI-compatible custom base URL, API key, and model (including the
9Router preset for a 9Router instance the user runs).

Out of scope: Zephium Cloud, accounts, billing, hosted model catalogs,
cloud sync, the updater / auto-update, telemetry, hardcoded API keys, and
anything that needs a Phoinix server. Work and AI must stay
bring-your-own-key: no Phoinix-hosted model, account, or billing path.
Please open an issue before starting large changes.

## Privacy and security boundaries

Do not widen these silently; call out any change in the pull request:

- MCP stdio servers run as local subprocesses under the user's Windows
  account. Phoinix does not sandbox them. Never present a folder grant
  as an OS-level boundary against an MCP server process; it scopes what
  Phoinix's own tools hand over.
- Content submitted to AI/Work goes to the provider endpoint the user
  configured. New network paths, new data sent to a provider, or broader
  folder grants need prior discussion and clear user-facing wording.
- WebView2 is Microsoft's runtime: its diagnostics follow Windows/Edge
  settings and SmartScreen reputation checks are Microsoft's. Do not
  claim Phoinix controls them, and do not claim "nothing leaves the PC".

## Development setup

Prerequisites: Windows 10/11 x64, Visual Studio Build Tools (MSVC), the
WebView2 runtime, Node from `.node-version`, pnpm from `package.json`
(`packageManager`), Rust from `rust-toolchain.toml`, and Python 3 as
`python`.

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

To build the installer the same way CI does, see
[`.github/RELEASE.md`](.github/RELEASE.md). The reference build targets
`x86_64-pc-windows-msvc` explicitly and produces `Phoinix.exe`
(`mainBinaryName`); the NSIS WebView2 install mode is
`downloadBootstrapper` in the desktop Windows config. Builds are unsigned
and there is no auto-update.

## Ground rules

- Keep changes small and focused; one topic per pull request.
- Do not commit secrets, signing keys, tokens, or personal data.
- Do not remove upstream attribution or license notices. Phoinix is based on
  Zephium at commit `ce4a2e38f6b5414f2fa76ecd7bde0b642957166f` under MPL-2.0;
  see `NOTICE`. Zephium trademarks are not Phoinix's to use.
- Security problems go through [`SECURITY.md`](SECURITY.md), never a public
  issue with exploit details.
- Follow the [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).

## Pull requests

Describe what changed and how you verified it (build, manual test on
Windows, or both). The only automated build is the manual
**Phoinix Windows** workflow; a maintainer runs it when needed, so a green
check on your pull request is not expected yet.
