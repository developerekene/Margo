import { useEffect, useId, useRef, useState } from "react";
import type { DragEvent } from "react";

import type { IconType } from "react-icons";
import {
  LuFileText,
  LuGlobe,
  LuMessageSquare,
  LuPlus,
  LuTrash2,
  LuUpload,
} from "react-icons/lu";
import { useSelector } from "react-redux";
import { toast } from "sonner";

import {
  getApiErrorMessage,
  uploadKnowledgeDocument,
  useAddWidgetDomainMutation,
  useCrawlStatusQuery,
  useListWidgetDomainsQuery,
  useStartCrawlMutation,
} from "../../../api/endpoints";
import type { CrawlJob } from "../../../api/endpoints";
import type {
  KnowledgeSource,
  KnowledgeSourceType,
} from "../../../Redux/Slices/agentslic";
import type { RootState } from "../../../Redux/Store";
import { TextField } from "../TextField";

/* -------------------------------------------------------------------------- */
/* Options                                                                    */
/* -------------------------------------------------------------------------- */

const SOURCE_TYPES: {
  type: KnowledgeSourceType;
  label: string;
  icon: IconType;
}[] = [
  { type: "website", label: "Website", icon: LuGlobe },
  { type: "file", label: "Files", icon: LuFileText },
  { type: "faq", label: "FAQ", icon: LuMessageSquare },
];

const SOURCE_ICONS: Record<KnowledgeSourceType, IconType> = {
  website: LuGlobe,
  file: LuFileText,
  faq: LuMessageSquare,
};

const TYPE_LABELS: Record<KnowledgeSourceType, string> = {
  website: "Website",
  file: "File",
  faq: "FAQ",
};

const MAX_FILE_SIZE = 10 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function normaliseUrl(value: string): string {
  return /^https?:\/\//i.test(value) ? value : `https://${value}`;
}

const DONE_STATES = [
  "completed",
  "complete",
  "succeeded",
  "success",
  "done",
  "finished",
];

const FAILED_STATES = ["failed", "error", "cancelled", "canceled"];

function isDone(status?: string) {
  return DONE_STATES.includes((status ?? "").toLowerCase());
}

function isFailed(status?: string) {
  return FAILED_STATES.includes((status ?? "").toLowerCase());
}

/** 0–100 from whichever progress shape the crawl job returns. */
function crawlPercent(job?: CrawlJob) {
  if (!job) return 0;

  if (typeof job.progress === "number") {
    const value = job.progress <= 1 ? job.progress * 100 : job.progress;
    return Math.max(0, Math.min(100, Math.round(value)));
  }

  if (job.pages_total && job.pages_crawled != null) {
    return Math.min(
      100,
      Math.round((job.pages_crawled / job.pages_total) * 100),
    );
  }

  return isDone(job.status) ? 100 : 8;
}

function crawlStatusLabel(job?: CrawlJob) {
  if (!job) return "Starting crawl…";
  if (isDone(job.status)) return "Crawl complete";
  if (isFailed(job.status)) return "Crawl failed";

  const status = (job.status ?? "queued").replace(/_/g, " ");
  const pages =
    job.pages_total && job.pages_crawled != null
      ? ` · ${job.pages_crawled}/${job.pages_total} pages`
      : "";

  return `Crawling (${status})${pages}`;
}

/** Thin progress bar shared by the crawl and upload flows. */
function ProgressBar({ percent, label }: { percent: number; label: string }) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));

  return (
    <div className="mt-3" aria-live="polite">
      <div className="flex items-center justify-between gap-3 text-[11.5px] font-medium text-ink-500">
        <span className="truncate">{label}</span>
        <span className="shrink-0 tabular-nums">{value}%</span>
      </div>

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        aria-label={label}
        className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100"
      >
        <div
          className="h-full rounded-full bg-brand-500 transition-[width] duration-500 ease-out"
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Component                                                                  */
/* -------------------------------------------------------------------------- */

type KnowledgeBaseProps = {
  sources: KnowledgeSource[];
  onChange: (sources: KnowledgeSource[]) => void;
};

/**
 * Multi-source knowledge editor: websites, uploaded files and FAQ pairs. A
 * single agent can mix any number of source types.
 */
export function KnowledgeBase({ sources, onChange }: KnowledgeBaseProps) {
  const answerId = useId();
  const [activeType, setActiveType] = useState<KnowledgeSourceType>("website");

  const [website, setWebsite] = useState("");
  const [websiteError, setWebsiteError] = useState<string>();

  const [fileError, setFileError] = useState<string>();
  const [dragging, setDragging] = useState(false);

  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [faqError, setFaqError] = useState<string>();

  const tenantId = useSelector((state: RootState) => state.auth.tenant_id);
  const token = useSelector((state: RootState) => state.auth.token);

  const [startCrawl, { isLoading: startingCrawl }] = useStartCrawlMutation();
  const [crawlJobId, setCrawlJobId] = useState<string | null>(null);
  const [crawlUrl, setCrawlUrl] = useState<string | null>(null);
  const handledJob = useRef<string | null>(null);

  // RTK Query polls while a job id is set, then we clear it below.
  const { data: crawlJob } = useCrawlStatusQuery(
    { tenant_id: tenantId ?? "", job_id: crawlJobId ?? "" },
    { skip: !tenantId || !crawlJobId, pollingInterval: 1500 },
  );

  // Approved origins for the chat widget (owner/admin only).
  const { data: domainsData } = useListWidgetDomainsQuery(
    { tenant_id: tenantId ?? "" },
    { skip: !tenantId },
  );
  const [addWidgetDomain] = useAddWidgetDomainMutation();
  const approvedDomains = domainsData?.domains ?? [];

  const [upload, setUpload] = useState<{
    name: string;
    percent: number;
  } | null>(null);

  const crawlProgress = crawlPercent(crawlJob);

  // Finish the website flow once the backend reports a terminal crawl state.
  // The polled job is an external source of truth, so this effect commits its
  // outcome to component state — hence the set-state-in-effect exemption.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!crawlJob || !crawlJobId) return;
    if (handledJob.current === crawlJobId) return;

    if (isDone(crawlJob.status)) {
      handledJob.current = crawlJobId;

      if (crawlUrl) {
        let label = crawlUrl;
        try {
          label = new URL(crawlUrl).hostname;
        } catch {
          // Keep the raw value if it is not parseable.
        }

        onChange([
          ...sources,
          {
            id: crypto.randomUUID(),
            type: "website",
            label,
            value: crawlUrl,
            addedAt: new Date().toISOString(),
          },
        ]);

        toast.success("Website added", {
          description: `${label} was crawled and is ready to use.`,
        });
      }

      setCrawlJobId(null);
      setCrawlUrl(null);
      setWebsite("");
      setWebsiteError(undefined);
      return;
    }

    if (isFailed(crawlJob.status)) {
      handledJob.current = crawlJobId;
      setWebsiteError(
        crawlJob.error ||
          crawlJob.message ||
          "Crawling failed. Please try again.",
      );
      setCrawlJobId(null);
      setCrawlUrl(null);
    }
  }, [crawlJob, crawlJobId, crawlUrl, onChange, sources]);
  /* eslint-enable react-hooks/set-state-in-effect */

  function addSource(source: KnowledgeSource) {
    onChange([...sources, source]);
  }

  async function addWebsite() {
    if (startingCrawl || crawlJobId) return;

    const value = website.trim();
    if (!value) {
      setWebsiteError("Add a website URL.");
      return;
    }

    let url: URL;
    try {
      url = new URL(normaliseUrl(value));
    } catch {
      setWebsiteError("Enter a valid URL, e.g. https://example.com.");
      return;
    }

    if (!url.hostname.includes(".")) {
      setWebsiteError("Enter a valid URL, e.g. https://example.com.");
      return;
    }

    if (
      sources.some(
        (source) => source.type === "website" && source.value === url.href,
      )
    ) {
      setWebsiteError("That website is already in the knowledge base.");
      return;
    }

    setWebsiteError(undefined);

    // No workspace session (agent preview) — keep it local.
    if (!tenantId) {
      addSource({
        id: crypto.randomUUID(),
        type: "website",
        label: url.hostname,
        value: url.href,
        addedAt: new Date().toISOString(),
      });

      setWebsite("");
      return;
    }

    try {
      // Approve the origin so the widget is allowed to run on this site.
      void addWidgetDomain({ tenant_id: tenantId, domain: url.hostname })
        .unwrap()
        .catch(() => undefined);

      const job = await startCrawl({
        tenant_id: tenantId,
        url: url.href,
      }).unwrap();

      handledJob.current = null;
      setCrawlUrl(url.href);
      setCrawlJobId(job.job_id);
    } catch (caught) {
      setWebsiteError(getApiErrorMessage(caught));
    }
  }

  async function addFiles(selected: FileList | null) {
    if (!selected?.length || upload) return;

    const files = Array.from(selected);
    const accepted = files.filter((file) => file.size <= MAX_FILE_SIZE);
    const rejected = files.filter((file) => file.size > MAX_FILE_SIZE);

    setFileError(
      rejected.length
        ? `${rejected.map((file) => file.name).join(", ")} ${
            rejected.length === 1 ? "is" : "are"
          } larger than the 10 MB limit.`
        : undefined,
    );

    if (!accepted.length) return;

    // No workspace session (agent preview) — keep it local.
    if (!tenantId) {
      onChange([
        ...sources,
        ...accepted.map((file) => ({
          id: crypto.randomUUID(),
          type: "file" as const,
          label: file.name,
          value: `${formatBytes(file.size)} · ${file.type || "File"}`,
          size: file.size,
          addedAt: new Date().toISOString(),
        })),
      ]);
      return;
    }

    const added: KnowledgeSource[] = [];

    for (const file of accepted) {
      setUpload({ name: file.name, percent: 0 });

      try {
        await uploadKnowledgeDocument(tenantId, file, {
          token,
          onProgress: (percent) => setUpload({ name: file.name, percent }),
        });

        added.push({
          id: crypto.randomUUID(),
          type: "file",
          label: file.name,
          value: `${formatBytes(file.size)} · ${file.type || "File"}`,
          size: file.size,
          addedAt: new Date().toISOString(),
        });
      } catch (caught) {
        setFileError(
          caught instanceof Error
            ? caught.message
            : "Upload failed. Please try again.",
        );
      }
    }

    setUpload(null);

    if (added.length) {
      onChange([...sources, ...added]);
      toast.success(added.length === 1 ? "Document added" : "Documents added", {
        description: `${added.length} file${
          added.length === 1 ? "" : "s"
        } uploaded and queued for processing.`,
      });
    }
  }

  function addFaq() {
    const nextQuestion = question.trim();
    const nextAnswer = answer.trim();

    if (!nextQuestion || !nextAnswer) {
      setFaqError("Add both a question and an answer.");
      return;
    }

    addSource({
      id: crypto.randomUUID(),
      type: "faq",
      label: nextQuestion,
      value: nextAnswer,
      addedAt: new Date().toISOString(),
    });

    setQuestion("");
    setAnswer("");
    setFaqError(undefined);
  }

  function removeSource(id: string) {
    onChange(sources.filter((source) => source.id !== id));
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    void addFiles(event.dataTransfer.files);
  }

  return (
    <section className="rounded-xl border border-line bg-white p-5 shadow-soft">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink-900">
            Knowledge base
          </h2>
          <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-ink-500">
            Add websites, PDFs, FAQs or any other files your agent can learn
            from. You can mix and match as many sources as you need.
          </p>
        </div>

        <span className="rounded-full border border-line bg-slate-50 px-2.5 py-1 text-[11.5px] font-medium text-ink-500">
          {sources.length} {sources.length === 1 ? "source" : "sources"}
        </span>
      </div>

      {/* Source type picker */}
      <div
        role="group"
        aria-label="Choose a knowledge source type"
        className="mt-5 flex flex-wrap gap-1.5"
      >
        {SOURCE_TYPES.map(({ type, label, icon: Icon }) => {
          const active = activeType === type;

          return (
            <button
              key={type}
              type="button"
              aria-pressed={active}
              onClick={() => setActiveType(type)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${
                active
                  ? "border-brand-500 bg-brand-500/10 text-brand-700"
                  : "border-line text-ink-500 hover:border-line-strong hover:bg-slate-50"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </button>
          );
        })}
      </div>

      {/* Website */}
      {activeType === "website" ? (
        <div className="mt-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
            <div className="flex-1">
              <TextField
                label="Website URL"
                value={website}
                placeholder="https://example.com"
                hint="We'll crawl the site and use its pages as knowledge."
                error={websiteError}
                onChange={(event) => {
                  setWebsite(event.target.value);
                  setWebsiteError(undefined);
                }}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  addWebsite();
                }}
              />
            </div>

            <button
              type="button"
              onClick={() => void addWebsite()}
              disabled={startingCrawl || Boolean(crawlJobId)}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-brand-500 px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 disabled:cursor-not-allowed disabled:opacity-60 sm:mt-6.5"
            >
              <LuPlus className="h-4 w-4" aria-hidden="true" />
              {startingCrawl || crawlJobId ? "Crawling…" : "Add website"}
            </button>
          </div>

          {crawlJobId ? (
            <ProgressBar
              percent={crawlProgress}
              label={crawlStatusLabel(crawlJob)}
            />
          ) : null}

          {approvedDomains.length ? (
            <div className="mt-4">
              <p className="text-[11px] font-medium tracking-[0.06em] text-ink-400 uppercase">
                Approved widget domains
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {approvedDomains.map((domain) => (
                  <span
                    key={domain}
                    className="rounded-full border border-line bg-slate-50 px-2.5 py-0.5 text-[11.5px] text-ink-600"
                  >
                    {domain}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Files */}
      {activeType === "file" ? (
        <div className="mt-4">
          <label
            onDragEnter={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-6 py-8 text-center transition-colors focus-within:border-brand-500 ${
              dragging
                ? "border-brand-500 bg-brand-50/60"
                : "border-line-strong bg-slate-50/60 hover:border-brand-500 hover:bg-brand-50/40"
            }`}
          >
            <LuUpload className="h-5 w-5 text-brand-500" aria-hidden="true" />
            <span className="text-[13.5px] font-medium text-ink-900">
              Click to upload or drag and drop
            </span>
            <span className="text-[12px] text-ink-400">
              PDF, DOCX, TXT, MD, CSV — or any other file, up to 10 MB each
            </span>
            <input
              type="file"
              multiple
              disabled={Boolean(upload)}
              className="sr-only"
              onChange={(event) => {
                void addFiles(event.target.files);
                event.target.value = "";
              }}
            />
          </label>

          {upload ? (
            <ProgressBar
              percent={upload.percent}
              label={`Uploading ${upload.name}`}
            />
          ) : null}

          {fileError ? (
            <p role="alert" className="mt-2 text-[12.5px] text-red-600">
              {fileError}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* FAQ */}
      {activeType === "faq" ? (
        <div className="mt-4 space-y-4">
          <TextField
            label="Question"
            value={question}
            placeholder="e.g. What are your opening hours?"
            onChange={(event) => {
              setQuestion(event.target.value);
              setFaqError(undefined);
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              addFaq();
            }}
          />

          <div>
            <label
              htmlFor={answerId}
              className="mb-1.5 block text-[13px] font-medium text-ink-700"
            >
              Answer
            </label>
            <textarea
              id={answerId}
              rows={3}
              value={answer}
              placeholder="Write the answer your agent should give."
              onChange={(event) => {
                setAnswer(event.target.value);
                setFaqError(undefined);
              }}
              className="w-full resize-y rounded-lg border border-line bg-white px-3.5 py-2.5 text-[14px] leading-relaxed text-ink-900 caret-brand-500 outline-none transition-colors placeholder:text-ink-400 hover:border-line-strong focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10"
            />
          </div>

          {faqError ? (
            <p role="alert" className="text-[12.5px] text-red-600">
              {faqError}
            </p>
          ) : null}

          <button
            type="button"
            onClick={addFaq}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-500 px-3.5 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
          >
            <LuPlus className="h-4 w-4" aria-hidden="true" />
            Add FAQ
          </button>
        </div>
      ) : null}

      {/* Added sources */}
      <div className="mt-6 border-t border-line pt-4">
        <h3 className="text-[13px] font-semibold text-ink-900">
          Added sources
        </h3>

        {sources.length ? (
          <ul className="mt-3 space-y-2">
            {sources.map((source) => {
              const Icon = SOURCE_ICONS[source.type];

              return (
                <li
                  key={source.id}
                  className="flex items-start gap-2.5 rounded-lg border border-line bg-slate-50/60 px-3 py-2.5"
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-brand-600 ring-1 ring-line">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-[13px] font-medium text-ink-900">
                        {source.label}
                      </p>
                      <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] font-semibold tracking-[0.04em] text-ink-400 uppercase ring-1 ring-line">
                        {TYPE_LABELS[source.type]}
                      </span>
                    </div>
                    <p
                      title={source.value}
                      className="mt-0.5 truncate text-[12px] text-ink-400"
                    >
                      {source.value}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeSource(source.id)}
                    aria-label={`Remove ${source.label}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-400 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500"
                  >
                    <LuTrash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-3 rounded-lg border border-dashed border-line bg-slate-50/50 px-4 py-6 text-center text-[12.5px] text-ink-400">
            No knowledge sources yet. Add a website, file or FAQ above.
          </p>
        )}
      </div>
    </section>
  );
}
