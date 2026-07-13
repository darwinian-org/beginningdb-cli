import { describe, expect, it } from 'vitest';
import { createBgdbCli } from '../../../src/bgdb-cli.js';
import {
  BgdbAdminCapacityCommand,
  BgdbAdminTenantShowCommand,
  BgdbAdminTenantUsageCommand,
  BgdbAdminVersionCommand,
  BgdbApiCallCommand,
  BgdbApiListCommand,
  BgdbAuthzCheckBatchCommand,
  BgdbAuthzCheckCommand,
  BgdbAuthzWhoCanCommand,
  BgdbContextCommand,
  BgdbDoctorCommand,
  BgdbFsCatCommand,
  BgdbFsMkdirCommand,
  BgdbFsPutCommand,
  BgdbFsRmCommand,
  BgdbFsStatCommand,
  BgdbHealthCommand,
  BgdbIdentityCreateCommand,
  BgdbIdentityListCommand,
  BgdbLinkCreateCommand,
  BgdbLinkRevokeCommand,
  BgdbLockAcquireCommand,
  BgdbLockGroupCommand,
  BgdbLockReleaseCommand,
  BgdbLockRenewCommand,
  BgdbLockStatusCommand,
  BgdbShareGrantCommand,
  BgdbShareRevokeCommand,
  BgdbTargetCreateCommand,
  BgdbTargetListCommand,
  BgdbTargetUseCommand,
} from '../../../src/commands/bgdb/index.js';
import { S3KeysCreateCommand } from '../../../src/commands/index.js';

describe('bgdb command tree', () => {
  it('registers the canonical bgdb target and context commands', () => {
    expect(createBgdbCli().process(['target', 'create', 'local', '--base-url', 'http://127.0.0.1:18080'])).toBeInstanceOf(
      BgdbTargetCreateCommand
    );
    expect(createBgdbCli().process(['target', 'list'])).toBeInstanceOf(BgdbTargetListCommand);
    expect(createBgdbCli().process(['target', 'use', 'local'])).toBeInstanceOf(BgdbTargetUseCommand);
    expect(createBgdbCli().process(['context'])).toBeInstanceOf(BgdbContextCommand);
    expect(createBgdbCli().process(['doctor', '--target', 'local'])).toBeInstanceOf(BgdbDoctorCommand);
    expect(createBgdbCli().process(['health', '--target', 'local'])).toBeInstanceOf(BgdbHealthCommand);
  });

  it('registers native fs commands without the historical db prefix', () => {
    expect(createBgdbCli().process(['fs', 'mkdir', '/docs', '--target', 'local'])).toBeInstanceOf(BgdbFsMkdirCommand);
    expect(createBgdbCli().process(['fs', 'put', '/docs/readme.txt', '--body', 'hello', '--target', 'local'])).toBeInstanceOf(
      BgdbFsPutCommand
    );
    expect(createBgdbCli().process(['fs', 'stat', '/docs/readme.txt', '--target', 'local'])).toBeInstanceOf(BgdbFsStatCommand);
    expect(createBgdbCli().process(['fs', 'cat', '/docs/readme.txt', '--target', 'local'])).toBeInstanceOf(BgdbFsCatCommand);
    expect(createBgdbCli().process(['fs', 'rm', '/docs/readme.txt', '--target', 'local', '--yes'])).toBeInstanceOf(
      BgdbFsRmCommand
    );
  });

  it('does not register a public bgdb db command group', () => {
    expect(() => createBgdbCli().process(['db', 'stat', '/docs/readme.txt'])).toThrow();
  });

  it('registers admin, api, authz, identity, share, link, and s3 admin groups', () => {
    expect(createBgdbCli().process(['admin', 'version', '--target', 'local'])).toBeInstanceOf(BgdbAdminVersionCommand);
    expect(createBgdbCli().process(['admin', 'capacity', '--target', 'local'])).toBeInstanceOf(BgdbAdminCapacityCommand);
    expect(createBgdbCli().process(['admin', 'tenant', 'show', '7', '--target', 'local'])).toBeInstanceOf(BgdbAdminTenantShowCommand);
    expect(createBgdbCli().process(['admin', 'tenant', 'usage', '7', '--target', 'local'])).toBeInstanceOf(BgdbAdminTenantUsageCommand);
    expect(createBgdbCli().process(['api', 'ls', '--target', 'local'])).toBeInstanceOf(BgdbApiListCommand);
    expect(createBgdbCli().process(['api', 'call', 'GET', '/v1/admin/version', '--target', 'local'])).toBeInstanceOf(BgdbApiCallCommand);
    expect(createBgdbCli().process(['authz', 'check', 'user:alice', 'view', 'path:/docs/readme.txt', '--target', 'local'])).toBeInstanceOf(
      BgdbAuthzCheckCommand
    );
    expect(createBgdbCli().process(['authz', 'check-batch', 'user:alice', '--check', 'view:file:1:42', '--target', 'local'])).toBeInstanceOf(
      BgdbAuthzCheckBatchCommand
    );
    expect(createBgdbCli().process(['authz', 'who-can', 'view', 'path:/docs/readme.txt', '--target', 'local'])).toBeInstanceOf(
      BgdbAuthzWhoCanCommand
    );
    expect(createBgdbCli().process(['identity', 'create', 'user', 'alice@example.test', '--target', 'local'])).toBeInstanceOf(
      BgdbIdentityCreateCommand
    );
    expect(createBgdbCli().process(['identity', 'list', '--target', 'local'])).toBeInstanceOf(BgdbIdentityListCommand);
    expect(createBgdbCli().process(['share', 'grant', 'path:/docs/readme.txt', '--to', 'user:alice', '--permission', 'view', '--target', 'local'])).toBeInstanceOf(
      BgdbShareGrantCommand
    );
    expect(createBgdbCli().process(['share', 'revoke', 'path:/docs/readme.txt', '--from', 'user:alice', '--permission', 'view', '--yes', '--target', 'local'])).toBeInstanceOf(
      BgdbShareRevokeCommand
    );
    expect(createBgdbCli().process(['link', 'create', 'path:/docs/readme.txt', '--permission', 'view', '--target', 'local'])).toBeInstanceOf(
      BgdbLinkCreateCommand
    );
    expect(createBgdbCli().process(['link', 'revoke', 'link-1', '--yes', '--target', 'local'])).toBeInstanceOf(BgdbLinkRevokeCommand);
    expect(createBgdbCli().process(['s3', 'keys', 'create', '--label', 'test', '--bgdb-bearer', 'token'])).toBeInstanceOf(
      S3KeysCreateCommand
    );
  });

  it('registers lock commands', () => {
    expect(createBgdbCli().process(['lock'])).toBeInstanceOf(BgdbLockGroupCommand);
    expect(createBgdbCli().process(['lock', 'acquire', 'path:/docs/readme.txt', '--session', 'desktop:a', '--ttl-ms', '30000', '--target', 'local'])).toBeInstanceOf(
      BgdbLockAcquireCommand
    );
    expect(createBgdbCli().process(['lock', 'status', 'path:/docs/readme.txt', '--target', 'local'])).toBeInstanceOf(
      BgdbLockStatusCommand
    );
    expect(createBgdbCli().process(['lock', 'renew', 'path:/docs/readme.txt', '--session', 'desktop:a', '--fencing-token', '1', '--ttl-ms', '30000', '--target', 'local'])).toBeInstanceOf(
      BgdbLockRenewCommand
    );
    expect(createBgdbCli().process(['lock', 'release', 'path:/docs/readme.txt', '--session', 'desktop:a', '--fencing-token', '1', '--yes', '--target', 'local'])).toBeInstanceOf(
      BgdbLockReleaseCommand
    );
  });
});
