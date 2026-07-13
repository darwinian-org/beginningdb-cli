---
sidebar_position: 9
title: "bgng reindex"
description: "Update qmd indexes and embeddings."
---


# `bgng reindex`

Updates the qmd index and generates missing embeddings.

## Usage

```bash
bgng reindex
bgng reindex --force
bgng reindex -c notes
bgng reindex -c notes --force
```

## Flags

| Flag | Description |
|---|---|
| `--force` | Regenerate all embeddings from scratch. |
| `-c, --collection=<name>` | Limit to one collection. |

Use `--force` after suspected index corruption or when you need a clean embedding pass.

## Related

- [bgng status](/reference/cli/status)
- [Personal Knowledge Base](/guides/personal-knowledge-base)
