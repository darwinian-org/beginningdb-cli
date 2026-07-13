import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createCli } from '../../src/cli.js';
import {
  DbHealthCommand,
  DbStatCommand,
  DbCatCommand,
  DbPutCommand,
  DbSearchCommand,
  DbChangesCommand,
  DbMkdirCommand,
  DbRmCommand,
  DbDoctorCommand,
  DbMoveCommand,
  DbCopyCommand,
  DbPlaceCommand,
  DbPlacementsCommand,
  DbUnplaceCommand,
} from '../../src/commands/index.js';

let tmpHome: string;

beforeEach(() => {
  tmpHome = path.join(tmpdir(), `bgng-db-command-${Date.now()}`);
  process.env['BGNG_HOME'] = tmpHome;
});

afterEach(() => {
  delete process.env['BGNG_HOME'];
  if (existsSync(tmpHome)) {
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

describe('db command tree', () => {
  it('registers db health', () => {
    expect(createCli().process(['db', 'health', '--base-url', 'http://127.0.0.1:18080'])).toBeInstanceOf(DbHealthCommand);
  });

  it('registers db doctor', () => {
    expect(createCli().process(['db', 'doctor', '--base-url', 'http://127.0.0.1:18080'])).toBeInstanceOf(DbDoctorCommand);
  });

  it('registers db stat', () => {
    expect(
      createCli().process(['db', 'stat', '/docs/readme.txt', '--base-url', 'http://127.0.0.1:18080', '--tenant-id', '1'])
    ).toBeInstanceOf(DbStatCommand);
  });

  it('registers db cat', () => {
    expect(
      createCli().process(['db', 'cat', '/docs/readme.txt', '--base-url', 'http://127.0.0.1:18080', '--tenant-id', '1'])
    ).toBeInstanceOf(DbCatCommand);
  });

  it('registers db put', () => {
    expect(
      createCli().process(['db', 'put', '/docs/readme.txt', '--body', 'hello', '--base-url', 'http://127.0.0.1:18080', '--tenant-id', '1'])
    ).toBeInstanceOf(DbPutCommand);
  });

  it('registers db mkdir', () => {
    expect(
      createCli().process(['db', 'mkdir', '/docs', '--base-url', 'http://127.0.0.1:18080', '--tenant-id', '1'])
    ).toBeInstanceOf(DbMkdirCommand);
  });

  it('registers db rm', () => {
    expect(
      createCli().process(['db', 'rm', '/docs/readme.txt', '--base-url', 'http://127.0.0.1:18080', '--tenant-id', '1'])
    ).toBeInstanceOf(DbRmCommand);
  });

  it('registers db search', () => {
    expect(
      createCli().process(['db', 'search', 'needle', '--mode', 'hybrid', '--base-url', 'http://127.0.0.1:18080', '--tenant-id', '1'])
    ).toBeInstanceOf(DbSearchCommand);
  });

  it('registers db search structured result flags', () => {
    expect(
      createCli().process([
        'db',
        'search',
        'needle',
        '--mode',
        'keyword',
        '--result-shape',
        'files',
        '--include-snippets',
        '--base-url',
        'http://127.0.0.1:18080',
        '--tenant-id',
        '1',
      ])
    ).toBeInstanceOf(DbSearchCommand);
  });

  it('registers db changes', () => {
    expect(
      createCli().process(['db', 'changes', '--base-url', 'http://127.0.0.1:18080', '--tenant-id', '1'])
    ).toBeInstanceOf(DbChangesCommand);
  });

  it('registers db mv', () => {
    expect(
      createCli().process(['db', 'mv', '/docs/a.txt', '/docs/b.txt', '--base-url', 'http://127.0.0.1:18080', '--tenant-id', '1'])
    ).toBeInstanceOf(DbMoveCommand);
  });

  it('registers db cp', () => {
    expect(
      createCli().process(['db', 'cp', '/docs/a.txt', '/docs/b.txt', '--base-url', 'http://127.0.0.1:18080', '--tenant-id', '1'])
    ).toBeInstanceOf(DbCopyCommand);
  });

  it('registers db place', () => {
    expect(
      createCli().process(['db', 'place', '/docs/a.txt', '/docs/b.txt', '--base-url', 'http://127.0.0.1:18080', '--tenant-id', '1'])
    ).toBeInstanceOf(DbPlaceCommand);
  });

  it('registers db unplace', () => {
    expect(
      createCli().process(['db', 'unplace', '/docs/b.txt', '--base-url', 'http://127.0.0.1:18080', '--tenant-id', '1'])
    ).toBeInstanceOf(DbUnplaceCommand);
  });

  it('registers db placements', () => {
    expect(
      createCli().process(['db', 'placements', '/docs/a.txt', '--base-url', 'http://127.0.0.1:18080', '--tenant-id', '1'])
    ).toBeInstanceOf(DbPlacementsCommand);
  });
});
