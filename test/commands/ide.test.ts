import { describe, expect, it } from 'vitest';
import { createCli } from '../../src/cli.js';
import {
  IdeInstallCommand,
  IdeUpdateCommand,
  IdeOpenCommand,
  IdeLoginCommand,
  IdeConnectCommand,
  IdeDoctorCommand,
  IdeRepairCommand,
  IdeProfilesListCommand,
  IdeProfilesShowCommand,
  IdeProfilesSyncCommand,
  IdeProfilesResolveCommand,
  IdeProfilesRemoveCommand,
  IdeAuthRefreshCommand,
  IdeAuthClearCommand,
} from '../../src/commands/index.js';

describe('IDE command tree', () => {
  it('registers ide install', () => {
    expect(createCli().process(['ide', 'install'])).toBeInstanceOf(IdeInstallCommand);
  });

  it('registers ide update', () => {
    expect(createCli().process(['ide', 'update'])).toBeInstanceOf(IdeUpdateCommand);
  });

  it('registers ide open', () => {
    expect(
      createCli().process(['ide', 'open', '--profile', 'local', '--workspace', 'bgdbfs://local/'])
    ).toBeInstanceOf(IdeOpenCommand);
  });

  it('registers ide login', () => {
    expect(
      createCli().process(['ide', 'login', '--profile', 'local', '--token', 'secret-token'])
    ).toBeInstanceOf(IdeLoginCommand);
  });

  it('registers ide connect', () => {
    expect(
      createCli().process([
        'ide',
        'connect',
        '--mode',
        'beginningdb.direct',
        '--id',
        'local',
        '--label',
        'Local',
        '--base-url',
        'http://127.0.0.1:18080',
        '--tenant-id',
        '1',
        '--filesystem-id',
        'ide-smoke',
      ])
    ).toBeInstanceOf(IdeConnectCommand);
  });

  it('registers ide doctor', () => {
    expect(createCli().process(['ide', 'doctor'])).toBeInstanceOf(IdeDoctorCommand);
  });

  it('registers ide repair', () => {
    expect(createCli().process(['ide', 'repair'])).toBeInstanceOf(IdeRepairCommand);
  });

  it('registers ide profiles list', () => {
    expect(createCli().process(['ide', 'profiles', 'list'])).toBeInstanceOf(IdeProfilesListCommand);
  });

  it('registers ide profiles show', () => {
    expect(createCli().process(['ide', 'profiles', 'show', 'local'])).toBeInstanceOf(IdeProfilesShowCommand);
  });

  it('registers ide profiles sync', () => {
    expect(createCli().process(['ide', 'profiles', 'sync', '--from', 'staging-gateway'])).toBeInstanceOf(IdeProfilesSyncCommand);
  });

  it('registers ide profiles remove', () => {
    expect(createCli().process(['ide', 'profiles', 'remove', 'local'])).toBeInstanceOf(IdeProfilesRemoveCommand);
  });

  it('registers ide profiles resolve', () => {
    expect(createCli().process(['ide', 'profiles', 'resolve', 'local'])).toBeInstanceOf(IdeProfilesResolveCommand);
  });

  it('registers ide auth refresh', () => {
    expect(createCli().process(['ide', 'auth', 'refresh', 'local'])).toBeInstanceOf(IdeAuthRefreshCommand);
  });

  it('registers ide auth clear', () => {
    expect(createCli().process(['ide', 'auth', 'clear', 'local'])).toBeInstanceOf(IdeAuthClearCommand);
  });
});
