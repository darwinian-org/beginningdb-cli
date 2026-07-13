---
sidebar_position: 11
title: "bgng context"
description: "Manage qmd context descriptions."
---


# `bgng context`

Context descriptions are attached to search results and help downstream LLMs interpret content.

## Commands

```bash
bgng context list
bgng context list --json
bgng context set transcripts /ThePrimeagen "Rust, vim, and productivity videos"
bgng context remove transcripts /ThePrimeagen
bgng context global "Personal knowledge base of transcripts and notes"
bgng context global
```

## Subcommands

| Subcommand | Args |
|---|---|
| `list` | none |
| `set` | `<collection> <path> <text>` |
| `remove` | `<collection> <path>` |
| `global` | optional `[text]` |

The most specific prefix wins. Transcript capture automatically adds channel-level and video-level context.

## Related

- [Search and Query](/reference/cli/search-and-query)
- [Personal Knowledge Base](/guides/personal-knowledge-base)
