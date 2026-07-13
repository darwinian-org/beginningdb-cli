---
sidebar_position: 1
title: "CLI Reference"
description: "Reference index for bgng commands."
---


# CLI Reference

Use this section when you know the command family and need syntax, flags, output shape, or safety notes.

## Built-ins

```bash
bgng --help
bgng --version
```

## Command groups

- [bgng init](/reference/cli/init)
- [bgng url](/reference/cli/url)
- [bgng queue](/reference/cli/queue)
- [bgng search and query](/reference/cli/search-and-query)
- [bgng status](/reference/cli/status)
- [bgng get](/reference/cli/get)
- [bgng import](/reference/cli/import)
- [bgng reindex](/reference/cli/reindex)
- [bgng collection](/reference/cli/collection)
- [bgng context](/reference/cli/context)
- [bgng ide](/reference/cli/ide)
- [bgng db](/reference/cli/db)
- [bgng s3](/reference/cli/s3)

## Output conventions

Commands write user-facing output to stdout and errors to stderr. Many commands support `--json`; those JSON payloads are the stable surface for scripts and for the VSCode extension.

## Related

- [The Three Surfaces](/concepts/three-surfaces)
- [Environment Variables](/reference/env-vars)
- [Exit Codes](/reference/exit-codes)
