> This file is kept by the AI. Do not edit it by hand: ask Claude for the change inside the harness.

# Harness manifest

What this harness is, the tools it touches with the rights it gives itself, and what it never does. Headings and columns are fixed: the harness controls read them, and a hand edit is reported.

## Identity

The identifier is also the plugin name.

| Field | Value |
|---|---|
| Identifier | brain |
| Name | Hypervibe Brain |
| Version | 0.21.1 |
| Language | en |

## Tools

The tools the harness touches, the right it gives itself on each and the way it goes through. A read-only tool is never written: guarded hosts and commands are what the ceiling guard watches. An access through the vault names its item, never its value.

| Tool | Right | Way | Access | Vault item | Guarded hosts | Guarded commands |
|---|---|---|---|---|---|---|
| 1password | ecriture | cli | compte | - | - | op |
| bitwarden | ecriture | cli | compte | - | - | bw |
| brevo | ecriture | api | projet | - | api.brevo.com | - |
| calendar | lecture | mcp | compte | - | calendar.google.com, www.googleapis.com | - |
| claude-code | ecriture | cli | compte | - | - | claude |
| cloudflare | ecriture | cli | compte | - | api.cloudflare.com | wrangler |
| git | ecriture | cli | compte | - | - | git |
| github | ecriture | cli | compte | - | github.com, api.github.com | gh |
| gmail | lecture | mcp | compte | - | mail.google.com, gmail.googleapis.com | - |
| openai | lecture | api | coffre | OPENAI | api.openai.com | - |
| resend | ecriture | api | projet | - | api.resend.com | - |
| scheduler | ecriture | cli | compte | - | - | schtasks, launchctl, crontab |

## Forbidden

What the harness never does, even if an access allowed it. Each row has its guard.

| Forbidden | Hook | Target | Pattern | Response |
|---|---|---|---|---|
