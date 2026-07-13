import { Command, Option } from 'clipanion';
import { beginningDbRequest } from '../../services/beginningdb/client.js';
import { BgngError } from '../../types.js';
import { BgdbBaseCommand } from './BaseCommand.js';

const ROUTES = [
  { method: 'GET', path: '/healthz', description: 'Health probe' },
  { method: 'GET', path: '/readyz', description: 'Readiness probe' },
  { method: 'GET', path: '/metrics', description: 'Prometheus metrics' },
  { method: 'GET', path: '/v1/openapi.json', description: 'Server route manifest' },
  { method: 'GET', path: '/v1/admin/version', description: 'Version information' },
  { method: 'GET', path: '/v1/admin/capacity', description: 'Capacity information' },
  { method: 'GET', path: '/v1/admin/tenants/{id}', description: 'Tenant information' },
  { method: 'GET', path: '/v1/admin/tenants/{id}/usage', description: 'Tenant usage' },
  { method: 'GET', path: '/v1/stat/{path}', description: 'Path metadata' },
  { method: 'GET', path: '/v1/fs/{path}', description: 'Read file' },
  { method: 'HEAD', path: '/v1/fs/{path}', description: 'Read file headers' },
  { method: 'PUT', path: '/v1/fs/{path}', description: 'Write file' },
  { method: 'PATCH', path: '/v1/fs/{path}', description: 'Patch file' },
  { method: 'DELETE', path: '/v1/fs/{path}', description: 'Delete path or placement' },
  { method: 'MKCOL', path: '/v1/fs/{path}', description: 'Create directory' },
  { method: 'MOVE', path: '/v1/fs/{path}', description: 'Move path' },
  { method: 'GET', path: '/v1/list/{path}', description: 'List path prefix' },
  { method: 'GET', path: '/v1/files/{inode_id}/placements', description: 'List placements' },
  { method: 'GET', path: '/v1/search', description: 'Search paths' },
  { method: 'GET', path: '/v1/changes', description: 'Read changes' },
  { method: 'POST', path: '/v1/authz/check', description: 'Product authorization check' },
  { method: 'POST', path: '/v1/authz/check-batch', description: 'Product authorization batch check' },
  { method: 'POST', path: '/v1/authz/explain', description: 'Product authorization explanation' },
  { method: 'GET', path: '/v1/authz/who-can', description: 'List subjects with access' },
  { method: 'GET', path: '/v1/authz/relationships', description: 'List authorization relationships' },
  { method: 'POST', path: '/v1/authz/grants', description: 'Create authorization grant' },
  { method: 'DELETE', path: '/v1/authz/grants', description: 'Revoke authorization grant by exact selectors' },
  { method: 'DELETE', path: '/v1/authz/grants/{grant_id}', description: 'Revoke authorization grant by id' },
  { method: 'POST', path: '/v1/identities', description: 'Create identity' },
  { method: 'GET', path: '/v1/identities', description: 'List identities' },
  { method: 'GET', path: '/v1/identities/{type}/{id}', description: 'Show identity' },
  { method: 'GET', path: '/v1/identities/{type}/{id}/lineage', description: 'Show identity authorization lineage' },
  { method: 'POST', path: '/v1/shares', description: 'Grant share' },
  { method: 'GET', path: '/v1/shares', description: 'List shares' },
  { method: 'DELETE', path: '/v1/shares', description: 'Revoke share' },
  { method: 'DELETE', path: '/v1/shares/{grant_id}', description: 'Revoke share by grant id' },
  { method: 'POST', path: '/v1/links', description: 'Create link' },
  { method: 'GET', path: '/v1/links', description: 'List links' },
  { method: 'GET', path: '/v1/links/{id}', description: 'Inspect link' },
  { method: 'DELETE', path: '/v1/links/{id}', description: 'Revoke link' },
  { method: 'POST', path: '/v1/locks/acquire', description: 'Acquire a collaborative edit lock' },
  { method: 'GET', path: '/v1/locks/status', description: 'Inspect a collaborative edit lock' },
  { method: 'POST', path: '/v1/locks/renew', description: 'Renew a collaborative edit lock' },
  { method: 'POST', path: '/v1/locks/release', description: 'Release a collaborative edit lock' },
  { method: 'GET', path: '/v1/admin/authz/schema', description: 'Read authorization schema' },
  { method: 'PUT', path: '/v1/admin/authz/schema', description: 'Write authorization schema' },
  { method: 'GET', path: '/v1/admin/authz/relationships', description: 'List authorization relationships as admin' },
  { method: 'GET', path: '/v1/admin/authz/health', description: 'Authorization runtime health' },
  { method: 'POST', path: '/v1/admin/authz/reconcile', description: 'Inspect authorization relationship delivery state' },
];

export class BgdbApiGroupCommand extends Command {
  static paths = [['api']];
  static usage = Command.Usage({ description: 'Discover and call BeginningDB HTTP APIs' });

  async execute(): Promise<number> {
    this.context.stdout.write('Discover and call BeginningDB HTTP APIs. Run `bgdb api --help` for commands.\n');
    return 0;
  }
}

export class BgdbApiListCommand extends BgdbBaseCommand {
  static paths = [['api', 'ls']];
  static usage = Command.Usage({ description: 'List known BeginningDB routes' });

  protected async run(): Promise<void> {
    if (this.json) {
      this.writeJson({ routes: ROUTES });
      return;
    }
    for (const route of ROUTES) {
      this.context.stdout.write(`${route.method} ${route.path} ${route.description}\n`);
    }
  }
}

export class BgdbApiSpecCommand extends BgdbBaseCommand {
  static paths = [['api', 'spec']];
  static usage = Command.Usage({ description: 'Emit the known BeginningDB route manifest' });

  protected async run(): Promise<void> {
    this.writeJson({ version: 1, source: 'bgdb-cli-static-until-server-manifest', routes: ROUTES });
  }
}

export class BgdbApiCallCommand extends BgdbBaseCommand {
  static paths = [['api', 'call']];
  static usage = Command.Usage({ description: 'Call a BeginningDB HTTP route' });

  methodArg = Option.String({ required: true });
  pathArg = Option.String({ required: true });
  body = Option.String('--body', { description: 'Raw request body' });
  jsonBody = Option.String('--json-body', { description: 'JSON request body' });
  yes = Option.Boolean('--yes', false, { description: 'Confirm unsafe methods' });

  protected async run(): Promise<void> {
    const method = this.methodArg.toUpperCase();
    if (!isSafeMethod(method) && !this.yes) {
      throw new BgngError('Refusing unsafe API call without --yes.');
    }
    if (this.body && this.jsonBody) {
      throw new BgngError('Use either --body or --json-body, not both.');
    }
    const target = await this.target();
    const headers: Record<string, string> = {};
    let body: BodyInit | undefined;
    if (this.jsonBody) {
      JSON.parse(this.jsonBody);
      headers['content-type'] = 'application/json';
      body = this.jsonBody;
    } else if (this.body) {
      body = this.body;
    }
    const response = await beginningDbRequest({
      baseUrl: target.baseUrl,
      method,
      path: normalizeApiPath(this.pathArg),
      tenantId: target.tenantId,
      token: target.token,
      headers,
      body,
    });
    const payload = {
      ok: response.ok,
      status: response.status,
      headers: Object.fromEntries(response.headers.entries()),
      body: parseMaybeJson(response.text),
    };
    if (this.json) {
      this.writeJson(payload);
      return;
    }
    this.context.stdout.write(response.text.endsWith('\n') ? response.text : `${response.text}\n`);
  }
}

function isSafeMethod(method: string): boolean {
  return ['GET', 'HEAD', 'OPTIONS'].includes(method);
}

function normalizeApiPath(value: string): string {
  return value.startsWith('/') ? value : `/${value}`;
}

function parseMaybeJson(text: string): unknown {
  if (!text) {
    return undefined;
  }
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
