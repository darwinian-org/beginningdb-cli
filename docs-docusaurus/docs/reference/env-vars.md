---
sidebar_position: 3
title: "Environment Variables"
description: "Environment variables consumed by bgng."
---


# Environment Variables

`bgng` reads env vars at command execution time. Env values override file-backed config and are never written back.

| Variable | Effect |
|---|---|
| `BGNG_HOME` | Overrides the workspace root. |
| `BGNG_SUPADATA_API_KEY` | Preferred SupaData key. |
| `SUPADATA_API_KEY` | Fallback SupaData key. |
| `BGDB_S3_ADAPTER_URL` | Default S3 adapter admin URL. |
| `BGDB_S3_ADAPTER_ADMIN_TOKEN` | Default S3 adapter admin bearer. |
| `BGNG_IDE_VSIX_PATH` | Override bundled VSIX path. |
| `BGNG_IDE_VSCODE_EXTENSIONS_DIR` | Override target VSCode extensions directory. |
| `BGNG_IDE_VSCODE_APP` | Override VSCode app bundle path. |

The binary also loads a CWD-local `.env` file before clipanion boots. Existing process environment values are not overwritten by `.env`.

## Related

- [Workspace Config](/reference/config/workspace-config)
- [Installation](/getting-started/installation)
- [S3 Adapter Admin](/guides/s3-adapter-admin)
