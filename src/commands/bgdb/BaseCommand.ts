import { Command, Option } from 'clipanion';
import { BgngError } from '../../types.js';
import { resolveBgdbTarget, type ResolveBgdbTargetInput } from '../../services/bgdb/target-resolver.js';
import type { BgdbResolvedTarget } from '../../services/bgdb/target-store.js';

export abstract class BgdbBaseCommand extends Command {
  json = Option.Boolean('--json', false, {
    description: 'Output as JSON when supported',
  });

  targetName = Option.String('--target', {
    description: 'bgdb target name',
  });

  baseUrl = Option.String('--base-url', {
    description: 'BeginningDB base URL',
  });

  tenantId = Option.String('--tenant-id', {
    description: 'Tenant id for BeginningDB requests',
  });

  token = Option.String('--token', {
    description: 'Bearer token for BeginningDB requests',
  });

  pathPrefix = Option.String('--path-prefix', {
    description: 'Path prefix to apply before path resolution',
  });

  rawPaths = Option.Boolean('--raw-paths', false, {
    description: 'Treat command paths as raw backend paths',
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

  protected async target(): Promise<BgdbResolvedTarget> {
    return resolveBgdbTarget(this.targetInput());
  }

  protected targetInput(): ResolveBgdbTargetInput {
    return {
      targetName: this.targetName,
      baseUrl: this.baseUrl,
      tenantId: this.tenantId ? parseNonNegativeInteger(this.tenantId, '--tenant-id') : undefined,
      token: this.token,
      pathPrefix: this.pathPrefix,
    };
  }

  protected writeJson(value: unknown): void {
    this.context.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
  }
}

export function parseNonNegativeInteger(value: string, label: string): number {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new BgngError(`Invalid integer for ${label}: ${value}`);
  }
  return parsed;
}
