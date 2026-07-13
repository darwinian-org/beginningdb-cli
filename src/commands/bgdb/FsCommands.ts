import { Command, Option } from 'clipanion';
import { beginningDbJsonRequest, beginningDbRequest } from '../../services/beginningdb/client.js';
import { resolveBgdbPath, resolveBgdbSearchPrefix } from '../../services/bgdb/path.js';
import { requireBgdbTenantId } from '../../services/bgdb/target-resolver.js';
import { BgngError } from '../../types.js';
import { BgdbBaseCommand, parseNonNegativeInteger } from './BaseCommand.js';

abstract class BgdbFsBaseCommand extends BgdbBaseCommand {
  protected resolvePath(path: string, prefix: string): string {
    return resolveBgdbPath(prefix, path, { rawPaths: this.rawPaths });
  }
}

export class BgdbFsGroupCommand extends Command {
  static paths = [['fs']];
  static usage = Command.Usage({ description: 'Read and write BeginningDB files' });

  async execute(): Promise<number> {
    this.context.stdout.write('Read and write BeginningDB files. Run `bgdb fs --help` for commands.\n');
    return 0;
  }
}

export class BgdbFsStatCommand extends BgdbFsBaseCommand {
  static paths = [['fs', 'stat']];
  static usage = Command.Usage({ description: 'Fetch path metadata' });
  targetPath = Option.String({ required: true });

  protected async run(): Promise<void> {
    const target = await this.target();
    requireBgdbTenantId(target);
    const path = this.resolvePath(this.targetPath, target.pathPrefix);
    const response = await beginningDbJsonRequest<Record<string, unknown>>({
      baseUrl: target.baseUrl,
      path: `/v1/stat${path}`,
      tenantId: target.tenantId,
      token: target.token,
    });
    assertOk(response, `stat ${path}`);
    if (this.json) {
      this.writeJson(response.json ?? {});
      return;
    }
    const body = response.json ?? {};
    this.context.stdout.write(`${body['kind'] ?? 'unknown'} ${body['path'] ?? path}\n`);
  }
}

export class BgdbFsHeadCommand extends BgdbFsBaseCommand {
  static paths = [['fs', 'head']];
  static usage = Command.Usage({ description: 'Fetch file headers' });
  targetPath = Option.String({ required: true });

  protected async run(): Promise<void> {
    const target = await this.target();
    requireBgdbTenantId(target);
    const path = this.resolvePath(this.targetPath, target.pathPrefix);
    const response = await beginningDbRequest({
      baseUrl: target.baseUrl,
      method: 'HEAD',
      path: `/v1/fs${path}`,
      tenantId: target.tenantId,
      token: target.token,
    });
    assertOk(response, `head ${path}`);
    const headers = Object.fromEntries(response.headers.entries());
    if (this.json) {
      this.writeJson({ path, status: response.status, headers });
      return;
    }
    for (const [key, value] of Object.entries(headers)) {
      this.context.stdout.write(`${key}: ${value}\n`);
    }
  }
}

export class BgdbFsCatCommand extends BgdbFsBaseCommand {
  static paths = [['fs', 'cat']];
  static usage = Command.Usage({ description: 'Read a file' });
  targetPath = Option.String({ required: true });
  range = Option.String('--range', { description: 'HTTP byte range, for example 0-99' });

  protected async run(): Promise<void> {
    const target = await this.target();
    requireBgdbTenantId(target);
    const path = this.resolvePath(this.targetPath, target.pathPrefix);
    const headers = this.range ? { range: `bytes=${this.range}` } : undefined;
    const response = await beginningDbRequest({
      baseUrl: target.baseUrl,
      method: 'GET',
      path: `/v1/fs${path}`,
      tenantId: target.tenantId,
      token: target.token,
      headers,
    });
    assertOk(response, `cat ${path}`);
    this.context.stdout.write(response.text.endsWith('\n') ? response.text : `${response.text}\n`);
  }
}

export class BgdbFsPutCommand extends BgdbFsBaseCommand {
  static paths = [['fs', 'put']];
  static usage = Command.Usage({ description: 'Write a file' });
  targetPath = Option.String({ required: true });
  body = Option.String('--body', { description: 'Inline text body' });
  ifMatch = Option.String('--if-match', { description: 'If-Match precondition' });
  ifNoneMatch = Option.String('--if-none-match', { description: 'If-None-Match precondition' });

  protected async run(): Promise<void> {
    const target = await this.target();
    requireBgdbTenantId(target);
    const path = this.resolvePath(this.targetPath, target.pathPrefix);
    const body = this.body ?? (await readFromStdin());
    if (typeof body !== 'string') {
      throw new BgngError('Missing request body: provide --body or pipe content on stdin.');
    }
    const headers: Record<string, string> = {};
    if (this.ifMatch) {
      headers['if-match'] = this.ifMatch;
    }
    if (this.ifNoneMatch) {
      headers['if-none-match'] = this.ifNoneMatch;
    }
    const response = await beginningDbRequest({
      baseUrl: target.baseUrl,
      method: 'PUT',
      path: `/v1/fs${path}`,
      tenantId: target.tenantId,
      token: target.token,
      headers,
      body,
    });
    assertExpectedStatus(response, [200, 201, 204], `put ${path}`);
    if (this.json) {
      this.writeJson({ path, status: response.status });
      return;
    }
    this.context.stdout.write(`wrote ${path}\n`);
  }
}

export class BgdbFsMkdirCommand extends BgdbFsBaseCommand {
  static paths = [['fs', 'mkdir']];
  static usage = Command.Usage({ description: 'Create a directory' });
  targetPath = Option.String({ required: true });

  protected async run(): Promise<void> {
    const target = await this.target();
    requireBgdbTenantId(target);
    const path = this.resolvePath(this.targetPath, target.pathPrefix);
    const response = await beginningDbRequest({
      baseUrl: target.baseUrl,
      method: 'MKCOL',
      path: `/v1/fs${path}`,
      tenantId: target.tenantId,
      token: target.token,
    });
    assertExpectedStatus(response, [201, 409], `mkdir ${path}`);
    if (this.json) {
      this.writeJson({ path, status: response.status });
      return;
    }
    this.context.stdout.write(`directory ${path}\n`);
  }
}

export class BgdbFsRmCommand extends BgdbFsBaseCommand {
  static paths = [['fs', 'rm']];
  static usage = Command.Usage({ description: 'Delete a path' });
  targetPath = Option.String({ required: true });
  yes = Option.Boolean('--yes', false, { description: 'Confirm deletion' });
  everywhere = Option.Boolean('--everywhere', false, { description: 'Delete every placement' });

  protected async run(): Promise<void> {
    if (!this.yes) {
      throw new BgngError('Refusing to delete without --yes.');
    }
    const target = await this.target();
    requireBgdbTenantId(target);
    const path = this.resolvePath(this.targetPath, target.pathPrefix);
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
      this.writeJson({ path, status: response.status });
      return;
    }
    this.context.stdout.write(`deleted ${path}\n`);
  }
}

export class BgdbFsMoveCommand extends BgdbFsBaseCommand {
  static paths = [['fs', 'mv']];
  static usage = Command.Usage({ description: 'Move a path' });
  sourcePath = Option.String({ required: true });
  destinationPath = Option.String({ required: true });
  yes = Option.Boolean('--yes', false, { description: 'Confirm move' });

  protected async run(): Promise<void> {
    const target = await this.target();
    requireBgdbTenantId(target);
    const source = this.resolvePath(this.sourcePath, target.pathPrefix);
    const destination = this.resolvePath(this.destinationPath, target.pathPrefix);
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
      this.writeJson({ source, destination, status: response.status });
      return;
    }
    this.context.stdout.write(`moved ${source} -> ${destination}\n`);
  }
}

export class BgdbFsListCommand extends BgdbFsBaseCommand {
  static paths = [['fs', 'list']];
  static usage = Command.Usage({ description: 'List a path prefix' });
  targetPath = Option.String({ required: false });

  protected async run(): Promise<void> {
    const target = await this.target();
    requireBgdbTenantId(target);
    const path = this.resolvePath(this.targetPath ?? '/', target.pathPrefix);
    const response = await beginningDbJsonRequest<Record<string, unknown>>({
      baseUrl: target.baseUrl,
      path: `/v1/list${path === '/' ? '' : path}`,
      tenantId: target.tenantId,
      token: target.token,
    });
    assertOk(response, `list ${path}`);
    if (this.json) {
      this.writeJson(response.json ?? {});
      return;
    }
    this.context.stdout.write(`${JSON.stringify(response.json ?? {})}\n`);
  }
}

export class BgdbFsPlaceCommand extends BgdbFsBaseCommand {
  static paths = [['fs', 'place']];
  static usage = Command.Usage({ description: 'Add a placement for an existing file' });
  sourcePath = Option.String({ required: true });
  destinationPath = Option.String({ required: true });

  protected async run(): Promise<void> {
    const target = await this.target();
    requireBgdbTenantId(target);
    const source = this.resolvePath(this.sourcePath, target.pathPrefix);
    const destination = this.resolvePath(this.destinationPath, target.pathPrefix);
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
      this.writeJson({ source, destination, status: response.status });
      return;
    }
    this.context.stdout.write(`placed ${source} -> ${destination}\n`);
  }
}

export class BgdbFsUnplaceCommand extends BgdbFsBaseCommand {
  static paths = [['fs', 'unplace']];
  static usage = Command.Usage({ description: 'Remove one placement' });
  targetPath = Option.String({ required: true });
  yes = Option.Boolean('--yes', false, { description: 'Confirm unplace' });

  protected async run(): Promise<void> {
    if (!this.yes) {
      throw new BgngError('Refusing to unplace without --yes.');
    }
    const target = await this.target();
    requireBgdbTenantId(target);
    const path = this.resolvePath(this.targetPath, target.pathPrefix);
    const response = await beginningDbRequest({
      baseUrl: target.baseUrl,
      method: 'DELETE',
      path: `/v1/fs${path}?action=unplace`,
      tenantId: target.tenantId,
      token: target.token,
    });
    assertExpectedStatus(response, [200, 204], `unplace ${path}`);
    if (this.json) {
      this.writeJson({ path, status: response.status });
      return;
    }
    this.context.stdout.write(`unplaced ${path}\n`);
  }
}

export class BgdbFsPlacementsCommand extends BgdbFsBaseCommand {
  static paths = [['fs', 'placements']];
  static usage = Command.Usage({ description: 'List placements for a file path' });
  targetPath = Option.String({ required: true });

  protected async run(): Promise<void> {
    const target = await this.target();
    requireBgdbTenantId(target);
    const path = this.resolvePath(this.targetPath, target.pathPrefix);
    const stat = await beginningDbJsonRequest<Record<string, unknown>>({
      baseUrl: target.baseUrl,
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
      path: `/v1/files/${inodeId}/placements`,
      tenantId: target.tenantId,
      token: target.token,
    });
    assertOk(response, `placements ${path}`);
    if (this.json) {
      this.writeJson(response.json ?? {});
      return;
    }
    this.context.stdout.write(`${JSON.stringify(response.json ?? {})}\n`);
  }
}

export class BgdbSearchCommand extends BgdbBaseCommand {
  static paths = [['search']];
  static usage = Command.Usage({ description: 'Search BeginningDB paths' });
  query = Option.String({ required: true });
  mode = Option.String('--mode', 'keyword');
  limit = Option.String('--limit', '10');
  offset = Option.String('--offset', '0');
  resultShape = Option.String('--result-shape', 'paths');
  includeSnippets = Option.Boolean('--include-snippets', false);

  protected async run(): Promise<void> {
    const target = await this.target();
    requireBgdbTenantId(target);
    if (!['keyword', 'vector', 'hybrid'].includes(this.mode)) {
      throw new BgngError(`Unsupported search mode: ${this.mode}`);
    }
    if (!['paths', 'files'].includes(this.resultShape)) {
      throw new BgngError(`Unsupported search result shape: ${this.resultShape}`);
    }
    const url = new URL('/v1/search', target.baseUrl);
    url.searchParams.set('q', this.query);
    url.searchParams.set('mode', this.mode);
    url.searchParams.set('limit', String(parseNonNegativeInteger(this.limit, '--limit')));
    url.searchParams.set('offset', String(parseNonNegativeInteger(this.offset, '--offset')));
    url.searchParams.set('result_shape', this.resultShape);
    if (this.includeSnippets) {
      url.searchParams.set('include_snippets', 'true');
    }
    const prefix = resolveBgdbSearchPrefix(target.pathPrefix, undefined, { rawPaths: this.rawPaths });
    if (prefix) {
      url.searchParams.set('path_prefix', prefix);
    }
    const response = await beginningDbJsonRequest<Record<string, unknown>>({
      baseUrl: target.baseUrl,
      path: `${url.pathname}${url.search}`,
      tenantId: target.tenantId,
      token: target.token,
    });
    assertOk(response, `search ${this.query}`);
    if (this.json) {
      this.writeJson(response.json ?? {});
      return;
    }
    this.context.stdout.write(`${JSON.stringify(response.json ?? {})}\n`);
  }
}

export class BgdbChangesCommand extends BgdbBaseCommand {
  static paths = [['changes']];
  static usage = Command.Usage({ description: 'Poll BeginningDB changes' });
  cursor = Option.String('--cursor', '0');

  protected async run(): Promise<void> {
    const target = await this.target();
    requireBgdbTenantId(target);
    const url = new URL('/v1/changes', target.baseUrl);
    url.searchParams.set('cursor', String(parseNonNegativeInteger(this.cursor, '--cursor')));
    const prefix = resolveBgdbSearchPrefix(target.pathPrefix, undefined, { rawPaths: this.rawPaths });
    if (prefix) {
      url.searchParams.set('path_prefix', prefix);
    }
    const response = await beginningDbJsonRequest<Record<string, unknown>>({
      baseUrl: target.baseUrl,
      path: `${url.pathname}${url.search}`,
      tenantId: target.tenantId,
      token: target.token,
    });
    assertOk(response, `changes`);
    if (this.json) {
      this.writeJson(response.json ?? {});
      return;
    }
    this.context.stdout.write(`${JSON.stringify(response.json ?? {})}\n`);
  }
}

function assertOk(response: { ok: boolean; status: number; text: string }, operation: string): void {
  if (!response.ok) {
    throw new BgngError(`BeginningDB ${operation} failed (${response.status}): ${response.text || 'unknown error'}`);
  }
}

function assertExpectedStatus(response: { status: number; text: string }, statuses: number[], operation: string): void {
  if (!statuses.includes(response.status)) {
    throw new BgngError(`BeginningDB ${operation} failed (${response.status}): ${response.text || 'unknown error'}`);
  }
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
