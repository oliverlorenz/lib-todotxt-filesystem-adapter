# lib-todotxt-filesystem-adapter

A Node.js file-system adapter that implements the `TodoTxtStorage` driven port
of [`@oliverlorenz/lib-todotxt`](https://github.com/oliverlorenz/lib-todotxt).
It reads and writes a single UTF-8 todo.txt file, keeping the parsing core free
of any I/O concerns.

## Installation

This package is published to the GitHub npm registry. Add a `.npmrc` that points
the `@oliverlorenz` scope at GitHub Packages:

```text
@oliverlorenz:registry=https://npm.pkg.github.com
```

Then install the adapter alongside the core library (the core is a peer
dependency):

```bash
npm install @oliverlorenz/lib-todotxt-filesystem-adapter @oliverlorenz/lib-todotxt
```

## Usage

`FileSystemTodoTxtStorage` plugs into `TodoTxtService` from the core library as
the persistence backend:

```ts
import { TodoTxtService } from '@oliverlorenz/lib-todotxt';
import { FileSystemTodoTxtStorage } from '@oliverlorenz/lib-todotxt-filesystem-adapter';

const service = TodoTxtService.createInstance(
  FileSystemTodoTxtStorage.createInstance('./todo.txt'),
);

const list = await service.load(); // TaskList | undefined (undefined if no document yet)
const guaranteed = await service.loadOrFail(); // TaskList, throws if no document

await service.save(guaranteed.active());
```

You can also use the adapter directly against the raw `read()` / `write()` port:

```ts
import { FileSystemTodoTxtStorage } from '@oliverlorenz/lib-todotxt-filesystem-adapter';

const storage = FileSystemTodoTxtStorage.createInstance('./todo.txt');

await storage.read(); // string | undefined — undefined when the file does not exist yet
await storage.write('Call Mom @phone\nx 2011-03-03 Pay bills');
```

### Reacting to changes

`onChanged(listener)` notifies you when the document changes and returns an
`Unsubscribe` function. Writes through the adapter always notify. External edits
to the file on disk are only observed when watching is enabled via the second
constructor argument (`watchExternalChanges`, default `false`) — watching is
opt-in because it keeps an `fs.watch` handle open while listeners are subscribed.

```ts
import { FileSystemTodoTxtStorage } from '@oliverlorenz/lib-todotxt-filesystem-adapter';
import type { TodoTxtChangeListener } from '@oliverlorenz/lib-todotxt';

// Pass `true` to also surface external edits to the file.
const storage = FileSystemTodoTxtStorage.createInstance('./todo.txt', true);

const listener: TodoTxtChangeListener = (content) => {
  // content is the new file content, or undefined if the file was removed
  console.log('todo.txt changed:', content);
};

const unsubscribe = storage.onChanged(listener);

await storage.write('Call Mom @phone'); // listener fires with 'Call Mom @phone'

unsubscribe(); // stop listening; the watcher is closed once the last listener leaves
```

### Behaviour

- `read()` returns the file content as a UTF-8 string, or `undefined` when the
  file does not exist yet, so a first `write()` can create it.
- `write(content)` writes the full content as UTF-8, replacing any existing
  content, then notifies `onChanged` listeners.
- `onChanged(listener)` fires on every write through the adapter and — when
  `watchExternalChanges` is enabled — on external edits and deletions
  (deletion is reported as `undefined`). The watcher starts on the first
  subscription and is torn down when the last listener unsubscribes; an
  adapter's own writes are not double-reported.
- Errors other than "file not found" (`ENOENT`) are re-thrown unchanged.

## Architecture

This package is one adapter in the hexagonal (ports & adapters) architecture of
`@oliverlorenz/lib-todotxt`:

```text
core (domain + parser)   ── depends on ──▶   TodoTxtStorage (port)
                                                      ▲
                                          implemented by adapters
                                          (in-memory, file system, …)
```

The core defines the `TodoTxtStorage` port; this package provides the file-system
implementation. To add another backend (e.g. WebDAV), implement `TodoTxtStorage`
and pass it to `TodoTxtService.createInstance(...)`.
