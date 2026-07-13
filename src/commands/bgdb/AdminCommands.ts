import { Command, Option } from 'clipanion';
import { beginningDbJsonRequest } from '../../services/beginningdb/client.js';
import { BgngError } from '../../types.js';
import { BgdbBaseCommand } from './BaseCommand.js';

export class BgdbAdminGroupCommand extends Command {
  static paths = [['admin']];
  static usage = Command.Usage({ description: 'Inspect and administer BeginningDB' });

  async execute(): Promise<number> {
    this.context.stdout.write('Inspect and administer BeginningDB. Run `bgdb admin --help` for commands.\n');
    return 0;
  }
}

export class BgdbAdminTenantGroupCommand extends Command {
  static paths = [['admin', 'tenant']];
  static usage = Command.Usage({ description: 'Inspect BeginningDB tenants' });

  async execute(): Promise<number> {
    this.context.stdout.write('Inspect BeginningDB tenants. Run `bgdb admin tenant --help` for commands.\n');
    return 0;
  }
}

abstract class AdminJsonCommand extends BgdbBaseCommand {
  protected async getJson(path: string): Promise<void> {
    const target = await this.target();
    const response = await beginningDbJsonRequest<Record<string, unknown>>({
      baseUrl: target.baseUrl,
      path,
      tenantId: target.tenantId,
      token: target.token,
    });
    if (!response.ok) {
      throw new BgngError(`BeginningDB admin request failed (${response.status}): ${response.text || 'unknown error'}`);
    }
    if (this.json) {
      this.writeJson(response.json ?? {});
      return;
    }
    this.context.stdout.write(`${JSON.stringify(response.json ?? {}, null, 2)}\n`);
  }
}

export class BgdbAdminVersionCommand extends AdminJsonCommand {
  static paths = [['admin', 'version']];
  static usage = Command.Usage({ description: 'Read BeginningDB version information' });

  protected async run(): Promise<void> {
    await this.getJson('/v1/admin/version');
  }
}

export class BgdbAdminCapacityCommand extends AdminJsonCommand {
  static paths = [['admin', 'capacity']];
  static usage = Command.Usage({ description: 'Read BeginningDB capacity information' });

  protected async run(): Promise<void> {
    await this.getJson('/v1/admin/capacity');
  }
}

export class BgdbAdminTenantShowCommand extends AdminJsonCommand {
  static paths = [['admin', 'tenant', 'show']];
  static usage = Command.Usage({ description: 'Show a BeginningDB tenant' });

  tenantIdArg = Option.String({ required: true });

  protected async run(): Promise<void> {
    await this.getJson(`/v1/admin/tenants/${encodeURIComponent(this.tenantIdArg)}`);
  }
}

export class BgdbAdminTenantUsageCommand extends AdminJsonCommand {
  static paths = [['admin', 'tenant', 'usage']];
  static usage = Command.Usage({ description: 'Show BeginningDB tenant usage' });

  tenantIdArg = Option.String({ required: true });

  protected async run(): Promise<void> {
    await this.getJson(`/v1/admin/tenants/${encodeURIComponent(this.tenantIdArg)}/usage`);
  }
}
