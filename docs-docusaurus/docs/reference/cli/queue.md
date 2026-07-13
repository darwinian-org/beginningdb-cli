---
sidebar_position: 4
title: "bgng queue"
description: "Manage the Markdown URL queue."
---


# `bgng queue`

The queue stores pending and processed YouTube URLs in `~/.bgng/queue.md`.

## Add URLs

```bash
bgng queue add "https://www.youtube.com/watch?v=A"
cat urls.txt | bgng queue add -
```

Duplicates are skipped if the URL is already pending or already processed.

## List URLs

```bash
bgng queue list
bgng queue list --pending
bgng queue list --processed
bgng queue list --json
```

`--json` emits arrays for pending URLs and processed entries.

## Process the queue

```bash
bgng url batch-process
```

The queue parser only preserves the `## Pending` and `## Processed` sections. Hand edits outside those sections are dropped on rewrite.

## Related

- [bgng url](/reference/cli/url)
- [Personal Knowledge Base](/guides/personal-knowledge-base)
- [Workspace State](/concepts/workspace-state)
