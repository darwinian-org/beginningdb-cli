import { createCli } from '../../../src/cli.js';

export async function runBgng(args: string[], env: Record<string, string | undefined> = {}) {
  const previous = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(env)) {
    previous.set(key, process.env[key]);
    if (typeof value === 'undefined') {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }

  const stdout = capture();
  const stderr = capture();

  try {
    const exitCode = await createCli().run(args, { stdout, stderr });
    return {
      exitCode,
      stdout: stdout.toString(),
      stderr: stderr.toString(),
    };
  } finally {
    for (const [key, value] of previous.entries()) {
      if (typeof value === 'undefined') {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

function capture() {
  let value = '';
  return {
    write(chunk: string | Uint8Array) {
      value += typeof chunk === 'string' ? chunk : new TextDecoder().decode(chunk);
      return true;
    },
    toString() {
      return value;
    },
  };
}
