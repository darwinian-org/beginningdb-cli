import { Command, Option } from 'clipanion';
import { BgngError, ConfigError } from '../types.js';
import { readConfig } from '../services/config.js';
import { green } from '../utils/formatting.js';

type CommandOutput = NodeJS.WritableStream;

interface S3AdapterTarget {
  adapterUrl: string;
  adminToken: string;
}

interface AdminRequestOptions {
  method: string;
  path: string;
  body?: unknown;
}

abstract class S3BaseCommand extends Command {
  json = Option.Boolean('--json', false, {
    description: 'Output as JSON when supported',
  });

  adapterUrl = Option.String('--adapter-url', {
    description: 'S3 adapter admin base URL',
  });

  adminToken = Option.String('--admin-token', {
    description: 'S3 adapter admin bearer token',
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

  protected output(): CommandOutput {
    return this.context.stdout as unknown as CommandOutput;
  }

  protected target(): S3AdapterTarget {
    const config = readConfigIfPresent();
    const adapterUrl =
      this.adapterUrl ??
      process.env['BGDB_S3_ADAPTER_URL'] ??
      config?.s3Adapter?.adapterUrl;
    const adminToken =
      this.adminToken ??
      process.env['BGDB_S3_ADAPTER_ADMIN_TOKEN'] ??
      config?.s3Adapter?.adminToken;

    if (!adapterUrl || !adapterUrl.trim()) {
      throw new ConfigError('No S3 adapter URL found. Set BGDB_S3_ADAPTER_URL or pass --adapter-url.');
    }
    if (!adminToken || !adminToken.trim()) {
      throw new ConfigError('No S3 adapter admin token found. Set BGDB_S3_ADAPTER_ADMIN_TOKEN or pass --admin-token.');
    }

    return {
      adapterUrl: adapterUrl.trim(),
      adminToken: adminToken.trim(),
    };
  }

  protected async adminJson<T>(options: AdminRequestOptions): Promise<T> {
    const target = this.target();
    const url = new URL(options.path, ensureTrailingSlash(target.adapterUrl));
    const response = await fetch(url, {
      method: options.method,
      headers: {
        authorization: `Bearer ${target.adminToken}`,
        ...(options.body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    const text = await response.text();
    if (!response.ok) {
      throw new BgngError(`S3 adapter admin request failed (${response.status}): ${text || response.statusText}`);
    }
    if (!text.trim()) {
      return undefined as T;
    }
    return JSON.parse(text) as T;
  }
}

export class S3KeysCreateCommand extends S3BaseCommand {
  static paths = [['s3', 'keys', 'create']];
  static usage = Command.Usage({ description: 'Create an S3 adapter access key' });

  label = Option.String('--label', { required: true });
  bgdbBearer = Option.String('--bgdb-bearer', { required: true });
  bucketConstraint = Option.String('--bucket-constraint');
  ttlDays = Option.String('--ttl-days');

  protected async run(): Promise<void> {
    const expiresAt = this.ttlDays
      ? Date.now() + parsePositiveInteger(this.ttlDays, '--ttl-days') * 86_400_000
      : undefined;
    const response = await this.adminJson<Record<string, unknown>>({
      method: 'POST',
      path: '/admin/s3-keys',
      body: {
        label: this.label,
        bgdb_bearer: this.bgdbBearer,
        bucket_constraint: this.bucketConstraint,
        expires_at: expiresAt,
      },
    });
    if (this.json) {
      this.output().write(`${JSON.stringify(response, null, 2)}\n`);
      return;
    }
    this.output().write(`access_key_id:     ${response['access_key_id']}\n`);
    this.output().write(`secret_access_key: ${response['secret_access_key']}\n`);
    this.output().write(`label:             ${response['label']}\n`);
    if (response['bucket_constraint']) {
      this.output().write(`bucket_constraint: ${response['bucket_constraint']}\n`);
    }
  }
}

export class S3KeysListCommand extends S3BaseCommand {
  static paths = [['s3', 'keys', 'list']];
  static usage = Command.Usage({ description: 'List S3 adapter access keys' });

  protected async run(): Promise<void> {
    const response = await this.adminJson<Array<Record<string, unknown>>>({
      method: 'GET',
      path: '/admin/s3-keys',
    });
    if (this.json) {
      this.output().write(`${JSON.stringify(response, null, 2)}\n`);
      return;
    }
    for (const key of response) {
      this.output().write(
        `${key['access_key_id']} ${key['label']} bucket=${key['bucket_constraint'] ?? '*'} last_used=${key['last_used_at'] ?? 'never'} revoked=${key['revoked_at'] ?? '-'}\n`
      );
    }
  }
}

export class S3KeysRevokeCommand extends S3BaseCommand {
  static paths = [['s3', 'keys', 'revoke']];
  static usage = Command.Usage({ description: 'Revoke an S3 adapter access key' });

  accessKeyId = Option.String({ required: true });

  protected async run(): Promise<void> {
    await this.adminJson<void>({
      method: 'DELETE',
      path: `/admin/s3-keys/${encodeURIComponent(this.accessKeyId)}`,
    });
    if (this.json) {
      this.output().write(`${JSON.stringify({ accessKeyId: this.accessKeyId, revoked: true }, null, 2)}\n`);
      return;
    }
    this.output().write(`${green('revoked')} ${this.accessKeyId}\n`);
  }
}

export class S3KeysRotateCommand extends S3BaseCommand {
  static paths = [['s3', 'keys', 'rotate']];
  static usage = Command.Usage({ description: 'Rotate an S3 adapter access key secret' });

  accessKeyId = Option.String({ required: true });
  bgdbBearer = Option.String('--bgdb-bearer');

  protected async run(): Promise<void> {
    const response = await this.adminJson<Record<string, unknown>>({
      method: 'POST',
      path: `/admin/s3-keys/${encodeURIComponent(this.accessKeyId)}/rotate`,
      body: {
        bgdb_bearer: this.bgdbBearer,
      },
    });
    if (this.json) {
      this.output().write(`${JSON.stringify(response, null, 2)}\n`);
      return;
    }
    this.output().write(`access_key_id:     ${response['access_key_id']}\n`);
    this.output().write(`secret_access_key: ${response['secret_access_key']}\n`);
  }
}

export class S3SessionsListCommand extends S3BaseCommand {
  static paths = [['s3', 'sessions', 'list']];
  static usage = Command.Usage({ description: 'List active S3 multipart sessions' });

  protected async run(): Promise<void> {
    const response = await this.adminJson<Array<Record<string, unknown>>>({
      method: 'GET',
      path: '/admin/multipart-sessions',
    });
    if (this.json) {
      this.output().write(`${JSON.stringify(response, null, 2)}\n`);
      return;
    }
    for (const session of response) {
      this.output().write(
        `${session['upload_id']} ${session['bucket']}/${session['object_key']} state=${session['state']} parts=${Array.isArray(session['parts']) ? session['parts'].length : 0}\n`
      );
    }
  }
}

export class S3SessionsAbortCommand extends S3BaseCommand {
  static paths = [['s3', 'sessions', 'abort']];
  static usage = Command.Usage({ description: 'Abort an active S3 multipart session' });

  uploadId = Option.String({ required: true });

  protected async run(): Promise<void> {
    await this.adminJson<void>({
      method: 'DELETE',
      path: `/admin/multipart-sessions/${encodeURIComponent(this.uploadId)}`,
    });
    if (this.json) {
      this.output().write(`${JSON.stringify({ uploadId: this.uploadId, aborted: true }, null, 2)}\n`);
      return;
    }
    this.output().write(`${green('aborted')} ${this.uploadId}\n`);
  }
}

function readConfigIfPresent() {
  try {
    return readConfig();
  } catch (error) {
    if (error instanceof ConfigError) {
      return undefined;
    }
    throw error;
  }
}

function ensureTrailingSlash(value: string): string {
  return value.endsWith('/') ? value : `${value}/`;
}

function parsePositiveInteger(value: string, flag: string): number {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new BgngError(`Invalid integer for ${flag}: ${value}`);
  }
  return parsed;
}
