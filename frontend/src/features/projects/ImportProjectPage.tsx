import { GithubIcon } from "@/components/icons/GithubIcon";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Lock,
  Search,
  Upload,
  Layers,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useBranches, useDetectFramework, useRepositories } from "@/api/github";
import { ConfigureProjectStep } from "./ConfigureProjectStep";
import { useConnectGithub } from "@/api/platform";
import { useWorkspaceScope } from "@/features/workspace/useWorkspaceScope";
import { ApiError } from "@/lib/api-client";
import { UploadDeploySection } from "@/features/projects/UploadDeploySection";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import {
  EmptyState,
  ErrorState,
  InlineNotice,
  Skeleton,
} from "@/components/ui/feedback";
import { Field, Input, Select } from "@/components/ui/form";
import { MetalButton } from "@/components/ui/MetalButton";
import "./import-project.css";
import { relativeTime } from "@/lib/utils";
import type { DetectionResult, RepositorySummary } from "@/types/api";

type Step = "repository" | "configure";

/**
 * Repository import: pick a repository, pick a branch, confirm what DeployLane detected, add variables.
 *
 * Detection runs against the real branch through the GitHub API before anything is created, and every field
 * it fills in stays editable. The confidence and the evidence are shown rather than hidden, because a user
 * should be able to tell the difference between "we know" and "we guessed".
 */
export function ImportProjectPage() {
  const [step, setStep] = useState<Step>("repository");
  const [sourceMode, setSourceMode] = useState<"github" | "upload">("github");
  const setup = useRef<HTMLElement>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [repository, setRepository] = useState<RepositorySummary | null>(null);
  const [branch, setBranch] = useState<string>("");
  const [detection, setDetection] = useState<DetectionResult | null>(null);

  const { current: workspace, scope } = useWorkspaceScope();
  const {
    data: repositories,
    isLoading,
    error,
    refetch,
    isPlaceholderData,
  } = useRepositories(debouncedSearch, page);
  const connectGithub = useConnectGithub();
  const githubDisconnected =
    error instanceof ApiError && error.isGithubDisconnected;
  const { data: branches, isLoading: branchesLoading } = useBranches(
    repository?.owner,
    repository?.name,
  );
  const detect = useDetectFramework();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const selectRepository = (candidate: RepositorySummary) => {
    if (matchMedia("(max-width: 64rem)").matches) {
      setup.current?.focus({ preventScroll: true });
      setup.current?.scrollIntoView({ block: "center" });
    }
    setRepository(candidate);
    setBranch(candidate.defaultBranch);
    setDetection(null);
  };

  const runDetection = (targetBranch: string) => {
    if (!repository) return;
    detect.mutate(
      { owner: repository.owner, repo: repository.name, ref: targetBranch },
      { onSuccess: setDetection },
    );
  };

  const proceed = () => {
    if (!repository || !branch) return;
    setStep("configure");
    runDetection(branch);
  };

  if (step === "configure" && repository) {
    return (
      <ConfigureProjectStep
        repository={repository}
        branch={branch}
        branches={
          branches?.length
            ? branches.map((item) => item.name)
            : [repository.defaultBranch]
        }
        detection={detection}
        detecting={detect.isPending}
        detectionError={detect.error}
        workspace={workspace}
        onBack={() => setStep("repository")}
        onBranchChange={(next) => {
          setBranch(next);
          setDetection(null);
          runDetection(next);
        }}
        onRetryDetection={() => runDetection(branch)}
      />
    );
  }

  return (
    <div className="import-page">
      <Link to={"/dashboard" + scope} className="import-back">
        <ArrowLeft size={15} /> Overview
      </Link>
      <div className="import-head">
        <h1>
          {sourceMode === "github" ? "Import repository" : "Upload project"}
          <span>.</span>
        </h1>
        <div className="source-switch" role="group" aria-label="Project source">
          <button
            type="button"
            aria-pressed={sourceMode === "github"}
            onClick={() => setSourceMode("github")}
          >
            <GithubIcon className="size-4" /> GitHub
          </button>
          <button
            type="button"
            aria-pressed={sourceMode === "upload"}
            onClick={() => setSourceMode("upload")}
          >
            <Upload size={16} /> Upload files
          </button>
        </div>
      </div>
      {sourceMode === "upload" ? (
        <UploadDeploySection workspace={workspace} />
      ) : (
        <div className="import-grid">
          <Card>
            <div className="repo-head">
              <GithubIcon className="size-5" />
              <h2>Repositories</h2>
              {repositories && <span>{repositories.total}</span>}
            </div>
            <CardBody className="space-y-4 pt-0">
              <div className="relative">
                <Search
                  className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-content-muted"
                  aria-hidden="true"
                />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search repositories..."
                  className="pl-9"
                  aria-label="Search repositories"
                />
              </div>

              {isLoading ? (
                <div className="space-y-2">
                  {Array.from({ length: 5 }).map((_, index) => (
                    <Skeleton key={index} className="h-14 w-full" />
                  ))}
                </div>
              ) : githubDisconnected ? (
                <div className="flex flex-col items-center gap-3 rounded-lg border border-border-subtle bg-canvas px-6 py-10 text-center">
                  <GithubIcon
                    className="h-8 w-8 text-content-muted"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-[14px] font-semibold text-content-primary">
                      Connect GitHub to import a repository
                    </p>
                    <p className="mx-auto mt-1 max-w-sm text-[12.5px] leading-relaxed text-content-muted">
                      You signed in without GitHub. Connect it once and
                      DeployLane can read your repositories to build and deploy
                      them.
                    </p>
                  </div>
                  <MetalButton
                    loading={connectGithub.isPending}
                    onClick={() => connectGithub.mutate("/projects/import")}
                  >
                    <GithubIcon className="h-4 w-4" aria-hidden="true" />
                    Connect GitHub
                  </MetalButton>
                </div>
              ) : error ? (
                <ErrorState error={error} onRetry={() => void refetch()} />
              ) : !repositories || repositories.repositories.length === 0 ? (
                <EmptyState
                  icon={GithubIcon}
                  title={
                    debouncedSearch
                      ? "No repositories match that search"
                      : "No repositories found"
                  }
                  description={
                    debouncedSearch
                      ? "Try a different term. Search covers the repository name, description and language."
                      : "DeployLane can only see repositories your GitHub grant covers. Reconnect GitHub if a repository is missing."
                  }
                />
              ) : (
                <ul className="repo-list" aria-busy={isPlaceholderData}>
                  {repositories.repositories.map((candidate) => {
                    const selected = repository?.id === candidate.id;
                    return (
                      <li key={candidate.id}>
                        <button
                          type="button"
                          onClick={() => selectRepository(candidate)}
                          disabled={isPlaceholderData}
                          aria-pressed={selected}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-[14px] font-semibold text-content-primary">
                                {candidate.fullName}
                              </span>
                              {candidate.isPrivate ? (
                                <Lock
                                  className="h-3 w-3 shrink-0 text-content-muted"
                                  aria-label="private"
                                />
                              ) : null}
                              {candidate.archived ? (
                                <Badge tone="warning">archived</Badge>
                              ) : null}
                            </div>
                            <p className="mt-0.5 truncate text-[12px] text-content-muted">
                              {candidate.description || candidate.defaultBranch}
                            </p>
                          </div>
                          <div className="repo-meta">
                            {candidate.language ? (
                              <span>{candidate.language}</span>
                            ) : null}
                            <span>
                              {relativeTime(
                                candidate.pushedAt ?? candidate.updatedAt,
                              )}
                            </span>
                          </div>
                          <span className="repo-radio" aria-hidden="true">
                            {selected && <Check size={13} />}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {repositories && (page > 1 || repositories.hasMore) && (
                <div className="flex items-center justify-between text-sm">
                  <Button
                    size="sm"
                    disabled={page === 1 || isPlaceholderData}
                    onClick={() => setPage(page - 1)}
                  >
                    Previous
                  </Button>
                  Page {page}
                  <Button
                    size="sm"
                    disabled={!repositories.hasMore || isPlaceholderData}
                    onClick={() => setPage(page + 1)}
                  >
                    Next
                  </Button>
                </div>
              )}
            </CardBody>
          </Card>
          <aside
            ref={setup}
            className="import-setup"
            tabIndex={-1}
            aria-label="Project setup"
          >
            <div className="setup-banner" data-source={sourceMode}>
              <h2>Project setup</h2>
              <span>
                <Layers size={15} />
                {workspace?.name ?? "Personal workspace"}
              </span>
            </div>
            <div className="setup-body">
              <div>
                <p>Repository</p>
                <strong aria-live="polite">
                  <GithubIcon className="size-4 shrink-0" />
                  {repository?.fullName ?? "Select a repository"}
                </strong>
              </div>
              <Field label="Branch" htmlFor="branch">
                <Select
                  id="branch"
                  value={branch}
                  disabled={!repository || branchesLoading}
                  onChange={(event) => setBranch(event.target.value)}
                >
                  {!repository ? (
                    <option value="">Choose a branch</option>
                  ) : branchesLoading ? (
                    <option value={branch}>Loading branches...</option>
                  ) : (
                    (branches?.length
                      ? branches
                      : [{ name: repository.defaultBranch }]
                    ).map((item) => (
                      <option key={item.name} value={item.name}>
                        {item.name}
                        {item.name === repository.defaultBranch
                          ? " (default)"
                          : ""}
                      </option>
                    ))
                  )}
                </Select>
              </Field>
              {repository?.archived ? (
                <InlineNotice tone="warning">
                  Unarchive this repository on GitHub before importing.
                </InlineNotice>
              ) : (
                <small>
                  Review build settings and environment variables before
                  importing.
                </small>
              )}
              <MetalButton
                onClick={proceed}
                disabled={
                  !repository ||
                  !branch ||
                  branchesLoading ||
                  repository.archived
                }
              >
                Continue <ArrowRight size={16} />
              </MetalButton>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
