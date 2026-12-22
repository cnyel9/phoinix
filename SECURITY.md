# Security Policy

Phoinix is a stage 1, unsigned baseline fork for Windows. Security reports
are welcome, but please set expectations accordingly: there is no security
team, no bounty, and no signed release channel yet.

## Supported versions

Only the latest Phoinix build receives fixes. Older builds, and upstream
Zephium builds, are not supported here.

| Version | Supported |
| --- | --- |
| Latest Phoinix build | Yes |
| Anything older | No |

## Reporting a vulnerability

**Do not open a public issue with exploit details.**

- Preferred: report privately through this repository's
  [GitHub security advisories](https://github.com/cnyel9/phoinix/security/advisories/new).
- If private reporting is unavailable, open a plain
  [issue](https://github.com/cnyel9/phoinix/issues) that only says you have a
  security report and asks the maintainer (@cnyel9) for a private channel.
  Keep the details out of the public issue.

Include the Phoinix version or commit, your Windows version, what happens,
and steps to reproduce. A proof of concept helps. Please give a reasonable
window to fix the issue before disclosing it publicly.

There is no security email address for Phoinix. Do not send Phoinix reports
to upstream Zephium addresses.

## Local data and network boundaries

Phoinix has no account system, no cloud sync, no Phoinix backend, and no
updater; Zephium Cloud and billing are off. That is not the same as
"nothing leaves this PC":

- Ask AI and Work AI work only with an OpenAI-compatible custom base URL,
  API key, and model that you configure yourself (including the 9Router
  preset for a 9Router instance you run). Requests go directly from your
  PC to that endpoint. Prompts and any page, file, or voice context a
  feature submits go to that provider under its terms. Treat your API
  key like a password: Phoinix ships no key, and never paste yours into
  an issue, log, or screenshot.
- Notes, tasks, and time data stay in the local profile unless you share
  them through Work, a model provider, or an MCP server.
- **MCP stdio servers are not sandboxed by Phoinix.** A server you
  configure is a local program running as your Windows user, with that
  account's access. A folder grant limits what Phoinix's own tools may
  hand to a model or server; it does not confine the server process at
  the operating-system level. Only configure MCP commands you trust, and
  review folder grants before widening them.
- **WebView2 is Microsoft's runtime.** Its diagnostics behaviour follows
  your Windows and Microsoft Edge settings, outside Phoinix's control,
  and Windows SmartScreen may check unsigned Phoinix downloads against
  Microsoft's reputation service.

Phoinix starts with a fresh profile and does not import Zephium data. On
Windows, profile data lives under `%APPDATA%\app.phoinix` - the portable
zip uses that same profile; it is not a portable-profile build. WebView2
owns cookies and site storage inside that profile and controls its own
cookie encryption; Phoinix adds no app-bound encryption layer, and local
profile data is not a vault against other processes running as your
Windows user. OS-account isolation and disk encryption (for example
BitLocker) remain relevant.

## Unsigned builds

Current installers and portable builds are not code-signed, so SmartScreen
warnings are expected. Only run builds you produced yourself or downloaded
from this repository, and verify them against the `SHA256SUMS` published
with the same artifact.
