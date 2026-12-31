import { ArrowRight } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUploadProject } from '@/api/projects';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/form';
import { MetalButton } from '@/components/ui/MetalButton';
import { useToast } from '@/components/ui/toast';
import { formatBytes } from '@/lib/utils';
import {
  pickDirectoryAsZip,
  readDroppedItems,
  supportsDirectoryPicker,
  zipFiles,
  zipPickedFiles,
} from '@/lib/zip';
import type { Workspace } from '@/types/api';
import './upload-project.css';

const maxArchiveBytes = 100 * 1024 * 1024;

export function UploadDeploySection({ workspace }: { workspace?: Workspace }) {
  const navigate = useNavigate();
  const toast = useToast();
  const upload = useUploadProject();
  const inputRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [customName, setCustomName] = useState<string | null>(null);
  const [rootDirectory, setRootDirectory] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [zipping, setZipping] = useState(false);
  const [error, setError] = useState('');
  const name = customName ?? file?.name.replace(/\.zip$/i, '') ?? '';
  const busy = zipping || upload.isPending;

  const selectArchive = (archive: File) => {
    if (!archive.name.toLowerCase().endsWith('.zip')) {
      setError('Choose a ZIP file or select a project folder.');
    } else if (!archive.size) {
      setError('This ZIP file is empty. Choose another file.');
    } else if (archive.size > maxArchiveBytes) {
      setError('This archive exceeds 100 MB. Remove large files and try again.');
    } else {
      setFile(archive);
      setError('');
      return;
    }
    setFile(null);
  };

  const prepareFolder = async (getArchive: () => Promise<File | null>) => {
    setZipping(true);
    setError('');
    try {
      const archive = await getArchive();
      if (archive) selectArchive(archive);
      else {
        setFile(null);
        setError('No project files found. Choose another folder.');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setFile(null);
      setError('Could not read these files. Choose another folder or upload a ZIP file.');
    } finally {
      setZipping(false);
    }
  };

  const chooseFolder = () => {
    if (supportsDirectoryPicker()) void prepareFolder(pickDirectoryAsZip);
    else folderRef.current?.click();
  };

  const pickFolder = (files: File[]) => {
    if (!files.length) return;
    const folder = files[0].webkitRelativePath.split('/')[0] || 'project';
    void prepareFolder(() => zipFiles(files, folder));
  };

  const handleDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragOver(false);
    if (busy) return;
    const { items, files } = event.dataTransfer;
    const first = items?.[0]?.webkitGetAsEntry?.();
    const singleZip = items?.length === 1 && files[0]?.name.toLowerCase().endsWith('.zip');
    if (!first || (first.isFile && singleZip)) {
      if (files[0]) selectArchive(files[0]);
      return;
    }
    void prepareFolder(async () => {
      const dropped = await readDroppedItems(items);
      return zipPickedFiles(dropped.files, dropped.rootName);
    });
  };

  const submit = () => {
    if (!file || busy || error) return;
    upload.mutate(
      {
        file,
        name: name.trim() || undefined,
        rootDirectory: rootDirectory.trim() || undefined,
        workspaceId: workspace?.id,
      },
      {
        onSuccess: (project) => {
          toast.success(`${project.name} created`, 'Deploy it whenever you are ready.');
          navigate(`/projects/${project.id}`);
        },
        onError: (error) => toast.error('Upload failed', error),
      },
    );
  };

  return (
    <div className="import-grid upload-grid">
      <Card className="upload-source">
        <div className="upload-heading">
          <h2>Source files</h2>
          <span>Up to {formatBytes(maxArchiveBytes)}</span>
        </div>
        <input
          ref={inputRef}
          id="upload-zip"
          type="file"
          accept=".zip,application/zip"
          hidden
          disabled={busy}
          onChange={(event) => {
            const archive = event.target.files?.[0];
            event.target.value = '';
            if (archive) selectArchive(archive);
          }}
        />
        <input
          ref={(el) => {
            folderRef.current = el;
            el?.setAttribute('webkitdirectory', '');
          }}
          type="file"
          hidden
          multiple
          disabled={busy}
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = '';
            pickFolder(files);
          }}
        />
        <div
          className="upload-drop"
          data-dragging={dragOver}
          onDragOver={(event) => {
            event.preventDefault();
            if (!busy) setDragOver(true);
          }}
          onDragLeave={(event) => {
            if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) {
              setDragOver(false);
            }
          }}
          onDrop={handleDrop}
        >
          <label className="upload-target" htmlFor="upload-zip" aria-label="Choose a ZIP file">
            <span className="upload-folder" aria-hidden="true" />
          </label>
          <div role="status" className="upload-status">
            <h3>
              {dragOver
                ? 'Drop to select'
                : zipping
                  ? 'Preparing your project…'
                  : file?.name ?? 'Drop a folder or ZIP file here'}
            </h3>
            <p>
              {zipping
                ? 'Packaging files in your browser.'
                : file
                  ? `${formatBytes(file.size, 1)} · ${upload.isPending ? 'Uploading…' : 'Ready to upload'}`
                  : 'DeployLane detects your framework or uses your Dockerfile.'}
            </p>
          </div>
          <div className="upload-actions">
            {file ? (
              <>
                <Button disabled={busy} onClick={() => inputRef.current?.click()}>Replace ZIP</Button>
                <Button variant="ghost" disabled={busy} onClick={() => setFile(null)}>Remove file</Button>
              </>
            ) : (
              <>
                <Button disabled={busy} onClick={chooseFolder}>Choose folder</Button>
                <Button disabled={busy} onClick={() => inputRef.current?.click()}>Choose ZIP</Button>
              </>
            )}
          </div>
        </div>
        {error && <p className="upload-error" role="alert">{error}</p>}
        <p className="upload-help">
          Folder uploads skip node_modules and .git. Remove .env files and other secrets before uploading.
        </p>
      </Card>
      <aside className="import-setup" aria-label="Project setup">
        <div className="setup-banner" data-source="upload">
          <h2>Project setup</h2>
          <span>{workspace?.name ?? 'Personal workspace'}</span>
        </div>
        <div className="setup-body">
          <Field label="Project name" htmlFor="upload-name">
            <Input
              id="upload-name"
              value={name}
              disabled={upload.isPending}
              onChange={(event) => setCustomName(event.target.value)}
              placeholder="my-app"
            />
          </Field>
          <Field
            label="Root directory"
            htmlFor="upload-root"
            hint="Leave blank for auto-detection. For multiple apps, enter a folder such as apps/web."
          >
            <Input
              id="upload-root"
              value={rootDirectory}
              disabled={upload.isPending}
              onChange={(event) => setRootDirectory(event.target.value)}
              spellCheck={false}
              placeholder="apps/web"
            />
          </Field>
          <MetalButton
            onClick={submit}
            disabled={!file || zipping || !!error}
            loading={upload.isPending}
          >
            {upload.isPending ? 'Creating project…' : 'Create project'}
            {!upload.isPending && <ArrowRight size={16} aria-hidden="true" />}
          </MetalButton>
        </div>
      </aside>
    </div>
  );
}
