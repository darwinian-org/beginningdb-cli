---
sidebar_position: 6
title: "bgng status"
description: "Inspect workspace and index health."
---


# `bgng status`

Shows local workspace health.

## Usage

```bash
bgng status
bgng status --json
```

## Reports

- Whether the workspace is initialized.
- Workspace home.
- Transcript count on disk.
- Indexed-document count.
- Whether embeddings are up to date.
- Per-collection counts.
- Queue pending and processed counts.
- Disk usage in MB.

## Related

- [Workspace State](/concepts/workspace-state)
- [bgng reindex](/reference/cli/reindex)
- [Personal Knowledge Base](/guides/personal-knowledge-base)
