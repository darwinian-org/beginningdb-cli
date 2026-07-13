import { Builtins, Cli } from 'clipanion';
import { packageVersion } from './version.js';
import {
  BgdbAdminCapacityCommand,
  BgdbAdminGroupCommand,
  BgdbAdminTenantGroupCommand,
  BgdbAdminTenantShowCommand,
  BgdbAdminTenantUsageCommand,
  BgdbAdminVersionCommand,
  BgdbApiCallCommand,
  BgdbApiGroupCommand,
  BgdbApiListCommand,
  BgdbApiSpecCommand,
  BgdbAuthzCheckBatchCommand,
  BgdbAuthzCheckCommand,
  BgdbAuthzExplainCommand,
  BgdbAuthzGroupCommand,
  BgdbAuthzListCommand,
  BgdbAuthzWhoCanCommand,
  BgdbChangesCommand,
  BgdbContextCommand,
  BgdbDoctorCommand,
  BgdbFsCatCommand,
  BgdbFsGroupCommand,
  BgdbFsHeadCommand,
  BgdbFsListCommand,
  BgdbFsMkdirCommand,
  BgdbFsMoveCommand,
  BgdbFsPlaceCommand,
  BgdbFsPlacementsCommand,
  BgdbFsPutCommand,
  BgdbFsRmCommand,
  BgdbFsStatCommand,
  BgdbFsUnplaceCommand,
  BgdbHealthCommand,
  BgdbIdentityCreateCommand,
  BgdbIdentityGrantCommand,
  BgdbIdentityGroupCommand,
  BgdbIdentityLineageCommand,
  BgdbIdentityListCommand,
  BgdbIdentityRevokeCommand,
  BgdbIdentityShowCommand,
  BgdbLinkCreateCommand,
  BgdbLinkGroupCommand,
  BgdbLinkInspectCommand,
  BgdbLinkListCommand,
  BgdbLinkRevokeCommand,
  BgdbLockAcquireCommand,
  BgdbLockGroupCommand,
  BgdbLockReleaseCommand,
  BgdbLockRenewCommand,
  BgdbLockStatusCommand,
  BgdbMetricsCommand,
  BgdbReadyCommand,
  BgdbSearchCommand,
  BgdbShareGrantCommand,
  BgdbShareGroupCommand,
  BgdbShareListCommand,
  BgdbShareRevokeCommand,
  BgdbTargetCreateCommand,
  BgdbTargetGroupCommand,
  BgdbTargetListCommand,
  BgdbTargetRemoveCommand,
  BgdbTargetShowCommand,
  BgdbTargetUseCommand,
} from './commands/bgdb/index.js';
import {
  S3KeysCreateCommand,
  S3KeysListCommand,
  S3KeysRevokeCommand,
  S3KeysRotateCommand,
  S3SessionsAbortCommand,
  S3SessionsListCommand,
} from './commands/index.js';

export function createBgdbCli(): Cli {
  const cli = new Cli({
    binaryLabel: 'BeginningDB',
    binaryName: 'bgdb',
    binaryVersion: packageVersion,
  });

  cli.register(Builtins.HelpCommand);
  cli.register(Builtins.VersionCommand);
  cli.register(BgdbTargetGroupCommand);
  cli.register(BgdbTargetCreateCommand);
  cli.register(BgdbTargetListCommand);
  cli.register(BgdbTargetUseCommand);
  cli.register(BgdbTargetShowCommand);
  cli.register(BgdbTargetRemoveCommand);
  cli.register(BgdbContextCommand);
  cli.register(BgdbDoctorCommand);
  cli.register(BgdbHealthCommand);
  cli.register(BgdbReadyCommand);
  cli.register(BgdbMetricsCommand);
  cli.register(BgdbAdminGroupCommand);
  cli.register(BgdbAdminTenantGroupCommand);
  cli.register(BgdbAdminVersionCommand);
  cli.register(BgdbAdminCapacityCommand);
  cli.register(BgdbAdminTenantShowCommand);
  cli.register(BgdbAdminTenantUsageCommand);
  cli.register(BgdbApiGroupCommand);
  cli.register(BgdbApiListCommand);
  cli.register(BgdbApiSpecCommand);
  cli.register(BgdbApiCallCommand);
  cli.register(BgdbFsGroupCommand);
  cli.register(BgdbFsStatCommand);
  cli.register(BgdbFsHeadCommand);
  cli.register(BgdbFsCatCommand);
  cli.register(BgdbFsPutCommand);
  cli.register(BgdbFsMkdirCommand);
  cli.register(BgdbFsRmCommand);
  cli.register(BgdbFsMoveCommand);
  cli.register(BgdbFsListCommand);
  cli.register(BgdbFsPlaceCommand);
  cli.register(BgdbFsUnplaceCommand);
  cli.register(BgdbFsPlacementsCommand);
  cli.register(BgdbSearchCommand);
  cli.register(BgdbChangesCommand);
  cli.register(BgdbAuthzGroupCommand);
  cli.register(BgdbAuthzCheckCommand);
  cli.register(BgdbAuthzCheckBatchCommand);
  cli.register(BgdbAuthzExplainCommand);
  cli.register(BgdbAuthzWhoCanCommand);
  cli.register(BgdbAuthzListCommand);
  cli.register(BgdbIdentityGroupCommand);
  cli.register(BgdbIdentityCreateCommand);
  cli.register(BgdbIdentityListCommand);
  cli.register(BgdbIdentityShowCommand);
  cli.register(BgdbIdentityGrantCommand);
  cli.register(BgdbIdentityRevokeCommand);
  cli.register(BgdbIdentityLineageCommand);
  cli.register(BgdbShareGroupCommand);
  cli.register(BgdbShareGrantCommand);
  cli.register(BgdbShareRevokeCommand);
  cli.register(BgdbShareListCommand);
  cli.register(BgdbLinkGroupCommand);
  cli.register(BgdbLinkCreateCommand);
  cli.register(BgdbLinkInspectCommand);
  cli.register(BgdbLinkRevokeCommand);
  cli.register(BgdbLinkListCommand);
  cli.register(BgdbLockGroupCommand);
  cli.register(BgdbLockAcquireCommand);
  cli.register(BgdbLockStatusCommand);
  cli.register(BgdbLockRenewCommand);
  cli.register(BgdbLockReleaseCommand);
  cli.register(S3KeysCreateCommand);
  cli.register(S3KeysListCommand);
  cli.register(S3KeysRevokeCommand);
  cli.register(S3KeysRotateCommand);
  cli.register(S3SessionsListCommand);
  cli.register(S3SessionsAbortCommand);

  return cli;
}
