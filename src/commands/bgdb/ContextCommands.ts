import { Command } from 'clipanion';
import { BgdbBaseCommand } from './BaseCommand.js';

export class BgdbContextCommand extends BgdbBaseCommand {
  static paths = [['context']];
  static usage = Command.Usage({ description: 'Show resolved bgdb context' });

  protected async run(): Promise<void> {
    const target = await this.target();
    const payload = {
      source: target.source,
      target: target.name,
      baseUrl: target.baseUrl,
      tenantId: target.tenantId,
      pathPrefix: target.pathPrefix,
      token: target.token ? 'set' : 'none',
    };
    if (this.json) {
      this.writeJson(payload);
      return;
    }
    this.context.stdout.write(`${payload.target ?? payload.source} ${payload.baseUrl} tenant=${payload.tenantId ?? 'none'}\n`);
  }
}
