import { Command, Option } from 'clipanion';
import { BgngError } from '../types.js';
import { bold, cyan, dim, green, yellow } from '../utils/formatting.js';
import { beginningDbJsonRequest, beginningDbRequest } from '../services/beginningdb/client.js';
import {
  requireTenantId,
  resolveBeginningDbTarget,
  resolveDbPath,
  resolveSearchPathPrefix,
  type BeginningDbTarget,
} from '../services/beginningdb/resolve-target.js';

type CommandOutput = NodeJS.WritableStream;

abstract class DbBaseCommand extends Command {
  json = Option.Boolean('--json', false, {
    description: 'Output as JSON when supported',
  });

  profile = Option.String('--profile', {
    description: 'IDE profile id to use for direct BeginningDB access',
  });

  baseUrl = Option.String('--base-url', {
    description: 'Direct BeginningDB base URL',
  });

  tenantId = Option.String('--tenant-id', {
    description: 'Tenant id for direct BeginningDB requests',
  });

  token = Option.String('--token', {
    description: 'Bearer token for direct BeginningDB requests',
  });

  filesystemId = Option.String('--filesystem-id', {
    description: 'Resolve paths under /.bgdb-vfs/filesystems/<filesystemId>',
  });

  pathPrefix = Option.String('--path-prefix', {
    description: 'Explicit path prefix to apply before path resolution',
  });

  rawPaths = Option.Boolean('--raw-paths', false, {
    description: 'Treat command paths as raw backend paths instead of prefixing with the active path prefix',
  });

  async execute(): Promise<number> {
    try {
      await this.run();
      return 0;
    } catch (error) {
      if (error instanceof BgngError) {
        this.context.stderr.write(`error: ${error.message}\n`);
        return error.exitCode;
      }
      this.context.stderr.write(`error: ${String(error)}\n`);
      return 1;
    }
  }

  protected abstract run(): Promise<void>;

  protected async target(input: { tenantRequired?: boolean } = {}): Promise<BeginningDbTarget> {
    const target = await resolveBeginningDbTarget({
      profileId: this.profile,
      baseUrl: this.baseUrl,
      tenantId: this.tenantId ? parseInteger(this.tenantId, '--tenant-id') : undefined,
      token: this.token,
      pathPrefix: this.pathPrefix,
      filesystemId: this.filesystemId,
    });
    if (input.tenantRequired) {
      requireTenantId(target);
    }
    return target;
  }

  protected output(): CommandOutput {
    return this.context.stdout as unknown as CommandOutput;
  }

  protected resolvedPath(target: BeginningDbTarget, userPath: string): string {
    return resolveDbPath(target, userPath, { rawPaths: this.rawPaths });
  }

  protected resolvedSearchPrefix(target: BeginningDbTarget, explicitPrefix?: string): string | undefined {
    return resolveSearchPathPrefix(target, explicitPrefix, { rawPaths: this.rawPaths });
  }
}

export class DbHealthCommand extends DbBaseCommand {
  static paths = [['db', 'health']];
  static usage = Command.Usage({ description: 'Check BeginningDB healthz' });

  protected async run(): Promise<void> {
    const target = await this.target();
    const response = await beginningDbJsonRequest<Record<string, unknown>>({
      baseUrl: target.baseUrl,
      method: 'GET',
      path: '/healthz',
    });
    if (this.json) {
      this.output().write(
        `${JSON.stringify({ baseUrl: target.baseUrl, ok: response.ok, status: response.status, body: response.json ?? response.text }, null, 2)}\n`
      );
      return;
    }
    if (!response.ok) {
      throw new BgngError(`BeginningDB health probe failed (${response.status}): ${response.text || 'unknown error'}`);
    }
    this.output().write(`${green('ok')} ${target.baseUrl}\n`);
  }
}

export class DbDoctorCommand extends DbBaseCommand {
  static paths = [['db', 'doctor']];
  static usage = Command.Usage({ description: 'Diagnose direct BeginningDB connectivity' });

  protected async run(): Promise<void> {
    const target = await this.target();
    const health = await beginningDbRequest({
      baseUrl: target.baseUrl,
      method: 'GET',
      path: '/healthz',
    });
    const namespacePath = target.pathPrefix === '/' ? '/v1/stat' : `/v1/stat${target.pathPrefix}`;
    const namespace = typeof target.tenantId === 'number'
      ? await beginningDbRequest({
          baseUrl: target.baseUrl,
          method: 'GET',
          path: namespacePath,
          tenantId: target.tenantId,
          token: target.token,
        })
      : undefined;

    const payload = {
      target,
      health: { ok: health.ok, status: health.status, text: health.text },
      namespace: namespace
        ? { ok: namespace.ok, status: namespace.status, text: namespace.text }
        : undefined,
    };

    if (this.json) {
      this.output().write(`${JSON.stringify(payload, null, 2)}\n`);
      return;
    }

    this.output().write(`${bold('BeginningDB Doctor')}\n`);
    this.output().write(`baseUrl: ${target.baseUrl}\n`);
    this.output().write(`health: ${health.ok ? green(String(health.status)) : yellow(String(health.status))}\n`);
    if (namespace) {
      this.output().write(`namespace: ${namespace.ok ? green(String(namespace.status)) : yellow(String(namespace.status))}\n`);
    }
  }
}

export class DbStatCommand extends DbBaseCommand {
  static paths = [['db', 'stat']];
  static usage = Command.Usage({ description: 'Fetch stat metadata for a BeginningDB path' });
  targetPath = Option.String({ required: true });

  protected async run(): Promise<void> {
    const target = await this.target({ tenantRequired: true });
    const path = this.resolvedPath(target, this.targetPath);
    const response = await beginningDbJsonRequest<Record<string, unknown>>({
      baseUrl: target.baseUrl,
      method: 'GET',
      path: `/v1/stat${path}`,
      tenantId: target.tenantId,
      token: target.token,
    });
    assertOk(response, `stat ${path}`);
    if (this.json) {
      this.output().write(`${JSON.stringify(response.json, null, 2)}\n`);
      return;
    }
    const body = response.json ?? {};
    this.output().write(
      `${body['kind'] ?? 'unknown'} ${body['path'] ?? path} size=${body['size'] ?? 'unknown'} inode=${body['inode_id'] ?? 'unknown'} version=${body['version'] ?? 'unknown'}\n`
    );
  }
}

export class DbCatCommand extends DbBaseCommand {
  static paths = [['db', 'cat']];
  static usage = Command.Usage({ description: 'Read a file from BeginningDB' });
  targetPath = Option.String({ required: true });

  protected async run(): Promise<void> {
    const target = await this.target({ tenantRequired: true });
    const path = this.resolvedPath(target, this.targetPath);
    const response = await beginningDbRequest({
      baseUrl: target.baseUrl,
      method: 'GET',
      path: `/v1/fs${path}`,
      tenantId: target.tenantId,
      token: target.token,
    });
    assertOk(response, `cat ${path}`);
    this.output().write(response.text.endsWith('\n') ? response.text : `${response.text}\n`);
  }
}

export class DbPutCommand extends DbBaseCommand {
  static paths = [['db', 'put']];
  static usage = Command.Usage({ description: 'Write a file to BeginningDB' });
  targetPath = Option.String({ required: true });
  body = Option.String('--body', {
    description: 'Inline text body to write. When omitted, read from stdin if piped.',
  });

  protected async run(): Promise<void> {
    const target = await this.target({ tenantRequired: true });
    const path = this.resolvedPath(target, this.targetPath);
    const body = this.body ?? (await readFromStdin());
    if (typeof body !== 'string') {
      throw new BgngError('Missing request body: provide --body or pipe content on stdin.');
    }
    const response = await beginningDbRequest({
      baseUrl: target.baseUrl,
      method: 'PUT',
      path: `/v1/fs${path}`,
      tenantId: target.tenantId,
      token: target.token,
      body,
    });
    assertExpectedStatus(response, [200, 201, 204], `put ${path}`);
    if (this.json) {
      this.output().write(`${JSON.stringify({ path, status: response.status }, null, 2)}\n`);
      return;
    }
    this.output().write(`${green('wrote')} ${path}\n`);
  }
}

export class DbMkdirCommand extends DbBaseCommand {
  static paths = [['db', 'mkdir']];
  static usage = Command.Usage({ description: 'Create a directory in BeginningDB' });
  targetPath = Option.String({ required: true });

  protected async run(): Promise<void> {
    const target = await this.target({ tenantRequired: true });
    const path = this.resolvedPath(target, this.targetPath);
    const response = await beginningDbRequest({
      baseUrl: target.baseUrl,
      method: 'MKCOL',
      path: `/v1/fs${path}`,
      tenantId: target.tenantId,
      token: target.token,
    });
    assertExpectedStatus(response, [201, 409], `mkdir ${path}`);
    if (this.json) {
      this.output().write(`${JSON.stringify({ path, status: response.status }, null, 2)}\n`);
      return;
    }
    this.output().write(`${green('directory')} ${path}\n`);
  }
}

export class DbRmCommand extends DbBaseCommand {
  static paths = [['db', 'rm']];
  static usage = Command.Usage({ description: 'Delete a path from BeginningDB' });
  targetPath = Option.String({ required: true });
  everywhere = Option.Boolean('--everywhere', false, {
    description: 'Force delete-everywhere semantics',
  });

  protected async run(): Promise<void> {
    const target = await this.target({ tenantRequired: true });
    const path = this.resolvedPath(target, this.targetPath);
    const suffix = this.everywhere ? '?action=delete_everywhere' : '';
    const response = await beginningDbRequest({
      baseUrl: target.baseUrl,
      method: 'DELETE',
      path: `/v1/fs${path}${suffix}`,
      tenantId: target.tenantId,
      token: target.token,
    });
    assertExpectedStatus(response, [200, 204], `rm ${path}`);
    if (this.json) {
      this.output().write(`${JSON.stringify({ path, status: response.status }, null, 2)}\n`);
      return;
    }
    this.output().write(`${green('deleted')} ${path}\n`);
  }
}

export class DbSearchCommand extends DbBaseCommand {
  static paths = [['db', 'search']];
  static usage = Command.Usage({ description: 'Search BeginningDB paths' });
  query = Option.String({ required: true });
  mode = Option.String('--mode', 'keyword', {
    description: 'Search mode: keyword, vector, or hybrid',
  });
  limit = Option.String('--limit', '10');
  offset = Option.String('--offset', '0');
  resultShape = Option.String('--result-shape', 'paths', {
    description: 'Search result shape: paths or files',
  });
  includeSnippets = Option.Boolean('--include-snippets', false, {
    description: 'Include keyword snippets when result shape is files',
  });
  pathPrefix = Option.String('--path-prefix', {
    description: 'Optional search path prefix. Defaults to the active profile namespace.',
  });

  protected async run(): Promise<void> {
    const target = await this.target({ tenantRequired: true });
    if (!['keyword', 'vector', 'hybrid'].includes(this.mode)) {
      throw new BgngError(`Unsupported search mode: ${this.mode}`);
    }
    if (!['paths', 'files'].includes(this.resultShape)) {
      throw new BgngError(`Unsupported search result shape: ${this.resultShape}`);
    }
    const url = new URL('/v1/search', target.baseUrl);
    url.searchParams.set('q', this.query);
    url.searchParams.set('limit', String(parseInteger(this.limit, '--limit')));
    url.searchParams.set('offset', String(parseInteger(this.offset, '--offset')));
    url.searchParams.set('mode', this.mode);
    url.searchParams.set('result_shape', this.resultShape);
    if (this.includeSnippets) {
      url.searchParams.set('include_snippets', 'true');
    }
    const pathPrefix = this.resolvedSearchPrefix(target, this.pathPrefix);
    if (pathPrefix) {
      url.searchParams.set('path_prefix', pathPrefix);
    }
    const response = await beginningDbJsonRequest<Record<string, unknown>>({
      baseUrl: target.baseUrl,
      method: 'GET',
      path: `${url.pathname}${url.search}`,
      tenantId: target.tenantId,
      token: target.token,
    });
    assertOk(response, `search ${this.query}`);
    const body = response.json ?? {};
    if (this.json) {
      this.output().write(`${JSON.stringify(body, null, 2)}\n`);
      return;
    }
    const results = Array.isArray(body['results']) ? (body['results'] as unknown[]) : [];
    if (results.length === 0) {
      this.output().write(`${yellow('!')} No results for ${bold(this.query)}\n`);
      return;
    }
    this.output().write(`${green(`${results.length} result(s)`)} for ${bold(this.query)} ${dim(`mode=${this.mode}`)}\n`);
    for (const result of results) {
      this.output().write(`- ${String(result)}\n`);
    }
  }
}

export class DbChangesCommand extends DbBaseCommand {
  static paths = [['db', 'changes']];
  static usage = Command.Usage({ description: 'Poll BeginningDB changes' });
  cursor = Option.String('--cursor', '0');
  pathPrefix = Option.String('--path-prefix', {
    description: 'Optional changes path prefix. Defaults to the active profile namespace.',
  });

  protected async run(): Promise<void> {
    const target = await this.target({ tenantRequired: true });
    const url = new URL('/v1/changes', target.baseUrl);
    url.searchParams.set('cursor', String(parseInteger(this.cursor, '--cursor')));
    const pathPrefix = this.resolvedSearchPrefix(target, this.pathPrefix);
    if (pathPrefix) {
      url.searchParams.set('path_prefix', pathPrefix);
    }
    const response = await beginningDbJsonRequest<Record<string, unknown>>({
      baseUrl: target.baseUrl,
      method: 'GET',
      path: `${url.pathname}${url.search}`,
      tenantId: target.tenantId,
      token: target.token,
    });
    assertOk(response, `changes ${url.search}`);
    const body = response.json ?? {};
    if (this.json) {
      this.output().write(`${JSON.stringify(body, null, 2)}\n`);
      return;
    }
    const changes = Array.isArray(body['changes']) ? (body['changes'] as Array<Record<string, unknown>>) : [];
    if (changes.length === 0) {
      this.output().write(`${dim('No changes')}\n`);
      return;
    }
    for (const change of changes) {
      this.output().write(`${change['seq'] ?? '?'} ${change['type'] ?? 'changed'} ${change['path'] ?? ''}\n`);
    }
  }
}

export class DbMoveCommand extends DbBaseCommand {
  static paths = [['db', 'mv']];
  static usage = Command.Usage({ description: 'Move a file in BeginningDB' });
  sourcePath = Option.String({ required: true });
  destinationPath = Option.String({ required: true });

  protected async run(): Promise<void> {
    const target = await this.target({ tenantRequired: true });
    const source = this.resolvedPath(target, this.sourcePath);
    const destination = this.resolvedPath(target, this.destinationPath);
    const response = await beginningDbRequest({
      baseUrl: target.baseUrl,
      method: 'MOVE',
      path: `/v1/fs${source}`,
      tenantId: target.tenantId,
      token: target.token,
      headers: { destination: `/v1/fs${destination}` },
    });
    assertExpectedStatus(response, [200, 201, 204], `mv ${source}`);
    if (this.json) {
      this.output().write(`${JSON.stringify({ source, destination, status: response.status }, null, 2)}\n`);
      return;
    }
    this.output().write(`${green('moved')} ${source} -> ${destination}\n`);
  }
}

export class DbCopyCommand extends DbBaseCommand {
  static paths = [['db', 'cp']];
  static usage = Command.Usage({ description: 'Copy a file in BeginningDB' });
  sourcePath = Option.String({ required: true });
  destinationPath = Option.String({ required: true });

  protected async run(): Promise<void> {
    const target = await this.target({ tenantRequired: true });
    const source = this.resolvedPath(target, this.sourcePath);
    const destination = this.resolvedPath(target, this.destinationPath);
    const response = await beginningDbRequest({
      baseUrl: target.baseUrl,
      method: 'COPY',
      path: `/v1/fs${source}`,
      tenantId: target.tenantId,
      token: target.token,
      headers: { destination: `/v1/fs${destination}` },
    });
    assertExpectedStatus(response, [200, 201, 204], `cp ${source}`);
    if (this.json) {
      this.output().write(`${JSON.stringify({ source, destination, status: response.status }, null, 2)}\n`);
      return;
    }
    this.output().write(`${green('copied')} ${source} -> ${destination}\n`);
  }
}

export class DbPlaceCommand extends DbBaseCommand {
  static paths = [['db', 'place']];
  static usage = Command.Usage({ description: 'Add another placement for an existing file' });
  sourcePath = Option.String({ required: true });
  destinationPath = Option.String({ required: true });

  protected async run(): Promise<void> {
    const target = await this.target({ tenantRequired: true });
    const source = this.resolvedPath(target, this.sourcePath);
    const destination = this.resolvedPath(target, this.destinationPath);
    const url = new URL(`/v1/fs${source}`, target.baseUrl);
    url.searchParams.set('action', 'place');
    url.searchParams.set('destination', destination);
    const response = await beginningDbRequest({
      baseUrl: target.baseUrl,
      method: 'POST',
      path: `${url.pathname}${url.search}`,
      tenantId: target.tenantId,
      token: target.token,
    });
    assertExpectedStatus(response, [200, 201, 204], `place ${source}`);
    if (this.json) {
      this.output().write(`${JSON.stringify({ source, destination, status: response.status }, null, 2)}\n`);
      return;
    }
    this.output().write(`${green('placed')} ${source} -> ${destination}\n`);
  }
}

export class DbUnplaceCommand extends DbBaseCommand {
  static paths = [['db', 'unplace']];
  static usage = Command.Usage({ description: 'Remove a single placement without deleting remaining placements' });
  targetPath = Option.String({ required: true });

  protected async run(): Promise<void> {
    const target = await this.target({ tenantRequired: true });
    const path = this.resolvedPath(target, this.targetPath);
    const response = await beginningDbRequest({
      baseUrl: target.baseUrl,
      method: 'DELETE',
      path: `/v1/fs${path}?action=unplace`,
      tenantId: target.tenantId,
      token: target.token,
    });
    assertExpectedStatus(response, [200, 204], `unplace ${path}`);
    if (this.json) {
      this.output().write(`${JSON.stringify({ path, status: response.status }, null, 2)}\n`);
      return;
    }
    this.output().write(`${green('unplaced')} ${path}\n`);
  }
}

export class DbPlacementsCommand extends DbBaseCommand {
  static paths = [['db', 'placements']];
  static usage = Command.Usage({ description: 'List placements for a file path' });
  targetPath = Option.String({ required: true });

  protected async run(): Promise<void> {
    const target = await this.target({ tenantRequired: true });
    const path = this.resolvedPath(target, this.targetPath);
    const stat = await beginningDbJsonRequest<Record<string, unknown>>({
      baseUrl: target.baseUrl,
      method: 'GET',
      path: `/v1/stat${path}`,
      tenantId: target.tenantId,
      token: target.token,
    });
    assertOk(stat, `stat ${path}`);
    const inodeId = Number(stat.json?.['inode_id']);
    if (!Number.isInteger(inodeId) || inodeId <= 0) {
      throw new BgngError(`BeginningDB stat did not return a valid inode id for ${path}`);
    }
    const response = await beginningDbJsonRequest<Record<string, unknown>>({
      baseUrl: target.baseUrl,
      method: 'GET',
      path: `/v1/files/${inodeId}/placements`,
      tenantId: target.tenantId,
      token: target.token,
    });
    assertOk(response, `placements ${path}`);
    const body = response.json ?? {};
    if (this.json) {
      this.output().write(`${JSON.stringify(body, null, 2)}\n`);
      return;
    }
    const paths = Array.isArray(body['paths']) ? (body['paths'] as unknown[]) : [];
    this.output().write(`${cyan(String(inodeId))} ${path}\n`);
    for (const placement of paths) {
      this.output().write(`- ${String(placement)}\n`);
    }
  }
}

function assertOk(
  response: { ok: boolean; status: number; text: string },
  operation: string
): void {
  if (!response.ok) {
    throw new BgngError(`BeginningDB ${operation} failed (${response.status}): ${response.text || 'unknown error'}`);
  }
}

function assertExpectedStatus(
  response: { status: number; text: string },
  statuses: number[],
  operation: string
): void {
  if (!statuses.includes(response.status)) {
    throw new BgngError(`BeginningDB ${operation} failed (${response.status}): ${response.text || 'unknown error'}`);
  }
}

function parseInteger(value: string, flag: string): number {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new BgngError(`Invalid integer for ${flag}: ${value}`);
  }
  return parsed;
}

async function readFromStdin(): Promise<string | undefined> {
  if (process.stdin.isTTY) {
    return undefined;
  }
  const chunks: string[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
  }
  const value = chunks.join('');
  return value.length > 0 ? value : undefined;
}
