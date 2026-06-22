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

### Behaviour

- `read()` returns the file content as a UTF-8 string, or `undefined` when the
  file does not exist yet, so a first `write()` can create it.
- `write(content)` writes the full content as UTF-8, replacing any existing
  content.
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
