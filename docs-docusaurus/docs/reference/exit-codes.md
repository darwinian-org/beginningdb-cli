---
sidebar_position: 4
title: "Exit Codes"
description: "Process exit code conventions for bgng."
---


# Exit Codes

Every command returns an integer process exit code.

| Code | Meaning |
|---|---|
| `0` | Success. |
| `1` | `BgngError`, typed CLI errors, API errors, config errors, or unexpected errors. |

There are no other meaningful exit codes today. Scripts that need to branch by failure type should parse stderr or use `--json` where the command supports structured output.

## Related

- [CLI Reference](/reference/cli/)
- [The Three Surfaces](/concepts/three-surfaces)
