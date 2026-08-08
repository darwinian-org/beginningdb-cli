// ABOUTME: CLI commands for BeginningDB IDE profile management, auth, and extension installation.
// ABOUTME: Supports direct BeginningDB and DAH-authenticated gateway backend modes.

import { Command, Option } from 'clipanion';
import { existsSync } from 'node:fs';
import { BgngError } from '../types.js';
import { readIdeProfiles, writeIdeProfiles } from '../services/ide/profile-store.js';
import { validateIdeProfile } from '../services/ide/profile-validation.js';
import {
  deleteDirectToken,
  deleteGatewayRefreshSecret,
  getDirectToken,
  getGatewayRefreshSecret,
  writeDirectToken,
  writeGatewayRefreshSecret
} from '../services/ide/secret-store.js';
import { deleteGatewaySession, getGatewaySession, writeGatewaySession } from '../services/ide/session-store.js';
import { resolveIdeProfile } from '../services/ide/resolve-profile.js';
import { discoverOrgWorkspaceProfiles } from '../services/ide/org-profile-discovery.js';
import {
  expectedCurrentInstallDir,
  installAcquiredIdeVsix,
  repairIdeInstall,
} from '../services/ide/installer.js';
import { findVsCodeAppBundle, getVsCodeExtensionsDir } from '../services/ide/vscode-discovery.js';
import { openStockVsCode } from '../services/ide/launcher.js';
import { readIdeRuntimeMetadata, updateIdeRuntimeMetadata } from '../services/ide/runtime-metadata.js';
import { assertSuccessfulDirectProbe, probeDirectProfile } from '../services/ide/direct-probe.js';
import {
  assertSuccessfulGatewayProbe,
  probeGatewayProfile
} from '../services/ide/gateway.js';
import { isNearExpiry, refreshGatewaySessionAuth } from '../services/ide/gateway-refresh.js';
import { dahLogin, dahRefresh, dahRevoke, DAH_DEFAULT_ORIGIN } from '../services/ide/dah-device-flow.js';
import type {
  DirectIdeProfileRecord,
  GatewayIdeProfileRecord,
  IdeProfileRecord,
  IdeResolvedProfileWithVerification
} from '../services/ide/types.js';

class IdeBaseCommand extends Command {
  json = Option.Boolean('--json', false, {
    description: 'Output as JSON when supported',
  });

  async execute(): Promise<number> {
    return 0;
  }
}

export class IdeInstallCommand extends IdeBaseCommand {
  static paths = [['ide', 'install']];
  static usage = Command.Usage({ description: 'Install the BeginningDB IDE runtime' });

  async execute(): Promise<number> {
    try {
      const extensionsDir = process.env['BGNG_IDE_VSCODE_EXTENSIONS_DIR'] ?? getVsCodeExtensionsDir();
      const result = await installAcquiredIdeVsix({ extensionsDir });

      const payload = {
        target: 'stock-vscode',
        extension: {
          version: result.source.version,
          source: result.source.kind,
        },
        installPath: result.installPath,
        extensionsDir,
      };

      if (this.json) {
        this.context.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
      } else {
        this.context.stdout.write(`Installed BeginningDB IDE to ${result.installPath}\n`);
      }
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
}

export class IdeUpdateCommand extends IdeBaseCommand {
  static paths = [['ide', 'update']];
  static usage = Command.Usage({ description: 'Update the BeginningDB IDE runtime' });

  async execute(): Promise<number> {
    return new IdeInstallCommand().execute.call(this);
  }
}

export class IdeOpenCommand extends IdeBaseCommand {
  static paths = [['ide', 'open']];
  static usage = Command.Usage({ description: 'Open the BeginningDB IDE runtime' });

  profile = Option.String('--profile', { required: true });
  workspace = Option.String('--workspace', { required: true });

  async execute(): Promise<number> {
    const appPath = process.env['BGNG_IDE_VSCODE_APP'] ?? findVsCodeAppBundle({
      exists: candidate => existsSync(candidate),
    });
    if (!appPath) {
      this.context.stderr.write('error: Visual Studio Code.app not found.\n');
      return 1;
    }

    updateIdeRuntimeMetadata({
      cliContractVersion: 1,
      selectedTarget: 'stock-vscode',
      selectedProfileId: this.profile,
    });
    await openStockVsCode({ appPath, workspaceOrUri: this.workspace });

    if (this.json) {
      this.context.stdout.write(
        `${JSON.stringify({ target: 'stock-vscode', profileId: this.profile, workspaceOrUri: this.workspace }, null, 2)}\n`
      );
    }
    return 0;
  }
}

export class IdeLoginCommand extends IdeBaseCommand {
  static paths = [['ide', 'login']];
  static usage = Command.Usage({ description: 'Authenticate for BeginningDB IDE access' });

  profile = Option.String('--profile', { required: true });
  token = Option.String('--token');
  dahOrigin = Option.String('--dah-origin');
  dahResource = Option.String('--dah-resource');
  dahClientId = Option.String('--dah-client-id');

  async execute(): Promise<number> {
    const existing = readIdeProfiles().find(candidate => candidate.id === this.profile);
    if (!existing) {
      this.context.stderr.write(`error: IDE profile "${this.profile}" not found.\n`);
      return 1;
    }

    try {
      if (existing.mode === 'beginningdb.direct') {
        if (!this.token) {
          this.context.stderr.write('error: --token is required for direct BeginningDB login.\n');
          return 1;
        }
        await writeDirectToken(this.profile, this.token);
      } else {
        if (this.token) {
          await writeGatewaySession(this.profile, {
            strategy: 'manual-token',
            token: this.token,
            refreshedAt: new Date().toISOString(),
          });
        } else {
          const origin = this.dahOrigin ?? DAH_DEFAULT_ORIGIN;
          const result = await dahLogin({
            origin,
            resource: this.dahResource,
            clientId: this.dahClientId,
            onDeviceCode: info => {
              this.context.stdout.write(`\nOpen your browser: ${info.verificationUri}\n`);
              this.context.stdout.write(`Enter code: ${info.userCode}\n\n`);
              this.context.stdout.write('Waiting for authorization...\n');
            },
          });

          // Only an explicit override is recorded. Pinning the default here would
          // freeze this session's audience against any later change to it.
          await writeGatewaySession(this.profile, {
            strategy: 'managed-session',
            token: result.accessToken,
            tokenExpiresAt: result.expiresAt,
            refreshedAt: new Date().toISOString(),
            dahOrigin: origin,
            ...(this.dahResource === undefined ? {} : { dahResource: this.dahResource }),
            ...(this.dahClientId === undefined ? {} : { dahClientId: this.dahClientId }),
            subject: result.subject,
            email: result.email,
          });
          await writeGatewayRefreshSecret(this.profile, {
            strategy: 'managed-session',
            refreshToken: result.refreshToken,
          });
        }
      }
      if (!this.json) {
        this.context.stdout.write(`Stored IDE auth token for ${this.profile}\n`);
      }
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
}

export class IdeConnectCommand extends IdeBaseCommand {
  static paths = [['ide', 'connect']];
  static usage = Command.Usage({ description: 'Create or update a BeginningDB IDE profile' });

  mode = Option.String('--mode', { required: true });
  id = Option.String('--id', { required: true });
  label = Option.String('--label', { required: true });
  baseUrl = Option.String('--base-url');
  gatewayUrl = Option.String('--gateway-url');
  tenantId = Option.String('--tenant-id');
  workspaceId = Option.String('--workspace-id');
  filesystemId = Option.String('--filesystem-id');
  verify = Option.Boolean('--verify', false, {
    description: 'Verify direct-mode connectivity against the configured BeginningDB backend',
  });

  async execute(): Promise<number> {
    try {
      const profile = validateIdeProfile({
        id: this.id,
        label: this.label,
        mode: this.mode as 'beginningdb.direct' | 'beginningdb.gateway',
        ...(this.baseUrl ? { baseUrl: this.baseUrl } : {}),
        ...(this.gatewayUrl ? { gatewayUrl: this.gatewayUrl } : {}),
        ...(this.tenantId ? { tenantId: Number(this.tenantId) } : {}),
        ...(this.workspaceId ? { workspaceId: this.workspaceId } : {}),
        ...(this.filesystemId ? { filesystemId: this.filesystemId } : {}),
      } as never);

      const payload: IdeProfileRecord & { verification?: unknown } = { ...profile };
      if (this.verify) {
        if (profile.mode === 'beginningdb.direct') {
          const verification = await probeDirectProfile(profile);
          assertSuccessfulDirectProbe(verification);
          payload.verification = verification;
        } else {
          const verification = await probeGatewayProfile(profile, {
            token: (await getGatewaySession(profile.id))?.token,
          });
          assertSuccessfulGatewayProbe(verification);
          payload.verification = verification;
        }
      }

      const profiles = readIdeProfiles().filter(existing => existing.id !== profile.id);
      profiles.push(profile);
      profiles.sort((left, right) => left.label.localeCompare(right.label));
      writeIdeProfiles(profiles);

      if (this.json) {
        this.context.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
      } else {
        this.context.stdout.write(`Saved IDE profile ${profile.id}\n`);
      }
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
}

export class IdeDoctorCommand extends IdeBaseCommand {
  static paths = [['ide', 'doctor']];
  static usage = Command.Usage({ description: 'Diagnose BeginningDB IDE install and profile health' });

  async execute(): Promise<number> {
    const runtimeMetadata = readIdeRuntimeMetadata();
    const profiles = await Promise.all(readIdeProfiles().map(profile => describeProfile(profile)));
    const payload = {
      runtimeMetadata,
      extensionsDir: process.env['BGNG_IDE_VSCODE_EXTENSIONS_DIR'] ?? getVsCodeExtensionsDir(),
      profileCount: profiles.length,
      profiles,
    };

    if (this.json) {
      this.context.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    } else {
      this.context.stdout.write(`profiles=${payload.profileCount}\n`);
    }

    return 0;
  }
}

export class IdeRepairCommand extends IdeBaseCommand {
  static paths = [['ide', 'repair']];
  static usage = Command.Usage({ description: 'Repair the BeginningDB IDE install and metadata' });

  async execute(): Promise<number> {
    const extensionsDir = process.env['BGNG_IDE_VSCODE_EXTENSIONS_DIR'] ?? getVsCodeExtensionsDir();
    const installPath = await repairIdeInstall({
      extensionsDir,
      expectedInstallDir: expectedCurrentInstallDir(extensionsDir),
      install: async () => (await installAcquiredIdeVsix({ extensionsDir })).installPath,
    });

    if (this.json) {
      this.context.stdout.write(
        `${JSON.stringify({ repaired: true, installPath, target: 'stock-vscode' }, null, 2)}\n`
      );
    }
    return 0;
  }
}

export class IdeProfilesListCommand extends IdeBaseCommand {
  static paths = [['ide', 'profiles', 'list']];
  static usage = Command.Usage({ description: 'List BeginningDB IDE profiles' });

  async execute(): Promise<number> {
    const profiles = readIdeProfiles();

    if (this.json) {
      this.context.stdout.write(`${JSON.stringify({ profiles }, null, 2)}\n`);
    } else {
      for (const profile of profiles) {
        this.context.stdout.write(`${profile.id} ${profile.mode} ${profile.filesystemId}\n`);
      }
    }

    return 0;
  }
}

export class IdeProfilesShowCommand extends IdeBaseCommand {
  static paths = [['ide', 'profiles', 'show']];
  static usage = Command.Usage({ description: 'Show a BeginningDB IDE profile' });

  profileId = Option.String({ required: true });

  async execute(): Promise<number> {
    const profile = readIdeProfiles().find(candidate => candidate.id === this.profileId);
    if (!profile) {
      this.context.stderr.write(`error: IDE profile "${this.profileId}" not found.\n`);
      return 1;
    }

    if (this.json) {
      this.context.stdout.write(`${JSON.stringify(profile, null, 2)}\n`);
    } else {
      this.context.stdout.write(`${profile.id} ${profile.mode}\n`);
    }

    return 0;
  }
}

export class IdeProfilesSyncCommand extends IdeBaseCommand {
  static paths = [['ide', 'profiles', 'sync']];
  static usage = Command.Usage({ description: 'Sync org workspace IDE profiles from a gateway connection profile' });

  from = Option.String('--from', { required: true });

  async execute(): Promise<number> {
    try {
      const profiles = readIdeProfiles();
      const source = profiles.find(candidate => candidate.id === this.from);
      if (!source) {
        throw new BgngError(`IDE profile "${this.from}" not found.`);
      }
      if (source.mode !== 'beginningdb.gateway') {
        throw new BgngError(`IDE profile "${this.from}" is not a gateway connection profile.`);
      }
      if (source.gatewayConnectionId) {
        throw new BgngError(`IDE profile "${this.from}" is an org workspace profile, not a gateway connection profile.`);
      }

      const session = await loadGatewaySessionForDiscovery(source.id);
      const discovered = await discoverOrgWorkspaceProfiles({
        gatewayConnection: source,
        accessToken: session.token,
      });
      const next = mergeSyncedWorkspaceProfiles(profiles, discovered, source.id);
      writeIdeProfiles(next);

      const payload = {
        sourceProfileId: source.id,
        syncedProfileIds: discovered.map(profile => profile.id).sort(),
        profileCount: next.length,
      };
      if (this.json) {
        this.context.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
      } else {
        this.context.stdout.write(`Synced ${payload.syncedProfileIds.length} IDE profiles from ${source.id}\n`);
      }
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
}

export class IdeProfilesResolveCommand extends IdeBaseCommand {
  static paths = [['ide', 'profiles', 'resolve']];
  static usage = Command.Usage({ description: 'Resolve a BeginningDB IDE profile for runtime use' });

  profileId = Option.String({ required: true });

  async execute(): Promise<number> {
    const profile = readIdeProfiles().find(candidate => candidate.id === this.profileId);
    if (!profile) {
      this.context.stderr.write(`error: IDE profile "${this.profileId}" not found.\n`);
      return 1;
    }

    try {
      const resolved = await resolveIdeProfile(profile, {
        getDirectToken,
        async getGatewaySession(profileId) {
          return await getGatewaySession(profileId);
        },
      });

      if (this.json) {
        this.context.stdout.write(`${JSON.stringify(resolved, null, 2)}\n`);
      } else {
        this.context.stdout.write(`${resolved.id} ${resolved.mode}\n`);
      }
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
}

export class IdeProfilesRemoveCommand extends IdeBaseCommand {
  static paths = [['ide', 'profiles', 'remove']];
  static usage = Command.Usage({ description: 'Remove a BeginningDB IDE profile' });

  profileId = Option.String({ required: true });

  async execute(): Promise<number> {
    const profiles = readIdeProfiles();
    const next = profiles.filter(candidate => candidate.id !== this.profileId);
    if (next.length === profiles.length) {
      this.context.stderr.write(`error: IDE profile "${this.profileId}" not found.\n`);
      return 1;
    }

    writeIdeProfiles(next);
    return 0;
  }
}

export class IdeAuthRefreshCommand extends IdeBaseCommand {
  static paths = [['ide', 'auth', 'refresh']];
  static usage = Command.Usage({ description: 'Refresh auth material for a BeginningDB IDE profile' });

  profileId = Option.String({ required: true });
  verify = Option.Boolean('--verify', false, {
    description: 'Verify direct-mode auth against the configured BeginningDB backend',
  });

  async execute(): Promise<number> {
    const profile = readIdeProfiles().find(candidate => candidate.id === this.profileId);
    if (!profile) {
      this.context.stderr.write(`error: IDE profile "${this.profileId}" not found.\n`);
      return 1;
    }

    try {
      if (profile.mode === 'beginningdb.gateway') {
        const sessionProfileId = profile.gatewayConnectionId ?? profile.id;
        const session = await getGatewaySession(sessionProfileId);
        if (!session) {
          throw new BgngError(`Missing gateway session for IDE profile: ${sessionProfileId}`);
        }

        const refreshed = await refreshGatewaySessionAuth({
          session,
          getRefreshSecret: async () => await getGatewayRefreshSecret(sessionProfileId),
          dahRefresh,
        });

        await writeGatewaySession(sessionProfileId, refreshed.session);
        if (refreshed.secret) {
          await writeGatewayRefreshSecret(sessionProfileId, refreshed.secret);
        }
      }

      const resolved = await resolveStoredProfile(profile);
      const payload: IdeResolvedProfileWithVerification = { ...resolved };

      if (this.verify) {
        if (resolved.mode === 'beginningdb.direct') {
          const verification = await probeDirectProfile(resolved as DirectIdeProfileRecord, {
            token: resolved.auth.token,
          });
          assertSuccessfulDirectProbe(verification);
          payload.verification = verification;
        } else {
          const verification = await probeGatewayProfile(resolved as GatewayIdeProfileRecord, {
            token: resolved.auth.token,
          });
          assertSuccessfulGatewayProbe(verification);
          payload.verification = verification;
        }
      }

      if (this.json) {
        this.context.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
      } else {
        this.context.stdout.write(`Resolved IDE auth for ${resolved.id}\n`);
      }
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
}

export class IdeAuthClearCommand extends IdeBaseCommand {
  static paths = [['ide', 'auth', 'clear']];
  static usage = Command.Usage({ description: 'Clear stored auth material for a BeginningDB IDE profile' });

  profileId = Option.String({ required: true });

  async execute(): Promise<number> {
    const profile = readIdeProfiles().find(candidate => candidate.id === this.profileId);
    if (!profile) {
      this.context.stderr.write(`error: IDE profile "${this.profileId}" not found.\n`);
      return 1;
    }

    if (profile.mode === 'beginningdb.direct') {
      await deleteDirectToken(profile.id);
    } else {
      const secret = await getGatewayRefreshSecret(profile.id);
      if (secret?.strategy === 'managed-session') {
        const session = await getGatewaySession(profile.id);
        const managed = session?.strategy === 'managed-session' ? session : undefined;
        const origin = managed?.dahOrigin ?? DAH_DEFAULT_ORIGIN;
        try {
          await dahRevoke({
            origin,
            clientId: managed?.dahClientId,
            refreshToken: secret.refreshToken,
          });
        } catch {
          // revocation is best-effort; clear local state regardless
        }
      }
      await deleteGatewaySession(profile.id);
      await deleteGatewayRefreshSecret(profile.id);
    }

    if (!this.json) {
      this.context.stdout.write(`Cleared IDE auth for ${profile.id}\n`);
    }
    return 0;
  }
}

async function resolveStoredProfile(profile: IdeProfileRecord) {
  return resolveIdeProfile(profile, {
    getDirectToken,
    async getGatewaySession(profileId) {
      return await getGatewaySession(profileId);
    },
  });
}

async function loadGatewaySessionForDiscovery(profileId: string) {
  const session = await getGatewaySession(profileId);
  if (!session) {
    throw new BgngError(`Missing gateway session for IDE profile: ${profileId}`);
  }

  if (session.strategy !== 'managed-session' || !isNearExpiry(session.tokenExpiresAt, new Date())) {
    return session;
  }

  const refreshed = await refreshGatewaySessionAuth({
    session,
    getRefreshSecret: async () => await getGatewayRefreshSecret(profileId),
    dahRefresh,
  });
  await writeGatewaySession(profileId, refreshed.session);
  if (refreshed.secret) {
    await writeGatewayRefreshSecret(profileId, refreshed.secret);
  }
  return refreshed.session;
}

function mergeSyncedWorkspaceProfiles(
  existingProfiles: IdeProfileRecord[],
  discoveredProfiles: GatewayIdeProfileRecord[],
  sourceProfileId: string
): IdeProfileRecord[] {
  const profilesById = new Map(existingProfiles.map(profile => [profile.id, profile] as const));
  for (const discovered of discoveredProfiles) {
    if (discovered.id === sourceProfileId) {
      throw new BgngError(`Discovered workspace profile conflicts with source gateway profile: ${sourceProfileId}`);
    }

    const existing = profilesById.get(discovered.id);
    if (existing) {
      assertCanReplaceWithDiscoveredProfile(existing, discovered, sourceProfileId);
    }
    profilesById.set(discovered.id, discovered);
  }

  return Array.from(profilesById.values()).sort(
    (left, right) => left.label.localeCompare(right.label) || left.id.localeCompare(right.id)
  );
}

function assertCanReplaceWithDiscoveredProfile(
  existing: IdeProfileRecord,
  discovered: GatewayIdeProfileRecord,
  sourceProfileId: string
): void {
  if (existing.mode !== 'beginningdb.gateway') {
    throw new BgngError(`Refusing to overwrite non-gateway IDE profile: ${existing.id}`);
  }
  if (existing.gatewayConnectionId && existing.gatewayConnectionId !== sourceProfileId) {
    throw new BgngError(`Refusing to overwrite IDE profile synced from another gateway: ${existing.id}`);
  }
  if (!existing.gatewayConnectionId && existing.gatewayUrl !== discovered.gatewayUrl) {
    throw new BgngError(`Refusing to overwrite manually configured gateway IDE profile: ${existing.id}`);
  }
}

async function describeProfile(profile: IdeProfileRecord) {
  if (profile.mode === 'beginningdb.direct') {
    const token = await getDirectToken(profile.id);
    const diagnostics = await probeDirectProfile(profile, { token });
    return {
      id: profile.id,
      label: profile.label,
      mode: profile.mode,
      workspaceId: profile.workspaceId,
      filesystemId: profile.filesystemId,
      diagnostics,
    };
  }

  const sessionProfileId = profile.gatewayConnectionId ?? profile.id;
  const token = (await getGatewaySession(sessionProfileId))?.token;
  const diagnostics = await probeGatewayProfile(profile, { token });
  return {
    id: profile.id,
    label: profile.label,
    mode: profile.mode,
    workspaceId: profile.workspaceId,
    filesystemId: profile.filesystemId,
    diagnostics,
  };
}
