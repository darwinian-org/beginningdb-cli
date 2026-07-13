---
sidebar_position: 1
title: "Installation"
description: "Install and verify the BeginningDB bgng and bgdb command-line tools."
---

# Installation

The public `@beginningdb/cli` package installs two distinct binaries:

- `bgng` for personal knowledge workflows and the BeginningDB IDE control plane.
- `bgdb` for direct BeginningDB filesystem, administration, identity, and ReBAC operations.

## Requirements

- Node.js 22 or 24.
- npm 11.16 or newer.
- A SupaData API key only if you plan to capture YouTube transcripts.

Docker, Cargo, Bun, and external local services are not required for the
installed personal knowledge-base workflow.

## Install the pinned release

```bash
npm install --global @beginningdb/cli@0.1.0
bgng --version
bgdb --version
```

Both version commands must print `0.1.0`. The published package includes npm
provenance from its protected GitHub release workflow.

If global installation fails with a permissions error, use a user-local npm
prefix and ensure its binary directory is on `PATH`:

```bash
npm config set prefix ~/.local
npm install --global @beginningdb/cli@0.1.0
export PATH="$HOME/.local/bin:$PATH"
```

## Install the BeginningDB extension

```bash
bgng ide install
```

The CLI downloads the exact `beginningdb-cloudfs-0.1.0.vsix` GitHub release,
verifies the SHA-256 digest pinned in `@beginningdb/cli@0.1.0`, installs the
extension, and removes its private temporary download directory. Do not use an
unverified VSIX. `BGNG_IDE_VSIX_PATH` is an explicit local-development override.

## Developer source fallback

The npm package is the normal consumer path. For development or registry
recovery, use the signed public Git tag:

```bash
git clone https://github.com/iminds-io/beginningdb-cli.git
cd beginningdb-cli
git checkout --detach v0.1.0
bun install --frozen-lockfile
bun run verify:release
bun run link
```

Confirm the tag signature before using the fallback:

```bash
git verify-tag v0.1.0
```

## Related

- [First Run](/getting-started/first-run)
- [Workspace State](/concepts/workspace-state)
- [CLI Overview](/reference/cli/)
