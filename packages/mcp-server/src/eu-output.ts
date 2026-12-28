import { randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, rename, rm, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { KaiwuRuntimeError } from './runtime.js';

export type EuOutputFiles = Map<string, string | Buffer>;

async function replace(file: string, bytes: string | Buffer) {
  await mkdir(path.dirname(file), { recursive: true });
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temp, bytes, { flag: 'wx' });
    await rename(temp, file);
  } finally {
    await rm(temp, { force: true });
  }
}

/** Publish only the compiler's named files. Leave other files in an existing output
 * directory alone and restore replaced files if any write or the index commit fails. */
export async function publishEuOutputs(files: EuOutputFiles) {
  const previous = new Map<string, Buffer | null>();
  const rollback = async () => {
    const failures: unknown[] = [];
    for (const [file, original] of [...previous].reverse()) {
      try {
        if (original === null) await unlink(file);
        else await replace(file, original);
      } catch (error) { failures.push(error); }
    }
    if (failures.length) throw new AggregateError(failures, 'Failed to restore prior EU output files.');
  };

  try {
    for (const [file, bytes] of files) {
      const info = await lstat(file).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return null;
        throw error;
      });
      if (info && !info.isFile()) throw new KaiwuRuntimeError('INVALID_ARGUMENT', '输出目标不是普通文件。', { file });
      const original = info ? await readFile(file) : null;
      if (original?.equals(typeof bytes === 'string' ? Buffer.from(bytes) : bytes)) continue;
      await replace(file, bytes);
      previous.set(file, original);
    }
  } catch (error) {
    await rollback();
    throw error;
  }
  return rollback;
}
