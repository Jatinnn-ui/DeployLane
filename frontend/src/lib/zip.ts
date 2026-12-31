import { zip, type Zippable } from 'fflate';

/** Directories and junk that should never be shipped in an uploaded project archive. */
const IGNORED_SEGMENTS = new Set([
  'node_modules',
  '.git',
  '.next',
  'dist',
  'build',
  '.turbo',
  '.cache',
  '__pycache__',
  '.venv',
  'venv',
  '.DS_Store',
]);

function shouldIgnore(relativePath: string): boolean {
  return relativePath
    .split('/')
    .some((segment) => IGNORED_SEGMENTS.has(segment));
}

/**
 * Zips the files a user picked from a folder (via webkitdirectory) into a single archive, entirely
 * in the browser. Heavy, regenerable directories like node_modules and .git are skipped so the
 * upload stays small and the build starts from clean source.
 *
 * @returns a File named `<folder>.zip`, or null if nothing deployable was selected
 */
export async function zipFiles(files: File[], archiveName: string): Promise<File | null> {
  const entries: Zippable = {};
  let included = 0;

  for (const file of files) {
    // webkitRelativePath looks like "myapp/src/index.ts"; strip the top folder so paths are relative.
    const full = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    const relative = full.includes('/') ? full.slice(full.indexOf('/') + 1) : full;
    if (!relative || shouldIgnore(relative)) {
      continue;
    }
    const buffer = new Uint8Array(await file.arrayBuffer());
    entries[relative] = buffer;
    included += 1;
  }

  if (included === 0) {
    return null;
  }

  const data: Uint8Array = await new Promise((resolve, reject) => {
    zip(entries, { level: 6 }, (err, out) => (err ? reject(err) : resolve(out)));
  });

  const blob = new Blob([data as unknown as BlobPart], { type: 'application/zip' });
  return new File([blob], `${archiveName}.zip`, { type: 'application/zip' });
}

/* ------------------------------------------------------------------ drag & drop folders */

interface PickedFile {
  file: File;
  path: string; // relative path within the dropped folder
}

/**
 * Reads files out of items dropped onto a drop zone, descending into folders. Returns the files
 * with their paths relative to the dropped item, plus a suggested archive name.
 */
export async function readDroppedItems(
  items: DataTransferItemList,
): Promise<{ files: PickedFile[]; rootName: string }> {
  const entries: FileSystemEntry[] = [];
  for (let i = 0; i < items.length; i++) {
    const entry = items[i].webkitGetAsEntry?.();
    if (entry) entries.push(entry);
  }

  const collected: PickedFile[] = [];
  let rootName = 'project';
  for (const entry of entries) {
    if (entry.isDirectory) {
      rootName = entry.name;
    }
    await walkEntry(entry, '', collected, entries.length === 1 && entry.isDirectory);
  }
  return { files: collected, rootName };
}

async function walkEntry(entry: FileSystemEntry, prefix: string, out: PickedFile[], root = false): Promise<void> {
  if (shouldIgnore(entry.name) && !(root && ['dist', 'build'].includes(entry.name))) return;
  if (entry.isFile) {
    const fileEntry = entry as FileSystemFileEntry;
    const file = await new Promise<File>((resolve, reject) =>
      fileEntry.file(resolve, reject),
    );
    out.push({ file, path: prefix + entry.name });
    return;
  }
  const dirEntry = entry as FileSystemDirectoryEntry;
  const reader = dirEntry.createReader();
  // readEntries returns results in batches; keep reading until it returns an empty batch.
  let batch: FileSystemEntry[];
  do {
    batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
      reader.readEntries(resolve, reject),
    );
    for (const child of batch) {
      await walkEntry(child, root ? '' : prefix + entry.name + '/', out);
    }
  } while (batch.length > 0);
}

/* ------------------------------------------------------------------ File System Access API */

/** True when the browser supports the modern directory picker (Chrome/Edge/Opera). */
export function supportsDirectoryPicker(): boolean {
  return typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}

/**
 * Opens the native "Select Folder" dialog and reads the chosen folder recursively. This is the
 * cleanest folder flow: the user picks a folder in one click, no "go inside then click Upload"
 * confusion. Returns null for an empty folder. The caller handles picker cancellation.
 */
export async function pickDirectoryAsZip(): Promise<File | null> {
  const picker = (window as unknown as {
    showDirectoryPicker: () => Promise<FileSystemDirectoryHandle>;
  }).showDirectoryPicker;

  const handle = await picker.call(window);

  const picked: PickedFile[] = [];
  await walkDirectoryHandle(handle, '', picked);
  // Paths here are already relative to the chosen folder, so do NOT strip a top segment.
  return zipPickedFiles(picked, handle.name || 'project');
}

/** Zips files whose paths are already relative to the project root (no top folder to strip). */
export async function zipPickedFiles(picked: PickedFile[], archiveName: string): Promise<File | null> {
  const entries: Zippable = {};
  let included = 0;
  for (const { file, path } of picked) {
    if (!path || shouldIgnore(path)) continue;
    entries[path] = new Uint8Array(await file.arrayBuffer());
    included += 1;
  }
  if (included === 0) return null;
  const data: Uint8Array = await new Promise((resolve, reject) => {
    zip(entries, { level: 6 }, (err, out) => (err ? reject(err) : resolve(out)));
  });
  const blob = new Blob([data as unknown as BlobPart], { type: 'application/zip' });
  return new File([blob], `${archiveName}.zip`, { type: 'application/zip' });
}

async function walkDirectoryHandle(
  dir: FileSystemDirectoryHandle,
  prefix: string,
  out: PickedFile[],
): Promise<void> {
  for await (const [childName, child] of (
    dir as unknown as {
      entries: () => AsyncIterable<[string, FileSystemFileHandle | FileSystemDirectoryHandle]>;
    }
  ).entries()) {
    const path = prefix + childName;
    if (shouldIgnore(path + '/')) continue;
    if (child.kind === 'file') {
      const file = await (child as FileSystemFileHandle).getFile();
      out.push({ file, path });
    } else {
      await walkDirectoryHandle(child as FileSystemDirectoryHandle, path + '/', out);
    }
  }
}

