import { Command } from 'clipanion';
import { beginningDbRequest } from '../../services/beginningdb/client.js';
import { BgngError } from '../../types.js';
import { BgdbBaseCommand } from './BaseCommand.js';

export class BgdbHealthCommand extends BgdbBaseCommand {
  static paths = [['health']];
  static usage = Command.Usage({ description: 'Check BeginningDB health' });

  protected async run(): Promise<void> {
    const target = await this.target();
    const response = await beginningDbRequest({ baseUrl: target.baseUrl, path: '/healthz' });
    if (this.json) {
      this.writeJson({ ok: response.ok, status: response.status, baseUrl: target.baseUrl, body: parseMaybeJson(response.text) });
      return;
    }
    if (!response.ok) {
      throw new BgngError(`BeginningDB health probe failed (${response.status}): ${response.text || 'unknown error'}`);
    }
    this.context.stdout.write(`ok ${target.baseUrl}\n`);
  }
}

export class BgdbReadyCommand extends BgdbBaseCommand {
  static paths = [['ready']];
  static usage = Command.Usage({ description: 'Check BeginningDB readiness' });

  protected async run(): Promise<void> {
    const target = await this.target();
    const response = await beginningDbRequest({ baseUrl: target.baseUrl, path: '/readyz' });
    if (this.json) {
      this.writeJson({ ok: response.ok, status: response.status, baseUrl: target.baseUrl, body: parseMaybeJson(response.text) });
      return;
    }
    if (!response.ok) {
      throw new BgngError(`BeginningDB readiness probe failed (${response.status}): ${response.text || 'unknown error'}`);
    }
    this.context.stdout.write(`ready ${target.baseUrl}\n`);
  }
}

export class BgdbDoctorCommand extends BgdbBaseCommand {
  static paths = [['doctor']];
  static usage = Command.Usage({ description: 'Diagnose bgdb target connectivity' });

  protected async run(): Promise<void> {
    const target = await this.target();
    const health = await beginningDbRequest({ baseUrl: target.baseUrl, path: '/healthz' });
    const ready = await beginningDbRequest({ baseUrl: target.baseUrl, path: '/readyz' });
    const payload = {
      target: {
        source: target.source,
        name: target.name,
        baseUrl: target.baseUrl,
        tenantId: target.tenantId,
        pathPrefix: target.pathPrefix,
        token: target.token ? 'set' : 'none',
      },
      checks: [
        { name: 'health', ok: health.ok, status: health.status },
        { name: 'ready', ok: ready.ok, status: ready.status },
      ],
    };
    if (this.json) {
      this.writeJson(payload);
      return;
    }
    this.context.stdout.write(`health=${health.status} ready=${ready.status} ${target.baseUrl}\n`);
  }
}

export class BgdbMetricsCommand extends BgdbBaseCommand {
  static paths = [['metrics']];
  static usage = Command.Usage({ description: 'Read BeginningDB Prometheus metrics' });

  protected async run(): Promise<void> {
    const target = await this.target();
    const response = await beginningDbRequest({ baseUrl: target.baseUrl, path: '/metrics' });
    if (!response.ok) {
      throw new BgngError(`BeginningDB metrics failed (${response.status}): ${response.text || 'unknown error'}`);
    }
    this.context.stdout.write(response.text.endsWith('\n') ? response.text : `${response.text}\n`);
  }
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
