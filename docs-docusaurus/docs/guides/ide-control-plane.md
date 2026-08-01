---
sidebar_position: 2
title: "IDE Control Plane"
description: "Install the VSCode extension, connect profiles, store auth, and open workspaces."
---


# IDE Control Plane

The IDE control plane lets `bgng` install the BeginningDB VSCode extension, manage profiles, store auth, refresh gateway sessions, and hand resolved profile JSON to the extension.

## Install the extension

```bash
bgng ide install
bgng ide install --json
```

`install` locates the target VSCode extensions directory, locates the bundled VSIX, removes any previous install of the same extension id, and unzips the new version. `bgng ide update` currently runs the same path. `bgng ide repair` reinstalls only when the expected install directory is missing.

## Connect profiles

Direct BeginningDB:

```bash
bgng ide connect --mode beginningdb.direct --id local-dev --label "Local dev" --base-url http://127.0.0.1:8080 --tenant-id 1 --filesystem-id main
```

Gateway worker:

```bash
bgng ide connect --mode beginningdb.gateway --id staging --label "Staging" --gateway-url https://gateway-worker.example.com --workspace-id staging
```

Add `--verify` to probe connectivity before saving. Failed verification prevents the profile from being written. `--filesystem-id` is still accepted as a compatibility alias, but new org workspaces should use `workspaceId`.

There are two gateway profile roles:

- A gateway connection profile, such as `staging`, stores the gateway URL and DAH session material.
- A discovered org workspace profile, such as `fs_docs_123`, is created by `profiles sync` and uses `id == workspaceId == filesystemId`.

## Login

Direct profile:

```bash
bgng ide login --profile local-dev --token "Bearer xyz123"
```

Gateway manual token:

```bash
bgng ide login --profile staging --token "DAH access token"
```

Gateway managed session:

```bash
bgng ide login --profile staging
bgng ide login --profile staging --dah-origin https://auth-staging-main.darwinian.dev
```

## Open and diagnose

```bash
bgng ide open --profile staging --workspace "$HOME/work/myproject"
bgng ide profiles list
bgng ide profiles sync --from staging
bgng ide profiles resolve staging --json
bgng ide profiles resolve fs_docs_123 --json
bgng ide doctor
```

`profiles sync --from staging` discovers accessible org workspaces through the gateway and stores local workspace profiles with `gatewayConnectionId: "staging"`. Child tokens are not stored.

`profiles resolve --json` is the canonical contract the VSCode extension parses. For a discovered org workspace, resolve mints a short-lived `delegated-vfs` child token from the source gateway connection session.

## Refresh and clear auth

```bash
bgng ide auth refresh staging
bgng ide auth refresh fs_docs_123
bgng ide auth refresh staging --verify
bgng ide auth clear staging
```

Manual tokens are not refreshable. Direct bearers are not refreshable. Managed gateway sessions can be refreshed using stored DAH refresh material. For discovered org workspace profiles, `auth refresh` refreshes the source gateway session if needed and returns a freshly minted delegated child token for the target workspace.

## Related

- [IDE Profiles and Auth](/concepts/ide-profiles-and-auth)
- [IDE State Files](/reference/config/ide-state)
- [bgng ide](/reference/cli/ide)
