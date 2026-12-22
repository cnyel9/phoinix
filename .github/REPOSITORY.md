# Repository settings

Settings that live in GitHub rather than in code, recorded for
[`cnyel9/phoinix`](https://github.com/cnyel9/phoinix).

## What is configured from files

- Builds: only the manual
  [`workflows/phoinix-windows.yml`](workflows/phoinix-windows.yml). There is
  no CI on push or pull request, no Dependabot, and no scheduled workflow in
  stage 1.
- Issue templates: [`ISSUE_TEMPLATE/`](ISSUE_TEMPLATE/).
- Owners: [`../CODEOWNERS`](../CODEOWNERS) (`@cnyel9`).
- Security reporting: [`../SECURITY.md`](../SECURITY.md).

## GitHub settings to keep

- **Settings → General:** description along the lines of "Phoinix — a
  Greek-inspired Windows browser on WebView2, based on Zephium (MPL-2.0)".
  No website until one exists. Features: Issues on; Discussions, Projects,
  and Wiki off unless deliberately enabled.
- **Settings → Code security:** enable private vulnerability reporting so
  the security advisory link in `SECURITY.md` works. Dependabot alerts may
  stay on; Dependabot version updates stay off (no `dependabot.yml`).
- **Settings → Actions → General:** workflow permissions read-only by
  default. The Phoinix workflow only needs `contents: read` and no secrets;
  do not add signing or updater secrets until a release process is designed.
- **Branch protection:** optional in stage 1. If enabled, do not require
  status checks — no workflow runs automatically, so required checks would
  block every merge.
- **Tags and releases:** do not push version tags or publish releases in
  stage 1; see [`RELEASE.md`](RELEASE.md).

## Identity

Phoinix is an independent fork of Zephium (MPL-2.0, base commit
`ce4a2e38f6b5414f2fa76ecd7bde0b642957166f`). Repository text, logos, and
screenshots must be Phoinix's own; Zephium trademarks stay with their owner.
