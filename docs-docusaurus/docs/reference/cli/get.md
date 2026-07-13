---
sidebar_position: 7
title: "bgng get"
description: "Retrieve a document from the qmd index."
---


# `bgng get`

Retrieves a document by path fragment or 6-character doc id.

## Usage

```bash
bgng get "2026-05-30/how-to-build"
bgng get "#a3f2c1"
bgng get "how-to-build" --from 20 --lines 50
bgng get "how-to-build" --json
```

## Flags

| Flag | Description |
|---|---|
| `--from=<n>` | Start at this line. |
| `--lines=<n>` | Maximum lines to return. |
| `--json` | Emit `{ path, title, body }` on hit. |

On miss, human output includes fuzzy suggestions.

## Related

- [Search and Query](/reference/cli/search-and-query)
- [Personal Knowledge Base](/guides/personal-knowledge-base)
