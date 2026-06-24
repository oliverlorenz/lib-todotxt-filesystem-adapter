import { watch } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { basename, dirname } from 'node:path';

import type { FSWatcher } from 'node:fs';
import type { TodoTxtChangeListener, TodoTxtStorage, Unsubscribe } from '@oliverlorenz/lib-todotxt';

/**
 * Node.js file-system implementation of the {@link TodoTxtStorage} port defined
 * in `@oliverlorenz/lib-todotxt`.
 *
 * @remarks
 * Reads and writes a single UTF-8 encoded todo.txt file. A missing file on
 * {@link FileSystemTodoTxtStorage.read} is treated as "no document yet"
 * (returns `undefined`) rather than an error, so a first write can create it.
 *
 * {@link FileSystemTodoTxtStorage.onChanged} always fires for writes made
 * through this adapter. External edits to the file on disk are only observed
 * when `watchExternalChanges` is enabled via the constructor; watching is opt-in
 * because it keeps an `fs.watch` handle open for as long as listeners exist.
 */
export class FileSystemTodoTxtStorage implements TodoTxtStorage {
  /**
   * Creates a file-system storage adapter for the given path.
   *
   * @param filePath - Absolute or relative path to the todo.txt file.
   * @param watchExternalChanges - When `true`, external edits to the file are
   *   surfaced through {@link FileSystemTodoTxtStorage.onChanged}. Defaults to
   *   `false`.
   * @returns A new adapter instance.
   */
  public static createInstance(
    filePath: string,
    watchExternalChanges = false,
  ): FileSystemTodoTxtStorage {
    return new FileSystemTodoTxtStorage(filePath, watchExternalChanges);
  }

  /**
   * @param filePath - Absolute or relative path to the todo.txt file.
   * @param watchExternalChanges - Enables `fs.watch`-based external change
   *   detection.
   */
  constructor(
    private readonly filePath: string,
    private readonly watchExternalChanges: boolean = false,
  ) {}

  private readonly listeners = new Set<TodoTxtChangeListener>();
  private watcher?: FSWatcher;
  private hasEmitted = false;
  private lastEmitted: string | undefined;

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
    this.emit(content);
  }

  /** @inheritDoc */
  public onChanged(listener: TodoTxtChangeListener): Unsubscribe {
    this.listeners.add(listener);
    if (this.watchExternalChanges) {
      this.startWatching();
    }
    return (): void => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) {
        this.stopWatching();
      }
    };
  }

  private emit(content: string | undefined): void {
    this.hasEmitted = true;
    this.lastEmitted = content;
    for (const listener of this.listeners) {
      listener(content);
    }
  }

  private startWatching(): void {
    if (this.watcher !== undefined) {
      return;
    }
    const fileName = basename(this.filePath);
    this.watcher = watch(dirname(this.filePath), (_eventType, changedName) => {
      if (changedName !== null && changedName !== fileName) {
        return;
      }
      void this.emitExternalChange();
    });
  }

  private stopWatching(): void {
    if (this.watcher === undefined) {
      return;
    }
    this.watcher.close();
    this.watcher = undefined;
  }

  private async emitExternalChange(): Promise<void> {
    let content: string | undefined;
    try {
      content = await this.read();
    } catch {
      return;
    }
    if (this.hasEmitted && content === this.lastEmitted) {
      return;
    }
    this.emit(content);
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
