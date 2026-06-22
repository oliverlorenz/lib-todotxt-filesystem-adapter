import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { FileSystemTodoTxtStorage } from './file-system-storage.adapter';

describe('FileSystemTodoTxtStorage', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'todotxt-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('returns undefined when the file does not exist', async () => {
    const storage = FileSystemTodoTxtStorage.createInstance(join(dir, 'missing.txt'));

    await expect(storage.read()).resolves.toBeUndefined();
  });

  it('writes then reads back the content', async () => {
    const storage = FileSystemTodoTxtStorage.createInstance(join(dir, 'todo.txt'));

    await storage.write('Call Mom');

    await expect(storage.read()).resolves.toBe('Call Mom');
  });

  it('replaces existing content on a subsequent write', async () => {
    const storage = FileSystemTodoTxtStorage.createInstance(join(dir, 'todo.txt'));

    await storage.write('Call Mom');
    await storage.write('Pay bills');

    await expect(storage.read()).resolves.toBe('Pay bills');
  });

  it('rethrows errors that are not "file not found"', async () => {
    const storage = FileSystemTodoTxtStorage.createInstance(dir);

    await expect(storage.read()).rejects.toThrow();
  });
});
