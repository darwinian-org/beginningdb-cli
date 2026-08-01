---
sidebar_position: 12
title: "bgng ide"
description: "Reference for the IDE control-plane commands."
---


# `bgng ide`

All IDE commands support `--json`. JSON output is load-bearing because the VSCode extension consumes it.

## Install, update, repair

```bash
bgng ide install
bgng ide update
bgng ide repair
```

`install` and `update` install the bundled VSIX into the stock VSCode extensions directory. `repair` reinstalls only when the expected install directory is missing.

## Connect

```bash
bgng ide connect --mode beginningdb.direct --id local-dev --label "Local dev" --base-url http://127.0.0.1:8080 --tenant-id 1 --filesystem-id main
bgng ide connect --mode beginningdb.gateway --id staging --label "Staging" --gateway-url https://gateway.example.com --workspace-id staging
bgng ide connect ... --verify
```

Direct profiles require `--base-url`, `--tenant-id`, and `--workspace-id` or legacy `--filesystem-id`. Gateway connection profiles require `--gateway-url` and `--workspace-id` or legacy `--filesystem-id`.

Org workspace profiles discovered from a gateway use `id == workspaceId == filesystemId`. `filesystemId` remains a compatibility alias during rollout.

## Login

```bash
bgng ide login --profile local-dev --token "Bearer ..."
bgng ide login --profile staging --token "DAH access token"
bgng ide login --profile staging
bgng ide login --profile staging --dah-origin https://auth-staging-main.darwinian.dev
```

Direct profiles require `--token`. Gateway connection profiles use `--token` for a DAH access token; without `--token`, the CLI starts DAH device-flow login and stores a refreshable `managed-session`.

## Open and doctor

```bash
bgng ide open --profile staging --workspace "$PWD"
bgng ide doctor
bgng ide doctor --json
```

`open` writes runtime metadata and launches VSCode. `doctor` probes profiles and reports auth/connectivity status.

## Profiles

```bash
bgng ide profiles list
bgng ide profiles show staging
bgng ide profiles sync --from staging
bgng ide profiles resolve staging --json
bgng ide profiles resolve fs_docs_123 --json
bgng ide profiles remove staging
```

`profiles sync --from <gateway-profile>` fetches accessible org workspaces through the gateway `/profiles` route and writes discovered workspace profiles locally. Discovered profiles keep `gatewayConnectionId` and do not store child tokens.

`resolve --json` returns the profile plus resolved auth and is the canonical extension contract. For discovered org workspace profiles it mints a short-lived `delegated-vfs` child token via gateway `/auth/token`; that token is returned in JSON and is not persisted to profile storage.

## Auth

```bash
bgng ide auth refresh staging
bgng ide auth refresh fs_docs_123
bgng ide auth refresh staging --verify
bgng ide auth clear staging
```

Refresh is a no-op for manual direct/gateway tokens and unavailable for direct bearers. Managed gateway sessions can rotate stored access material. For discovered org workspace profiles, refresh uses `gatewayConnectionId` to refresh the source gateway session when needed, then mints a fresh delegated child token for the workspace.

## Related

- [IDE Control Plane](/guides/ide-control-plane)
- [IDE Profiles and Auth](/concepts/ide-profiles-and-auth)
- [IDE State Files](/reference/config/ide-state)
