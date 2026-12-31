import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Box,
  ChevronDown,
  ClipboardPaste,
  Folder,
  GitBranch,
  Layers,
  Lock,
  Plus,
  SquareTerminal,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { useImportProject } from "@/api/projects";
import { GithubIcon } from "@/components/icons/GithubIcon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, InlineNotice, Spinner } from "@/components/ui/feedback";
import { Field, Input, Select, Switch, Textarea } from "@/components/ui/form";
import { MetalButton } from "@/components/ui/MetalButton";
import { useToast } from "@/components/ui/toast";
import type { DetectionResult, RepositorySummary, Workspace } from "@/types/api";

interface VariableDraft {
  id: number;
  key: string;
  value: string;
}

export function ConfigureProjectStep({
  repository,
  branch,
  branches,
  detection,
  detecting,
  detectionError,
  workspace,
  onBack,
  onBranchChange,
  onRetryDetection,
}: {
  repository: RepositorySummary;
  branch: string;
  branches: string[];
  detection: DetectionResult | null;
  detecting: boolean;
  detectionError: unknown;
  workspace?: Workspace;
  onBack: () => void;
  onBranchChange: (branch: string) => void;
  onRetryDetection: () => void;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const importProject = useImportProject();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const [name, setName] = useState(repository.name);
  const [rootDirectory, setRootDirectory] = useState("");
  const [installCommand, setInstallCommand] = useState("");
  const [buildCommand, setBuildCommand] = useState("");
  const [startCommand, setStartCommand] = useState("");
  const [port, setPort] = useState<string>("");
  const [healthCheckPath, setHealthCheckPath] = useState("/");
  const [autoDeploy, setAutoDeploy] = useState(false);
  const [variables, setVariables] = useState<VariableDraft[]>([]);
  const [bulkText, setBulkText] = useState("");
  const [pasteOpen, setPasteOpen] = useState(false);

  // Clear the previous branch's defaults while the new branch is being checked.
  useEffect(() => {
    setInstallCommand(detection?.installCommand ?? "");
    setBuildCommand(detection?.buildCommand ?? "");
    setStartCommand(detection?.startCommand ?? "");
    setPort(detection ? String(detection.port) : "");
  }, [detection]);

  const portNumber = Number(port);
  const portValid = Number.isInteger(portNumber) && portNumber >= 1 && portNumber <= 65535;
  const parsedVariables = useMemo(() => parseBulk(bulkText), [bulkText]);

  const submit = () => {
    const allVariables = [
      ...variables.filter((variable) => variable.key.trim() && variable.value.trim()),
      ...parsedVariables,
    ];

    importProject.mutate(
      {
        workspaceId: workspace?.id ?? null,
        repositoryOwner: repository.owner,
        repositoryName: repository.name,
        branch,
        name: name.trim() || repository.name,
        framework: detection?.framework ?? null,
        autoDeployEnabled: autoDeploy,
        buildConfig: {
          rootDirectory: rootDirectory.trim() || null,
          installCommand: installCommand.trim() || null,
          buildCommand: buildCommand.trim() || null,
          startCommand: startCommand.trim() || null,
          port: portNumber,
          healthCheckPath: healthCheckPath.trim() || "/",
        },
        environmentVariables: allVariables.map(({ key, value }) => ({
          key,
          value,
        })),
      },
      {
        onSuccess: (project) => {
          toast.success(`${project.name} imported`, "Deploy it whenever you are ready.");
          navigate(`/projects/${project.id}`);
        },
        onError: (error) => toast.error("Import failed", error),
      },
    );
  };

  return (
    <div className="import-page configure-page">
      <button type="button" onClick={onBack} className="import-back">
        <ArrowLeft size={15} aria-hidden="true" /> Repositories
      </button>
      <div className="import-head">
        <h1>
          Configure project<span>.</span>
        </h1>
        <a
          className="config-source"
          href={repository.htmlUrl || `https://github.com/${repository.fullName}`}
          target="_blank"
          rel="noreferrer"
        >
          <GithubIcon className="size-4" aria-hidden="true" />
          <span>{repository.fullName}</span>
          {repository.isPrivate && <Lock size={14} aria-label="Private" />}
          <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </div>

      <div className="import-grid config-grid">
        <Card className="config-fields">
          <section aria-labelledby="project-settings">
            <h2 id="project-settings">
              <Box /> Project settings
            </h2>
            <div className="config-pairs">
              <Field label="Project name" htmlFor="name">
                <Input
                  id="name"
                  value={name}
                  placeholder={repository.name}
                  onChange={(event) => setName(event.target.value)}
                />
              </Field>
              <Field label="Branch" htmlFor="configure-branch">
                <div className="config-with-icon">
                  <GitBranch aria-hidden="true" />
                  <Select
                    id="configure-branch"
                    value={branch}
                    onChange={(event) => onBranchChange(event.target.value)}
                  >
                    {branches.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </Select>
                </div>
              </Field>
              <Field
                label="Root directory"
                htmlFor="rootDirectory"
                hint="Leave blank to use the repository root."
              >
                <div className="config-with-icon">
                  <Folder aria-hidden="true" />
                  <Input
                    id="rootDirectory"
                    value={rootDirectory}
                    onChange={(event) => setRootDirectory(event.target.value)}
                    spellCheck={false}
                    placeholder="./"
                  />
                </div>
              </Field>
              <Field
                label="Port"
                htmlFor="port"
                hint="Port inside the container."
                error={!detecting && !portValid ? "Enter a port from 1 to 65535." : null}
              >
                <Input
                  id="port"
                  type="number"
                  min={1}
                  max={65535}
                  value={port}
                  disabled={detecting}
                  aria-invalid={!detecting && !portValid}
                  onChange={(event) => setPort(event.target.value)}
                />
              </Field>
            </div>
          </section>

          <section aria-labelledby="build-settings">
            <h2 id="build-settings">
              <SquareTerminal /> Build settings
            </h2>
            <div className="config-pairs config-commands">
              <Field label="Install command" htmlFor="installCommand">
                <Input
                  id="installCommand"
                  value={installCommand}
                  disabled={detecting}
                  onChange={(event) => setInstallCommand(event.target.value)}
                  spellCheck={false}
                  placeholder={detection?.installCommand || "Optional"}
                />
              </Field>
              <Field label="Build command" htmlFor="buildCommand">
                <Input
                  id="buildCommand"
                  value={buildCommand}
                  disabled={detecting}
                  onChange={(event) => setBuildCommand(event.target.value)}
                  spellCheck={false}
                  placeholder={detection?.buildCommand || "Optional"}
                />
              </Field>
              <Field
                label="Start command"
                htmlFor="startCommand"
                hint="Leave blank for static sites."
              >
                <Input
                  id="startCommand"
                  value={startCommand}
                  disabled={detecting}
                  onChange={(event) => setStartCommand(event.target.value)}
                  spellCheck={false}
                  placeholder={detection?.startCommand || "Optional"}
                />
              </Field>
              <Field label="Health check path" htmlFor="healthCheckPath">
                <Input
                  id="healthCheckPath"
                  value={healthCheckPath}
                  onChange={(event) => setHealthCheckPath(event.target.value)}
                  spellCheck={false}
                  placeholder="/"
                />
              </Field>
            </div>
          </section>

          <section aria-labelledby="environment-settings">
            <div className="config-env-header">
              <div>
                <h2 id="environment-settings">
                  <Lock /> Environment variables
                </h2>
                <p className="config-note">Optional. Values are encrypted before storage.</p>
              </div>
              <div className="config-tools">
                <Button
                  size="sm"
                  onClick={() =>
                    setVariables((current) => [...current, { id: Date.now(), key: "", value: "" }])
                  }
                >
                  <Plus size={15} aria-hidden="true" /> Add variable
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-expanded={pasteOpen}
                  aria-controls="env-block"
                  onClick={() => setPasteOpen(!pasteOpen)}
                >
                  <ClipboardPaste size={15} aria-hidden="true" />
                  {pasteOpen
                    ? "Hide .env"
                    : parsedVariables.length
                      ? `Edit .env (${parsedVariables.length})`
                      : "Paste .env"}
                </Button>
              </div>
            </div>
            {variables.map((variable, index) => (
              <div key={variable.id} className="config-variable">
                <Field label={index === 0 ? "Name" : undefined} htmlFor={`key-${variable.id}`}>
                  <Input
                    id={`key-${variable.id}`}
                    value={variable.key}
                    onChange={(event) =>
                      setVariables((current) =>
                        current.map((item) =>
                          item.id === variable.id ? { ...item, key: event.target.value } : item,
                        ),
                      )
                    }
                    autoFocus
                    placeholder="DATABASE_URL"
                    spellCheck={false}
                    aria-label="Variable name"
                  />
                </Field>
                <Field label={index === 0 ? "Value" : undefined} htmlFor={`value-${variable.id}`}>
                  <Input
                    type="password"
                    autoComplete="new-password"
                    id={`value-${variable.id}`}
                    value={variable.value}
                    onChange={(event) =>
                      setVariables((current) =>
                        current.map((item) =>
                          item.id === variable.id ? { ...item, value: event.target.value } : item,
                        ),
                      )
                    }
                    placeholder="Value"
                    aria-label="Variable value"
                  />
                </Field>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() =>
                    setVariables((current) => current.filter((item) => item.id !== variable.id))
                  }
                  aria-label="Remove variable"
                >
                  <Trash2 size={15} />
                </Button>
              </div>
            ))}
            <div id="env-block" hidden={!pasteOpen}>
              {pasteOpen && (
                <Field
                  label="Paste a .env block"
                  htmlFor="bulk"
                  hint={
                    parsedVariables.length
                      ? `${parsedVariables.length} variable${parsedVariables.length === 1 ? "" : "s"} will be created`
                      : "Enter one KEY=value pair per line."
                  }
                >
                  <Textarea
                    autoFocus
                    id="bulk"
                    value={bulkText}
                    onChange={(event) => setBulkText(event.target.value)}
                    rows={4}
                    spellCheck={false}
                    placeholder={"DATABASE_URL=postgres://...\nJWT_SECRET=..."}
                  />
                </Field>
              )}
            </div>
          </section>
        </Card>

        <aside className="import-setup config-summary" aria-label="Import summary">
          <div className="setup-banner" data-source="build">
            <h2>Import summary</h2>
            <span>
              <Layers size={15} />
              {workspace?.name ?? "Personal workspace"}
            </span>
          </div>
          <div className="setup-body">
            <div aria-live="polite" aria-busy={detecting}>
              {detecting ? (
                <p className="flex items-center gap-2">
                  <Spinner className="shrink-0" />
                  Checking {branch} for build settings…
                </p>
              ) : detectionError ? (
                <ErrorState error={detectionError} onRetry={onRetryDetection} />
              ) : detection ? (
                <DetectedStack detection={detection} />
              ) : null}
            </div>
            <div className="config-auto">
              <Switch
                id="autoDeploy"
                checked={autoDeploy}
                onCheckedChange={setAutoDeploy}
                label="Deploy automatically on push"
                description="Requires a GitHub webhook."
              />
            </div>
            <MetalButton
              onClick={submit}
              loading={importProject.isPending}
              disabled={detecting || !portValid}
            >
              Import project <ArrowRight size={16} />
            </MetalButton>
          </div>
        </aside>
      </div>
    </div>
  );
}

const stackLabels: Record<string, string> = {
  NEXTJS: "Next.js",
  REACT_VITE: "React + Vite",
  VITE: "Vite",
  CREATE_REACT_APP: "Create React App",
  VUE: "Vue",
  SVELTE_KIT: "SvelteKit",
  ASTRO: "Astro",
  NESTJS: "NestJS",
  EXPRESS: "Express",
  NODE: "Node.js",
  JAVA: "Java",
  SPRING_BOOT_MAVEN: "Spring Boot (Maven)",
  SPRING_BOOT_GRADLE: "Spring Boot (Gradle)",
  FASTAPI: "FastAPI",
  FLASK: "Flask",
  DJANGO: "Django",
  PYTHON: "Python",
  STATIC: "Static",
  DOCKER: "Docker",
  UNKNOWN: "Unknown",
};

function DetectedStack({ detection }: { detection: DetectionResult }) {
  const { framework, runtime, packageManager, dockerfilePath, evidence, warnings } = detection;
  const confidence = Math.round(detection.confidence * 100);
  const confidenceBadge = (
    <Badge tone={confidence >= 80 ? "success" : confidence >= 60 ? "warning" : "danger"}>
      {confidence}% confidence
    </Badge>
  );

  return (
    <div className="detected-stack">
      <dl>
        <div>
          <dt>Framework</dt>
          <dd>{stackLabels[framework] ?? framework.replace(/_/g, " ")}</dd>
        </div>
        <div>
          <dt>Runtime</dt>
          <dd>{stackLabels[runtime] ?? runtime}</dd>
        </div>
        {packageManager !== "NONE" && (
          <div>
            <dt>Package manager</dt>
            <dd>{packageManager.toLowerCase()}</dd>
          </div>
        )}
        {dockerfilePath && (
          <div>
            <dt>Dockerfile</dt>
            <dd>{dockerfilePath}</dd>
          </div>
        )}
      </dl>
      {evidence.length ? (
        <details>
          <summary>
            Detection details {confidenceBadge}
            <ChevronDown size={15} aria-hidden="true" />
          </summary>
          <ul>
            {evidence.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </details>
      ) : (
        <div className="config-confidence">Detection {confidenceBadge}</div>
      )}
      {warnings.map((warning, index) => (
        <InlineNotice key={index} tone="warning">
          <span className="flex items-start gap-2">
            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {warning}
          </span>
        </InlineNotice>
      ))}
    </div>
  );
}

/** Mirrors the backend's tolerant .env parsing so the preview count matches what will be created. */
function parseBulk(text: string): { key: string; value: string }[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => (line.startsWith("export ") ? line.slice(7).trim() : line))
    .map((line) => {
      const separator = line.indexOf("=");
      if (separator <= 0) return null;
      const key = line.slice(0, separator).trim();
      let value = line.slice(separator + 1).trim();
      if (
        value.length >= 2 &&
        ((value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'")))
      ) {
        value = value.slice(1, -1);
      }
      return /^[A-Za-z_][A-Za-z0-9_]*$/.test(key) ? { key, value } : null;
    })
    .filter((entry): entry is { key: string; value: string } => entry !== null);
}
