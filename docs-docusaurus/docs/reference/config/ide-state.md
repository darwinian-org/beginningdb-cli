---
sidebar_position: 2
title: "IDE State Files"
description: "Profiles, sessions, secrets, and runtime metadata under ~/.bgng/ide."
---


# IDE State Files

The IDE control plane writes JSON under `~/.bgng/ide/`.

## `profiles.json`

Array of `IdeProfileRecord` values. Profiles are either `beginningdb.direct` or `beginningdb.gateway`.

Direct profiles store `baseUrl`, `tenantId`, `workspaceId`, `filesystemId`, and computed `pathPrefix`.

Gateway connection profiles store `gatewayUrl`, `workspaceId`, `filesystemId`, and `pathPrefix: "/"`. They own the DAH gateway session material in `sessions.json` and `secrets.json`.

Discovered org workspace profiles are also gateway profiles, but they point back to a gateway connection with `gatewayConnectionId`. For org workspaces, `id == workspaceId == filesystemId`; optional `orgId` and `rebacResource` fields preserve product and authorization context.

Delegated VFS child tokens are not persisted in `profiles.json`, `sessions.json`, or `secrets.json`. They are minted on demand by `bgng ide profiles resolve <workspaceId> --json` and `bgng ide auth refresh <workspaceId> --json`.

## `sessions.json`

```ts
{
  gatewaySessions: Record<string, GatewaySessionRecord>;
}
```

Gateway session strategies are `manual-token` and `managed-session`.

## `secrets.json`

```ts
{
  directTokens: Record<string, string>;
  gatewayRefreshSecrets: Record<string, GatewayRefreshSecretRecord>;
}
```

This file is plain-text JSON. It is not encrypted and is not stored in the OS keychain.

## `runtime.json`

```ts
{
  selectedTarget?: 'stock-vscode' | 'packaged-fork';
  selectedProfileId?: string;
  cliContractVersion: 1;
}
```

When absent, runtime metadata defaults to `{ cliContractVersion: 1 }`.

## Related

- [IDE Profiles and Auth](/concepts/ide-profiles-and-auth)
- [IDE Control Plane](/guides/ide-control-plane)
- [bgng ide](/reference/cli/ide)
