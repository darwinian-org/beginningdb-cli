import { Cli, Builtins } from 'clipanion';
import { packageVersion } from './version.js';
import { InitCommand } from './commands/InitCommand.js';
import { UrlCommand } from './commands/UrlCommand.js';
import { UrlBatchCommand } from './commands/UrlBatchCommand.js';
import { QueueAddCommand } from './commands/QueueAddCommand.js';
import { QueueListCommand } from './commands/QueueListCommand.js';
import { SearchCommand } from './commands/SearchCommand.js';
import { QueryCommand } from './commands/QueryCommand.js';
import { StatusCommand } from './commands/StatusCommand.js';
import { GetCommand } from './commands/GetCommand.js';
import { ImportCommand } from './commands/ImportCommand.js';
import { ReindexCommand } from './commands/ReindexCommand.js';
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
  DbHealthCommand,
  DbDoctorCommand,
  DbStatCommand,
  DbCatCommand,
  DbPutCommand,
  DbMkdirCommand,
  DbRmCommand,
  DbSearchCommand,
  DbChangesCommand,
  DbMoveCommand,
  DbCopyCommand,
  DbPlaceCommand,
  DbUnplaceCommand,
  DbPlacementsCommand,
  S3KeysCreateCommand,
  S3KeysListCommand,
  S3KeysRevokeCommand,
  S3KeysRotateCommand,
  S3SessionsListCommand,
  S3SessionsAbortCommand,
  CollectionListCommand,
  CollectionAddCommand,
  CollectionRemoveCommand,
  ContextListCommand,
  ContextSetCommand,
  ContextRemoveCommand,
  ContextGlobalCommand,
} from './commands/index.js';

export function createCli(): Cli {
  const cli = new Cli({
    binaryLabel: 'Beginning',
    binaryName: 'bgng',
    binaryVersion: packageVersion,
  });

  cli.register(Builtins.HelpCommand);
  cli.register(Builtins.VersionCommand);
  cli.register(InitCommand);
  cli.register(UrlCommand);
  cli.register(UrlBatchCommand);
  cli.register(QueueAddCommand);
  cli.register(QueueListCommand);
  cli.register(SearchCommand);
  cli.register(QueryCommand);
  cli.register(StatusCommand);
  cli.register(GetCommand);
  cli.register(ImportCommand);
  cli.register(ReindexCommand);
  cli.register(CollectionListCommand);
  cli.register(CollectionAddCommand);
  cli.register(CollectionRemoveCommand);
  cli.register(ContextListCommand);
  cli.register(ContextSetCommand);
  cli.register(ContextRemoveCommand);
  cli.register(ContextGlobalCommand);
  cli.register(IdeInstallCommand);
  cli.register(IdeUpdateCommand);
  cli.register(IdeOpenCommand);
  cli.register(IdeLoginCommand);
  cli.register(IdeConnectCommand);
  cli.register(IdeDoctorCommand);
  cli.register(IdeRepairCommand);
  cli.register(IdeProfilesListCommand);
  cli.register(IdeProfilesShowCommand);
  cli.register(IdeProfilesSyncCommand);
  cli.register(IdeProfilesResolveCommand);
  cli.register(IdeProfilesRemoveCommand);
  cli.register(IdeAuthRefreshCommand);
  cli.register(IdeAuthClearCommand);
  cli.register(DbHealthCommand);
  cli.register(DbDoctorCommand);
  cli.register(DbStatCommand);
  cli.register(DbCatCommand);
  cli.register(DbPutCommand);
  cli.register(DbMkdirCommand);
  cli.register(DbRmCommand);
  cli.register(DbSearchCommand);
  cli.register(DbChangesCommand);
  cli.register(DbMoveCommand);
  cli.register(DbCopyCommand);
  cli.register(DbPlaceCommand);
  cli.register(DbUnplaceCommand);
  cli.register(DbPlacementsCommand);
  cli.register(S3KeysCreateCommand);
  cli.register(S3KeysListCommand);
  cli.register(S3KeysRevokeCommand);
  cli.register(S3KeysRotateCommand);
  cli.register(S3SessionsListCommand);
  cli.register(S3SessionsAbortCommand);

  return cli;
}
