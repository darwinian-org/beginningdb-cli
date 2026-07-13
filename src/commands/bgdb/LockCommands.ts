import { Command, Option } from 'clipanion';
import { beginningDbJsonRequest } from '../../services/beginningdb/client.js';
import { BgngError } from '../../types.js';
import { BgdbBaseCommand, parseNonNegativeInteger } from './BaseCommand.js';

type JsonObject = Record<string, unknown>;

export class BgdbLockGroupCommand extends Command {
  static paths = [['lock']];
  static usage = Command.Usage({ description: 'Acquire and inspect BeginningDB file locks' });

  async execute(): Promise<number> {
    this.context.stdout.write('Acquire and inspect BeginningDB file locks. Run `bgdb lock --help` for commands.\n');
    return 0;
  }
}

abstract class BgdbLockJsonCommand extends BgdbBaseCommand {
  protected async postLock(path: string, body: JsonObject): Promise<void> {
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
    this.writeResponse(response);
  }

  protected async getLock(path: string): Promise<void> {
    const target = await this.target();
    const response = await beginningDbJsonRequest<JsonObject>({
      baseUrl: target.baseUrl,
      path,
      tenantId: target.tenantId,
      token: target.token,
    });
    this.writeResponse(response);
  }

  private writeResponse(response: { ok: boolean; status: number; text: string; json?: JsonObject }): void {
    if (!response.ok) {
      throw new BgngError(`BeginningDB lock request failed (${response.status}): ${response.text || 'unknown error'}`);
    }
    const payload = response.json ?? (response.text ? { text: response.text } : { status: response.status });
    if (this.json) {
      this.writeJson(payload);
      return;
    }
    this.context.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
  }
}

export class BgdbLockAcquireCommand extends BgdbLockJsonCommand {
  static paths = [['lock', 'acquire']];
  static usage = Command.Usage({ description: 'Acquire a BeginningDB file lock' });

  resource = Option.String({ required: true });
  session = Option.String('--session', { required: true, description: 'Client session id' });
  ttlMs = Option.String('--ttl-ms', { required: true, description: 'Lock TTL in milliseconds' });

  protected async run(): Promise<void> {
    await this.postLock('/v1/locks/acquire', {
      resource: this.resource,
      session_id: this.session,
      ttl_ms: parseNonNegativeInteger(this.ttlMs, '--ttl-ms'),
    });
  }
}

export class BgdbLockStatusCommand extends BgdbLockJsonCommand {
  static paths = [['lock', 'status']];
  static usage = Command.Usage({ description: 'Inspect a BeginningDB file lock' });

  resource = Option.String({ required: true });

  protected async run(): Promise<void> {
    const url = new URL('/v1/locks/status', 'http://placeholder');
    url.searchParams.set('resource', this.resource);
    await this.getLock(`${url.pathname}${url.search}`);
  }
}

export class BgdbLockRenewCommand extends BgdbLockJsonCommand {
  static paths = [['lock', 'renew']];
  static usage = Command.Usage({ description: 'Renew a BeginningDB file lock' });

  resource = Option.String({ required: true });
  session = Option.String('--session', { required: true, description: 'Client session id' });
  fencingToken = Option.String('--fencing-token', { required: true, description: 'Current fencing token' });
  ttlMs = Option.String('--ttl-ms', { required: true, description: 'Lock TTL in milliseconds' });

  protected async run(): Promise<void> {
    await this.postLock('/v1/locks/renew', {
      resource: this.resource,
      session_id: this.session,
      fencing_token: parseNonNegativeInteger(this.fencingToken, '--fencing-token'),
      ttl_ms: parseNonNegativeInteger(this.ttlMs, '--ttl-ms'),
    });
  }
}

export class BgdbLockReleaseCommand extends BgdbLockJsonCommand {
  static paths = [['lock', 'release']];
  static usage = Command.Usage({ description: 'Release a BeginningDB file lock' });

  resource = Option.String({ required: true });
  session = Option.String('--session', { required: true, description: 'Client session id' });
  fencingToken = Option.String('--fencing-token', { required: true, description: 'Current fencing token' });
  yes = Option.Boolean('--yes', false, { description: 'Confirm lock release' });

  protected async run(): Promise<void> {
    if (!this.yes) {
      throw new BgngError('Refusing to release lock without --yes.');
    }
    await this.postLock('/v1/locks/release', {
      resource: this.resource,
      session_id: this.session,
      fencing_token: parseNonNegativeInteger(this.fencingToken, '--fencing-token'),
    });
  }
}
