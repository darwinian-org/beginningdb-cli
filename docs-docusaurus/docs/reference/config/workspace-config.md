---
sidebar_position: 1
title: "Workspace Config"
description: "BgngConfig v2 fields and migration notes."
---


# Workspace Config

`~/.bgng/config.json` is the main `bgng` config file.

## Schema

```ts
interface BgngConfig {
  version: 2;
  apiKey: string;
  transcriptLang: string;
  transcriptMode: 'native' | 'auto' | 'generate';
  collections: Record<string, CollectionConfig>;
  s3Adapter?: {
    adapterUrl?: string;
    adminToken?: string;
  };
}

interface CollectionConfig {
  path: string;
  pattern?: string;
  includeByDefault?: boolean;
}
```

## Defaults

`bgng init` creates `transcripts` and `notes` collections, both with `**/*.md` and `includeByDefault: true`.

## Migration

Version 1 used `qmdCollectionName`. On read, v1 is translated into v2 with one collection whose path is the transcripts directory. The migrated object is persisted the next time the config is written.

## Environment overrides

Env vars override config at runtime and are not written back. See [Environment Variables](/reference/env-vars).

## Related

- [Workspace State](/concepts/workspace-state)
- [Collections](/reference/cli/collection)
- [S3 Adapter Admin](/guides/s3-adapter-admin)
