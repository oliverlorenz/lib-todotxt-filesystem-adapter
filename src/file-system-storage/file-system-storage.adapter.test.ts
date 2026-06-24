import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { FileSystemTodoTxtStorage } from './file-system-storage.adapter';

import type { TodoTxtChangeListener } from '@oliverlorenz/lib-todotxt';

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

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

  describe('onChanged', () => {
    it('notifies a subscribed listener with the new content on write', async () => {
      const storage = FileSystemTodoTxtStorage.createInstance(join(dir, 'todo.txt'));
      const listener = jest.fn();
      storage.onChanged(listener);

      await storage.write('Buy milk');

      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith('Buy milk');
    });

    it('notifies all subscribed listeners on write', async () => {
      const storage = FileSystemTodoTxtStorage.createInstance(join(dir, 'todo.txt'));
      const first = jest.fn();
      const second = jest.fn();
      storage.onChanged(first);
      storage.onChanged(second);

      await storage.write('Buy milk');

      expect(first).toHaveBeenCalledWith('Buy milk');
      expect(second).toHaveBeenCalledWith('Buy milk');
    });

    it('stops notifying a listener after it unsubscribes', async () => {
      const storage = FileSystemTodoTxtStorage.createInstance(join(dir, 'todo.txt'));
      const listener = jest.fn();
      const unsubscribe = storage.onChanged(listener);

      unsubscribe();
      await storage.write('Buy milk');

      expect(listener).not.toHaveBeenCalled();
    });

    it('tolerates calling the unsubscribe function more than once', async () => {
      const storage = FileSystemTodoTxtStorage.createInstance(join(dir, 'todo.txt'));
      const listener = jest.fn();
      const unsubscribe = storage.onChanged(listener);

      unsubscribe();
      unsubscribe();
      await storage.write('Buy milk');

      expect(listener).not.toHaveBeenCalled();
    });

    it('does not throw on write when no listener is subscribed', async () => {
      const storage = FileSystemTodoTxtStorage.createInstance(join(dir, 'todo.txt'));

      await expect(storage.write('Buy milk')).resolves.toBeUndefined();
    });

    it('does not observe external changes when watching is disabled', async () => {
      const filePath = join(dir, 'todo.txt');
      const storage = FileSystemTodoTxtStorage.createInstance(filePath);
      const listener = jest.fn();
      storage.onChanged(listener);

      await writeFile(filePath, 'edited outside', 'utf8');
      await sleep(150);

      expect(listener).not.toHaveBeenCalled();
    });
  });

  describe('onChanged with external watching enabled', () => {
    const nextChange = (storage: FileSystemTodoTxtStorage): Promise<string | undefined> =>
      new Promise((resolve) => {
        const listener: TodoTxtChangeListener = (content) => {
          unsubscribe();
          resolve(content);
        };
        const unsubscribe = storage.onChanged(listener);
      });

    it('emits the new content when the file is edited externally', async () => {
      const filePath = join(dir, 'todo.txt');
      const storage = FileSystemTodoTxtStorage.createInstance(filePath, true);
      const changed = nextChange(storage);

      await writeFile(filePath, 'edited outside', 'utf8');

      await expect(changed).resolves.toBe('edited outside');
    });

    it('emits undefined when the file is removed externally', async () => {
      const filePath = join(dir, 'todo.txt');
      await writeFile(filePath, 'initial', 'utf8');
      const storage = FileSystemTodoTxtStorage.createInstance(filePath, true);
      const changed = nextChange(storage);

      await rm(filePath);

      await expect(changed).resolves.toBeUndefined();
    });

    it('does not double-fire for the adapter own writes', async () => {
      const filePath = join(dir, 'todo.txt');
      const storage = FileSystemTodoTxtStorage.createInstance(filePath, true);
      const listener = jest.fn();
      const unsubscribe = storage.onChanged(listener);

      await storage.write('Buy milk');
      await sleep(150);
      unsubscribe();

      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith('Buy milk');
    });

    it('ignores changes to sibling files in the same directory', async () => {
      const filePath = join(dir, 'todo.txt');
      const storage = FileSystemTodoTxtStorage.createInstance(filePath, true);
      const listener = jest.fn();
      const unsubscribe = storage.onChanged(listener);

      await writeFile(join(dir, 'other.txt'), 'unrelated', 'utf8');
      await sleep(150);
      unsubscribe();

      expect(listener).not.toHaveBeenCalled();
    });

    it('reuses a single watcher across multiple listeners', async () => {
      const filePath = join(dir, 'todo.txt');
      const storage = FileSystemTodoTxtStorage.createInstance(filePath, true);
      const first = jest.fn();
      const second = jest.fn();
      const unsubscribeFirst = storage.onChanged(first);
      const unsubscribeSecond = storage.onChanged(second);

      await writeFile(filePath, 'edited outside', 'utf8');
      await sleep(150);
      unsubscribeFirst();
      unsubscribeSecond();

      expect(first).toHaveBeenCalledWith('edited outside');
      expect(second).toHaveBeenCalledWith('edited outside');
    });
  });
});
