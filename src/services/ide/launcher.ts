import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export async function openStockVsCode(input: {
  appPath: string;
  workspaceOrUri: string;
  exec?: (file: string, args: string[]) => Promise<unknown>;
}): Promise<void> {
  const exec = input.exec ?? ((file: string, args: string[]) => execFileAsync(file, args));
  await exec('open', ['-a', input.appPath, '--args', input.workspaceOrUri]);
}
