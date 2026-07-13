---
sidebar_position: 4
title: "IDE Profiles and Auth"
description: "How bgng stores IDE profiles, sessions, secrets, and resolved auth."
---


# IDE Profiles and Auth

The IDE control plane exists so the VSCode extension can ask `bgng` for a resolved profile instead of duplicating CLI config and auth logic.

```mermaid
flowchart LR
  Profile[profiles.json] --> Resolve[bgng ide profiles resolve]
  Sessions[sessions.json] --> Resolve
  Secrets[secrets.json] --> Resolve
  Runtime[runtime.json] --> Extension[VSCode extension]
  Resolve --> Extension
  Refresh[bgng ide auth refresh] --> Sessions
  Refresh --> Secrets
```

## Profiles

Profiles are named records stored in `~/.bgng/ide/profiles.json`.

- `beginningdb.direct` profiles include `baseUrl`, `tenantId`, `filesystemId`, and a computed path prefix.
- `beginningdb.gateway` connection profiles include `gatewayUrl`, `workspaceId`, `filesystemId`, and `pathPrefix: "/"`.
- Discovered org workspace profiles are gateway profiles with `gatewayConnectionId`. For these profiles, `id == workspaceId == filesystemId`.

Create or replace them with:

```bash
bgng ide connect --mode beginningdb.direct --id local-dev --label "Local dev" --base-url http://127.0.0.1:8080 --tenant-id 1 --filesystem-id main
bgng ide connect --mode beginningdb.gateway --id staging --label "Staging" --gateway-url https://gateway.example.com --workspace-id staging
```

## Org workspace discovery

The org-aware teammate flow starts from a gateway connection profile, then syncs accessible workspaces:

```bash
bgng ide connect --mode beginningdb.gateway --id staging --label "Staging" \
  --gateway-url https://gateway.example.com --workspace-id staging
bgng ide login --profile staging
bgng ide profiles sync --from staging
bgng ide profiles resolve fs_docs_123 --json
```

The `staging` profile stores the gateway URL and DAH session. The `fs_docs_123` profile is a discovered workspace profile; it stores `gatewayConnectionId: "staging"` and never stores a child token. Resolving the workspace profile mints a short-lived `delegated-vfs` child token from the source gateway session and returns that sensitive token only in the JSON response.

## Auth strategies

`bgng ide login --profile <id>` stores auth material based on the flags supplied:

| Profile | Flags | Stored strategy |
|---|---|---|
| Direct | `--token` | Direct bearer in `secrets.json` |
| Gateway | `--token` | Manual gateway token in `sessions.json` |
| Gateway | no `--token` | DAH device-flow `managed-session` plus refresh secret |

Gateway managed sessions can be refreshed with `bgng ide auth refresh <id>`. Manual gateway tokens and direct bearer tokens have no refresh path.

## Resolution contract

The VSCode extension consumes:

```bash
bgng ide profiles resolve staging --json
```

The result contains the profile plus an `auth` union. Managed gateway connection profiles resolve to `auth.sessionKind: "managed-session"`. Discovered org workspace profiles resolve to `auth.kind: "delegated-vfs"` and carry a short-lived child token for that workspace.

## Security note

`secrets.json` is plain JSON written under the user's `~/.bgng/ide/` directory. Do not treat the workspace as shareable project data.

## Related

- [IDE Control Plane](/guides/ide-control-plane)
- [IDE State Files](/reference/config/ide-state)
- [bgng ide](/reference/cli/ide)
