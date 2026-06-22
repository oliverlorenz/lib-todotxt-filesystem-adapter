import { readFile, writeFile } from 'node:fs/promises';

import type { TodoTxtStorage } from '@oliverlorenz/lib-todotxt';

/**
 * Node.js file-system implementation of the {@link TodoTxtStorage} port defined
 * in `@oliverlorenz/lib-todotxt`.
 *
 * @remarks
 * Reads and writes a single UTF-8 encoded todo.txt file. A missing file on
 * {@link FileSystemTodoTxtStorage.read} is treated as "no document yet"
 * (returns `undefined`) rather than an error, so a first write can create it.
 */
export class FileSystemTodoTxtStorage implements TodoTxtStorage {
  /**
   * Creates a file-system storage adapter for the given path.
   *
   * @param filePath - Absolute or relative path to the todo.txt file.
   * @returns A new adapter instance.
   */
  public static createInstance(filePath: string): FileSystemTodoTxtStorage {
    return new FileSystemTodoTxtStorage(filePath);
  }

  /**
   * @param filePath - Absolute or relative path to the todo.txt file.
   */
  constructor(private readonly filePath: string) {}

  /** @inheritDoc */
  public async read(): Promise<string | undefined> {
    try {
      return await readFile(this.filePath, 'utf8');
    } catch (error) {
      if (this.isFileNotFound(error)) {
        return undefined;
      }
      throw error;
    }
  }

  /** @inheritDoc */
  public async write(content: string): Promise<void> {
    await writeFile(this.filePath, content, 'utf8');
  }

  private isFileNotFound(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code: unknown }).code === 'ENOENT'
    );
  }
}
