# Beginning CLI Docs

This directory contains the Docusaurus documentation site for the `bgng` CLI.

## Local development

```bash
bun install
bun run start --port 3030 --no-open
```

## Production build

```bash
bun run typecheck
bun run clear
bun run build
bun run check:source-anchors
```

## Content sources

User-facing docs are ported from `.ai/knowledges/00_onboarding/` and `.ai/knowledges/02_cli/`. Real pages include `Source:` comments that point back to those repo-root-relative source files.

## Deploy

Cloudflare Pages wiring lives in `wrangler.toml` and `bun run deploy:pages`. Custom domain configuration is handled in the Cloudflare dashboard, not in this repo.
