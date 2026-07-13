---
sidebar_position: 10
title: "bgng collection"
description: "Manage qmd collections."
---


# `bgng collection`

Collections define named roots and globs for qmd indexing.

## Commands

```bash
bgng collection list
bgng collection list --json
bgng collection add code ~/Projects/awesome --pattern "**/*.ts"
bgng collection add archive ~/Old --no-default
bgng collection remove archive
```

## Subcommands

| Subcommand | Args | Notes |
|---|---|---|
| `list` | none | `--json` emits collection records and doc counts. |
| `add` | `<name> <path>` | Supports `--pattern` and `--no-default`. |
| `remove` | `<name>` | Removes config only; files are untouched. |

`--no-default` excludes the collection from default search scope. Users must pass `-c <name>` to search it.

## Related

- [bgng import](/reference/cli/import)
- [Search and Query](/reference/cli/search-and-query)
- [Workspace Config](/reference/config/workspace-config)
