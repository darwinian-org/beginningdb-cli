import { Command, Option } from 'clipanion';
import { BgngError } from '../../types.js';
import {
  createBgdbTarget,
  getActiveBgdbTargetName,
  listBgdbTargets,
  readBgdbTarget,
  removeBgdbTarget,
  setActiveBgdbTargetName,
} from '../../services/bgdb/target-store.js';
import { parseNonNegativeInteger } from './BaseCommand.js';

abstract class BgdbTargetBaseCommand extends Command {
  json = Option.Boolean('--json', false, {
    description: 'Output as JSON when supported',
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

  protected writeJson(value: unknown): void {
    this.context.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
  }
}

export class BgdbTargetGroupCommand extends Command {
  static paths = [['target']];
  static usage = Command.Usage({ description: 'Manage direct BeginningDB connection targets' });

  async execute(): Promise<number> {
    this.context.stdout.write('Manage direct BeginningDB connection targets. Run `bgdb target --help` for commands.\n');
    return 0;
  }
}

export class BgdbTargetCreateCommand extends BgdbTargetBaseCommand {
  static paths = [['target', 'create']];
  static usage = Command.Usage({ description: 'Create or update a direct BeginningDB target' });

  name = Option.String({ required: true });
  targetBaseUrl = Option.String('--base-url', { required: true, description: 'BeginningDB base URL' });
  targetTenantId = Option.String('--tenant-id', { description: 'Tenant id' });
  targetToken = Option.String('--token', { description: 'Bearer token' });
  targetPathPrefix = Option.String('--path-prefix', '/', { description: 'Path prefix' });
  use = Option.Boolean('--use', false, { description: 'Set this target active after creation' });

  protected async run(): Promise<void> {
    const target = createBgdbTarget({
      name: this.name,
      baseUrl: this.targetBaseUrl,
      tenantId: this.targetTenantId ? parseNonNegativeInteger(this.targetTenantId, '--tenant-id') : undefined,
      token: this.targetToken,
      pathPrefix: this.targetPathPrefix,
    });
    if (this.use) {
      setActiveBgdbTargetName(target.name);
    }
    const payload = readBgdbTarget(target.name) ?? target;
    if (this.json) {
      this.writeJson(payload);
      return;
    }
    this.context.stdout.write(`${this.use ? 'created and selected' : 'created'} ${target.name}\n`);
  }
}

export class BgdbTargetListCommand extends BgdbTargetBaseCommand {
  static paths = [['target', 'list']];
  static usage = Command.Usage({ description: 'List bgdb targets' });

  protected async run(): Promise<void> {
    const targets = listBgdbTargets();
    if (this.json) {
      this.writeJson({ targets });
      return;
    }
    if (targets.length === 0) {
      this.context.stdout.write('No bgdb targets configured.\n');
      return;
    }
    for (const target of targets) {
      this.context.stdout.write(`${target.active ? '*' : ' '} ${target.name} ${target.baseUrl}\n`);
    }
  }
}

export class BgdbTargetUseCommand extends BgdbTargetBaseCommand {
  static paths = [['target', 'use']];
  static usage = Command.Usage({ description: 'Set the active bgdb target' });

  name = Option.String({ required: true });

  protected async run(): Promise<void> {
    setActiveBgdbTargetName(this.name);
    if (this.json) {
      this.writeJson({ active: this.name });
      return;
    }
    this.context.stdout.write(`selected ${this.name}\n`);
  }
}

export class BgdbTargetShowCommand extends BgdbTargetBaseCommand {
  static paths = [['target', 'show']];
  static usage = Command.Usage({ description: 'Show a bgdb target without secrets' });

  name = Option.String({ required: false });

  protected async run(): Promise<void> {
    const name = this.name ?? getActiveBgdbTargetName();
    if (!name) {
      throw new BgngError('No target selected.');
    }
    const target = readBgdbTarget(name);
    if (!target) {
      throw new BgngError(`bgdb target not found: ${name}`);
    }
    if (this.json) {
      this.writeJson(target);
      return;
    }
    this.context.stdout.write(`${target.name} ${target.baseUrl} tenant=${target.tenantId ?? 'none'} token=${target.hasToken ? 'set' : 'none'}\n`);
  }
}

export class BgdbTargetRemoveCommand extends BgdbTargetBaseCommand {
  static paths = [['target', 'remove']];
  static usage = Command.Usage({ description: 'Remove a bgdb target' });

  name = Option.String({ required: true });
  yes = Option.Boolean('--yes', false, { description: 'Confirm removal' });

  protected async run(): Promise<void> {
    if (!this.yes) {
      throw new BgngError('Refusing to remove target without --yes.');
    }
    removeBgdbTarget(this.name);
    if (this.json) {
      this.writeJson({ removed: this.name });
      return;
    }
    this.context.stdout.write(`removed ${this.name}\n`);
  }
}
