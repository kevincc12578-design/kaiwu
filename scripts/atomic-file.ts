import { randomUUID } from 'node:crypto';
import { closeSync, openSync, renameSync, rmSync, writeFileSync } from 'node:fs';

export function stageAtomicFile(file: string, contents: string | Uint8Array, mode?: number) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  const handle = openSync(temporary, 'wx', mode);
  try {
    try {
      writeFileSync(handle, contents);
    } finally {
      closeSync(handle);
    }
  } catch (error) {
    rmSync(temporary, { force: true });
    throw error;
  }
  return temporary;
}

export function writeAtomicFile(file: string, contents: string | Uint8Array, mode?: number) {
  const temporary = stageAtomicFile(file, contents, mode);
  try {
    renameSync(temporary, file);
  } finally {
    rmSync(temporary, { force: true });
  }
}
