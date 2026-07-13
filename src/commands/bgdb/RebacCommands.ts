import { Command, Option } from 'clipanion';
import { beginningDbJsonRequest } from '../../services/beginningdb/client.js';
import { BgngError } from '../../types.js';
import { BgdbBaseCommand } from './BaseCommand.js';

type JsonObject = Record<string, unknown>;

const SUBJECT_PREFIXES = new Set(['identity', 'user', 'service', 'automation', 'anonymous']);
const RESOURCE_PREFIXES = new Set(['path', 'file', 'folder', 'library', 'org', 'organization', 'link']);
const PERMISSIONS = new Set(['view', 'edit', 'share', 'admin']);

export class BgdbAuthzGroupCommand extends Command {
  static paths = [['authz']];
  static usage = Command.Usage({ description: 'Check and inspect product authorization' });

  async execute(): Promise<number> {
    this.context.stdout.write('Check and inspect product authorization. Run `bgdb authz --help` for commands.\n');
    return 0;
  }
}

export class BgdbIdentityGroupCommand extends Command {
  static paths = [['identity']];
  static usage = Command.Usage({ description: 'Manage BeginningDB identities' });

  async execute(): Promise<number> {
    this.context.stdout.write('Manage BeginningDB identities. Run `bgdb identity --help` for commands.\n');
    return 0;
  }
}

export class BgdbShareGroupCommand extends Command {
  static paths = [['share']];
  static usage = Command.Usage({ description: 'Grant and revoke product sharing' });

  async execute(): Promise<number> {
    this.context.stdout.write('Grant and revoke product sharing. Run `bgdb share --help` for commands.\n');
    return 0;
  }
}

export class BgdbLinkGroupCommand extends Command {
  static paths = [['link']];
  static usage = Command.Usage({ description: 'Manage share links' });

  async execute(): Promise<number> {
    this.context.stdout.write('Manage share links. Run `bgdb link --help` for commands.\n');
    return 0;
  }
}

abstract class RebacJsonCommand extends BgdbBaseCommand {
  protected async getJson(path: string): Promise<void> {
    const target = await this.target();
    const response = await beginningDbJsonRequest<JsonObject>({
      baseUrl: target.baseUrl,
      path,
      tenantId: target.tenantId,
      token: target.token,
    });
    this.writeResponse(response);
  }

  protected async postJson(path: string, body: JsonObject, statuses = [200, 201]): Promise<void> {
    const target = await this.target();
    const response = await beginningDbJsonRequest<JsonObject>({
      baseUrl: target.baseUrl,
      method: 'POST',
      path,
      tenantId: target.tenantId,
      token: target.token,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    this.writeResponse(response, statuses);
  }

  protected async deleteJson(path: string, body?: JsonObject, statuses = [200, 202, 204]): Promise<void> {
    const target = await this.target();
    const response = await beginningDbJsonRequest<JsonObject>({
      baseUrl: target.baseUrl,
      method: 'DELETE',
      path,
      tenantId: target.tenantId,
      token: target.token,
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    this.writeResponse(response, statuses);
  }

  private writeResponse(
    response: { ok: boolean; status: number; text: string; json?: JsonObject },
    statuses = [200]
  ): void {
    if (!response.ok && !statuses.includes(response.status)) {
      throw new BgngError(`BeginningDB ReBAC request failed (${response.status}): ${response.text || 'unknown error'}`);
    }
    const payload = response.json ?? (response.text ? { text: response.text } : { status: response.status });
    if (this.json) {
      this.writeJson(payload);
      return;
    }
    this.context.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
  }
}

export class BgdbAuthzCheckCommand extends RebacJsonCommand {
  static paths = [['authz', 'check']];
  static usage = Command.Usage({ description: 'Check whether a subject has a permission on a resource' });

  subject = Option.String({ required: true });
  permission = Option.String({ required: true });
  resource = Option.String({ required: true });

  protected async run(): Promise<void> {
    await this.postJson('/v1/authz/check', {
      subject: validateSubjectSelector(this.subject),
      permission: validatePermission(this.permission),
      resource: validateResourceSelector(this.resource),
    });
  }
}

export class BgdbAuthzCheckBatchCommand extends RebacJsonCommand {
  static paths = [['authz', 'check-batch']];
  static usage = Command.Usage({ description: 'Check multiple permissions for one subject' });

  subject = Option.String({ required: true });
  checks = Option.Array('--check', [], {
    description: 'Permission/resource pair in the form permission:resource-selector',
  });
  checksJson = Option.String('--checks-json', {
    description: 'JSON array of {permission, resource} checks',
  });

  protected async run(): Promise<void> {
    if (this.checks.length > 0 && this.checksJson) {
      throw new BgngError('Use either --check or --checks-json, not both.');
    }
    const checks = this.checksJson
      ? checksFromJson(this.checksJson)
      : this.checks.map(checkFromFlag);
    if (checks.length === 0) {
      throw new BgngError('Provide at least one --check or --checks-json entry.');
    }
    await this.postJson('/v1/authz/check-batch', {
      subject: validateSubjectSelector(this.subject),
      checks,
    });
  }
}

export class BgdbAuthzExplainCommand extends RebacJsonCommand {
  static paths = [['authz', 'explain']];
  static usage = Command.Usage({ description: 'Explain an authorization decision' });

  subject = Option.String({ required: true });
  permission = Option.String({ required: true });
  resource = Option.String({ required: true });

  protected async run(): Promise<void> {
    await this.postJson('/v1/authz/explain', {
      subject: validateSubjectSelector(this.subject),
      permission: validatePermission(this.permission),
      resource: validateResourceSelector(this.resource),
    });
  }
}

export class BgdbAuthzWhoCanCommand extends RebacJsonCommand {
  static paths = [['authz', 'who-can']];
  static usage = Command.Usage({ description: 'List subjects that can access a resource' });

  permission = Option.String({ required: true });
  resource = Option.String({ required: true });

  protected async run(): Promise<void> {
    const url = new URL('/v1/authz/who-can', 'http://placeholder');
    url.searchParams.set('permission', validatePermission(this.permission));
    url.searchParams.set('resource', validateResourceSelector(this.resource));
    await this.getJson(`${url.pathname}${url.search}`);
  }
}

export class BgdbAuthzListCommand extends RebacJsonCommand {
  static paths = [['authz', 'list']];
  static usage = Command.Usage({ description: 'List product authorization relationships' });

  resource = Option.String('--resource');
  subject = Option.String('--subject');

  protected async run(): Promise<void> {
    const url = new URL('/v1/authz/relationships', 'http://placeholder');
    if (this.resource) {
      url.searchParams.set('resource', validateResourceSelector(this.resource));
    }
    if (this.subject) {
      url.searchParams.set('subject', validateSubjectSelector(this.subject));
    }
    await this.getJson(`${url.pathname}${url.search}`);
  }
}

export class BgdbIdentityCreateCommand extends RebacJsonCommand {
  static paths = [['identity', 'create']];
  static usage = Command.Usage({ description: 'Create a BeginningDB identity' });

  identityType = Option.String({ required: true });
  identityId = Option.String({ required: true });

  protected async run(): Promise<void> {
    if (!['user', 'service', 'automation'].includes(this.identityType)) {
      throw new BgngError(`Unsupported identity type: ${this.identityType}`);
    }
    await this.postJson('/v1/identities', { type: this.identityType, id: this.identityId });
  }
}

export class BgdbIdentityListCommand extends RebacJsonCommand {
  static paths = [['identity', 'list']];
  static usage = Command.Usage({ description: 'List BeginningDB identities' });

  protected async run(): Promise<void> {
    await this.getJson('/v1/identities');
  }
}

export class BgdbIdentityShowCommand extends RebacJsonCommand {
  static paths = [['identity', 'show']];
  static usage = Command.Usage({ description: 'Show a BeginningDB identity' });

  selector = Option.String({ required: true });

  protected async run(): Promise<void> {
    await this.getJson(identityPath(validateSubjectSelector(this.selector)));
  }
}

export class BgdbIdentityGrantCommand extends RebacJsonCommand {
  static paths = [['identity', 'grant']];
  static usage = Command.Usage({ description: 'Grant an identity permission on a resource' });

  selector = Option.String({ required: true });
  permission = Option.String({ required: true });
  resource = Option.String({ required: true });

  protected async run(): Promise<void> {
    await this.postJson('/v1/authz/grants', {
      subject: validateSubjectSelector(this.selector),
      permission: validatePermission(this.permission),
      resource: validateResourceSelector(this.resource),
    });
  }
}

export class BgdbIdentityRevokeCommand extends RebacJsonCommand {
  static paths = [['identity', 'revoke']];
  static usage = Command.Usage({ description: 'Revoke an identity permission from a resource' });

  selector = Option.String({ required: true });
  permission = Option.String({ required: true });
  resource = Option.String({ required: true });
  yes = Option.Boolean('--yes', false, { description: 'Confirm revocation' });

  protected async run(): Promise<void> {
    if (!this.yes) {
      throw new BgngError('Refusing to revoke identity permission without --yes.');
    }
    await this.deleteJson('/v1/authz/grants', {
      subject: validateSubjectSelector(this.selector),
      permission: validatePermission(this.permission),
      resource: validateResourceSelector(this.resource),
    });
  }
}

export class BgdbIdentityLineageCommand extends RebacJsonCommand {
  static paths = [['identity', 'lineage']];
  static usage = Command.Usage({ description: 'Show identity authorization lineage' });

  selector = Option.String({ required: true });

  protected async run(): Promise<void> {
    await this.getJson(`${identityPath(validateSubjectSelector(this.selector))}/lineage`);
  }
}

export class BgdbShareGrantCommand extends RebacJsonCommand {
  static paths = [['share', 'grant']];
  static usage = Command.Usage({ description: 'Grant a subject access to a resource' });

  resource = Option.String({ required: true });
  to = Option.String('--to', { required: true });
  permission = Option.String('--permission', { required: true });

  protected async run(): Promise<void> {
    await this.postJson('/v1/shares', {
      resource: validateResourceSelector(this.resource),
      subject: validateSubjectSelector(this.to),
      permission: validatePermission(this.permission),
    });
  }
}

export class BgdbShareRevokeCommand extends RebacJsonCommand {
  static paths = [['share', 'revoke']];
  static usage = Command.Usage({ description: 'Revoke a subject share from a resource' });

  resource = Option.String({ required: true });
  from = Option.String('--from', { required: true });
  permission = Option.String('--permission', { required: true });
  yes = Option.Boolean('--yes', false, { description: 'Confirm revocation' });

  protected async run(): Promise<void> {
    if (!this.yes) {
      throw new BgngError('Refusing to revoke share without --yes.');
    }
    await this.deleteJson('/v1/shares', {
      resource: validateResourceSelector(this.resource),
      subject: validateSubjectSelector(this.from),
      permission: validatePermission(this.permission),
    });
  }
}

export class BgdbShareListCommand extends RebacJsonCommand {
  static paths = [['share', 'list']];
  static usage = Command.Usage({ description: 'List shares' });

  resource = Option.String('--resource');

  protected async run(): Promise<void> {
    const url = new URL('/v1/shares', 'http://placeholder');
    if (this.resource) {
      url.searchParams.set('resource', validateResourceSelector(this.resource));
    }
    await this.getJson(`${url.pathname}${url.search}`);
  }
}

export class BgdbLinkCreateCommand extends RebacJsonCommand {
  static paths = [['link', 'create']];
  static usage = Command.Usage({ description: 'Create a share link' });

  resource = Option.String({ required: true });
  permission = Option.String('--permission', { required: true });
  expiresAt = Option.String('--expires-at');

  protected async run(): Promise<void> {
    await this.postJson('/v1/links', {
      resource: validateResourceSelector(this.resource),
      permission: validatePermission(this.permission),
      expiresAt: this.expiresAt,
    });
  }
}

export class BgdbLinkInspectCommand extends RebacJsonCommand {
  static paths = [['link', 'inspect']];
  static usage = Command.Usage({ description: 'Inspect a share link' });

  linkId = Option.String({ required: true });

  protected async run(): Promise<void> {
    await this.getJson(`/v1/links/${encodeURIComponent(this.linkId)}`);
  }
}

export class BgdbLinkRevokeCommand extends RebacJsonCommand {
  static paths = [['link', 'revoke']];
  static usage = Command.Usage({ description: 'Revoke a share link' });

  linkId = Option.String({ required: true });
  yes = Option.Boolean('--yes', false, { description: 'Confirm revocation' });

  protected async run(): Promise<void> {
    if (!this.yes) {
      throw new BgngError('Refusing to revoke link without --yes.');
    }
    await this.deleteJson(`/v1/links/${encodeURIComponent(this.linkId)}`);
  }
}

export class BgdbLinkListCommand extends RebacJsonCommand {
  static paths = [['link', 'list']];
  static usage = Command.Usage({ description: 'List share links' });

  protected async run(): Promise<void> {
    await this.getJson('/v1/links');
  }
}

function validateSubjectSelector(value: string): string {
  return validateSelector(value, SUBJECT_PREFIXES, 'subject');
}

function validateResourceSelector(value: string): string {
  return validateSelector(value, RESOURCE_PREFIXES, 'resource');
}

function validateSelector(value: string, allowedPrefixes: Set<string>, label: string): string {
  const colon = value.indexOf(':');
  if (colon <= 0 || colon === value.length - 1) {
    throw new BgngError(`Invalid ${label} selector: ${value}`);
  }
  const prefix = value.slice(0, colon);
  if (!allowedPrefixes.has(prefix)) {
    throw new BgngError(`Unsupported ${label} selector prefix: ${prefix}`);
  }
  return value;
}

function validatePermission(value: string): string {
  if (!PERMISSIONS.has(value)) {
    throw new BgngError(`Unsupported permission: ${value}`);
  }
  return value;
}

function checkFromFlag(value: string): { permission: string; resource: string } {
  const separator = value.indexOf(':');
  if (separator <= 0 || separator === value.length - 1) {
    throw new BgngError(`Invalid check selector: ${value}`);
  }
  return {
    permission: validatePermission(value.slice(0, separator)),
    resource: validateResourceSelector(value.slice(separator + 1)),
  };
}

function checksFromJson(value: string): Array<{ permission: string; resource: string }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch (error) {
    throw new BgngError(`Invalid --checks-json: ${String(error)}`);
  }
  if (!Array.isArray(parsed)) {
    throw new BgngError('--checks-json must be an array.');
  }
  return parsed.map((item, index) => {
    const record = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    if (typeof record.permission !== 'string' || typeof record.resource !== 'string') {
      throw new BgngError(`Invalid check at index ${index}.`);
    }
    return {
      permission: validatePermission(record.permission),
      resource: validateResourceSelector(record.resource),
    };
  });
}

function identityPath(selector: string): string {
  const colon = selector.indexOf(':');
  const type = selector.slice(0, colon);
  const id = selector.slice(colon + 1);
  return `/v1/identities/${encodeURIComponent(type)}/${encodeURIComponent(id)}`;
}
