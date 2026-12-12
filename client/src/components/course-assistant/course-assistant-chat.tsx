import { Fragment, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpenCheck,
  Check,
  Copy,
  FileText,
  Loader2,
  RotateCcw,
  SearchX,
  Send,
  Sparkles,
  WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiRequest } from "@/lib/queryClient";
import { cn } from "@/lib/utils";

export type AssistantCourse = { id: number; title: string };
export type AssistantCourses = { canManage: boolean; courses: AssistantCourse[] };

type Source = {
  n: number;
  source: string;
  course: string | null;
  location: string;
  excerpt: string;
};

type Message = {
  role: "user" | "assistant";
  content: string;
  found?: boolean;
  cited?: number[];
  sources?: Source[];
  error?: boolean;
  question?: string;          // on an error: the question to send again
};

const ALL = "all";
const MAX_CHARS = 2000;
const COURSE_EXAMPLES = [
  "Summarise the main topics of this course",
  "Explain the first module in simple words",
  "What are the key definitions I should remember?",
];
const ALL_EXAMPLES = [
  "What topics do my courses cover?",
  "Explain an important term from my course materials",
  "What rules do I need to follow to pass?",
];

export function useAssistantStatus() {
  return useQuery<{ online: boolean }>({
    queryKey: ["/api/course-assistant/status"],
    refetchInterval: 30_000,
  });
}

export function OfflineNotice() {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      <WifiOff className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        <p className="font-semibold">The Course Assistant is offline.</p>
        <p>Start the AshGPT API (run_api.bat in the Langchain RAG BOT folder), then try again.</p>
      </div>
    </div>
  );
}

function BotAvatar({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-primary/70 text-primary-foreground shadow-sm",
        className,
      )}
      aria-hidden
    >
      <Sparkles className="h-4 w-4" />
    </div>
  );
}

/**
 * Answers from the course materials of the courses this person may use.
 * The card fills the screen height so the question box is always visible;
 * pass a different height in `className` when the page has more above it.
 */
export default function CourseAssistantChat({ className }: { className?: string }) {
  const { data, isLoading } = useQuery<AssistantCourses>({ queryKey: ["/api/course-assistant/courses"] });
  const { data: status } = useAssistantStatus();
  const [courseId, setCourseId] = useState<string>(ALL);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const courses = data?.courses ?? [];
  const courseName = courseId === ALL ? "all your courses" : courses.find((c) => String(c.id) === courseId)?.title;
  const examples = courseId === ALL ? ALL_EXAMPLES : COURSE_EXAMPLES;
  const online = status?.online !== false;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  // The question box grows with the text, up to a few lines.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [draft]);

  async function ask(text: string, earlier: Message[] = messages) {
    const question = text.trim();
    if (!question || busy) return;
    const history = earlier
      .filter((m) => !m.error)
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content }));
    setMessages([...earlier, { role: "user", content: question }]);
    setDraft("");
    setBusy(true);
    try {
      const res = await apiRequest("POST", "/api/course-assistant/ask", {
        question,
        courseId: courseId === ALL ? null : Number(courseId),
        history,
      });
      const body = await res.json();
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: body.answer, found: body.found, cited: body.cited, sources: body.sources },
      ]);
    } catch (error: any) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: cleanError(error), error: true, question },
      ]);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  function retry(index: number) {
    const failed = messages[index];
    if (!failed?.question) return;
    // Drop the failed question and its error, then ask again with the same history.
    ask(failed.question, messages.slice(0, index - 1));
  }

  function changeCourse(value: string) {
    setCourseId(value);
    setMessages([]);            // a new course starts a new conversation
  }

  if (!isLoading && courses.length === 0) {
    return (
      <Card className={cn("flex flex-col items-center gap-3 p-10 text-center", className)}>
        <BookOpenCheck className="h-10 w-10 text-muted-foreground" />
        <p className="font-semibold">No courses yet</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          The assistant answers from the materials of your courses. Once you are enrolled in a course, you can ask
          about it here.
        </p>
      </Card>
    );
  }

  return (
    <Card
      className={cn(
        "flex h-[calc(100dvh-12rem)] min-h-[440px] flex-col overflow-hidden",
        className,
      )}
    >
      {/* Header: who is answering, from which course */}
      <div className="flex flex-col gap-3 border-b bg-gradient-to-r from-primary/10 via-primary/5 to-transparent px-4 py-3 sm:flex-row sm:items-center sm:justify-between md:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <BotAvatar className="h-10 w-10" />
          <div className="min-w-0">
            <p className="font-semibold leading-tight">Course Assistant</p>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span
                className={cn("inline-block h-2 w-2 rounded-full", online ? "bg-emerald-500" : "bg-amber-500")}
                aria-hidden
              />
              <span className="truncate">
                {online ? "Answers only from your course materials" : "Offline"}
              </span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Select value={courseId} onValueChange={changeCourse}>
            <SelectTrigger className="min-w-0 flex-1 sm:w-60 sm:flex-none" aria-label="Course">
              <SelectValue placeholder="Choose a course" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All my courses</SelectItem>
              {courses.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>
                  {c.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="icon"
            onClick={() => setMessages([])}
            disabled={messages.length === 0 || busy}
            title="New conversation"
            aria-label="New conversation"
          >
            <RotateCcw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {!online && (
        <div className="px-4 pt-3 md:px-5">
          <OfflineNotice />
        </div>
      )}

      {/* Conversation */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-5" aria-live="polite">
        {messages.length === 0 && !busy ? (
          <div className="flex h-full flex-col items-center justify-center gap-5 py-6 text-center">
            <BotAvatar className="h-14 w-14 [&>svg]:h-7 [&>svg]:w-7" />
            <div className="space-y-1">
              <p className="text-lg font-semibold">How can I help you study?</p>
              <p className="text-sm text-muted-foreground">
                Ask anything about <span className="font-medium text-foreground">{courseName}</span>. Every answer
                shows the file and page it came from.
              </p>
            </div>
            <div className="grid w-full max-w-xl gap-2 sm:grid-cols-3">
              {examples.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => ask(e)}
                  disabled={!online}
                  className="rounded-xl border bg-background p-3 text-left text-sm text-muted-foreground shadow-sm transition hover:border-primary/40 hover:bg-primary/5 hover:text-foreground disabled:opacity-50"
                >
                  {e}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-5">
            {messages.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="flex justify-end">
                  <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm leading-relaxed text-primary-foreground shadow-sm sm:max-w-[75%]">
                    {m.content}
                  </div>
                </div>
              ) : (
                <AssistantMessage key={i} message={m} onRetry={() => retry(i)} busy={busy} />
              ),
            )}
            {busy && <Thinking />}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Question box */}
      <form
        className="border-t bg-background px-3 py-3 sm:px-5"
        onSubmit={(e) => {
          e.preventDefault();
          ask(draft);
        }}
      >
        <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border bg-muted/30 p-1.5 pl-3 transition focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/15">
          <Textarea
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                ask(draft);
              }
            }}
            placeholder={`Ask about ${courseName ?? "your course"}…`}
            maxLength={MAX_CHARS}
            rows={1}
            className="max-h-40 min-h-[40px] flex-1 resize-none border-0 bg-transparent px-0 py-2 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
            aria-label="Your question"
          />
          <Button
            type="submit"
            size="icon"
            disabled={busy || !draft.trim()}
            className="h-10 w-10 shrink-0 rounded-xl"
            aria-label="Ask"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </div>
        <div className="mx-auto mt-1.5 flex max-w-3xl justify-between px-1 text-[11px] text-muted-foreground">
          <span className="hidden sm:inline">Enter to send · Shift + Enter for a new line</span>
          <span className={cn("ml-auto", draft.length > MAX_CHARS - 200 ? "text-amber-600" : "invisible")}>
            {draft.length}/{MAX_CHARS}
          </span>
        </div>
      </form>
    </Card>
  );
}

function cleanError(error: any): string {
  // apiRequest throws "503: {json}" — show only the message part.
  const text = String(error?.message || "Something went wrong.");
  const json = text.match(/\{[\s\S]*\}$/);
  if (json) {
    try {
      return JSON.parse(json[0]).message || text;
    } catch {
      /* not JSON */
    }
  }
  return text.replace(/^\d{3}:\s*/, "");
}

function Thinking() {
  return (
    <div className="flex items-start gap-3">
      <BotAvatar />
      <div className="flex items-center gap-3 rounded-2xl rounded-tl-md border bg-background px-4 py-3 shadow-sm">
        <span className="flex gap-1" aria-hidden>
          {[0, 150, 300].map((delay) => (
            <span
              key={delay}
              className="h-2 w-2 animate-bounce rounded-full bg-primary/60"
              style={{ animationDelay: `${delay}ms` }}
            />
          ))}
        </span>
        <span className="text-sm text-muted-foreground">Reading the course materials…</span>
      </div>
    </div>
  );
}

function AssistantMessage({ message, onRetry, busy }: { message: Message; onRetry: () => void; busy: boolean }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const sources = message.sources ?? [];
  const cited = message.cited ?? [];
  const shown = cited.length ? sources.filter((s) => cited.includes(s.n)) : sources;

  function showSource(n: number) {
    setOpen(true);
    setActive(n);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked: nothing to do */
    }
  }

  if (message.error) {
    return (
      <div className="flex items-start gap-3">
        <BotAvatar className="from-red-500 to-red-400" />
        <div className="max-w-[85%] rounded-2xl rounded-tl-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <p>{message.content}</p>
          {message.question && (
            <Button variant="outline" size="sm" className="mt-2 h-7 bg-white" onClick={onRetry} disabled={busy}>
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Try again
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="group flex items-start gap-3">
      <BotAvatar />
      <div className="min-w-0 max-w-[90%] sm:max-w-[80%]">
        <div className="rounded-2xl rounded-tl-md border bg-background px-4 py-3 text-sm shadow-sm">
          {message.found === false ? (
            <div className="flex items-start gap-2.5">
              <SearchX className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <div>
                <p className="leading-relaxed">{message.content}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Try other words, or pick a specific course above. Your teacher may not have added this topic yet.
                </p>
              </div>
            </div>
          ) : (
            <p className="whitespace-pre-wrap leading-relaxed">
              <WithCitations text={message.content} sources={sources} onCite={showSource} />
            </p>
          )}

          {shown.length > 0 && (
            <div className="mt-3 border-t pt-2">
              <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                aria-expanded={open}
              >
                <FileText className="h-3.5 w-3.5" />
                {open ? "Hide" : "Show"} {shown.length === 1 ? "source" : `${shown.length} sources`}
              </button>
              {open && (
                <ul className="mt-2 space-y-2">
                  {shown.map((s) => (
                    <li
                      key={s.n}
                      className={cn(
                        "rounded-lg border bg-muted/30 p-2.5 text-xs transition-colors",
                        active === s.n && "border-primary/50 bg-primary/5",
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-1.5 font-medium">
                        <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                          {s.n}
                        </span>
                        <span className="break-all">{s.location}</span>
                        {s.course && <span className="text-muted-foreground">· {s.course}</span>}
                      </div>
                      <p className="mt-1 line-clamp-3 text-muted-foreground">{s.excerpt}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
        <div className="mt-1 flex h-6 items-center gap-1 pl-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
          <button
            type="button"
            onClick={copy}
            className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** "… 15 minutes [1]." → the [1] becomes a small button that opens that source. */
function WithCitations({ text, sources, onCite }: { text: string; sources: Source[]; onCite: (n: number) => void }) {
  const known = new Set(sources.map((s) => s.n));
  const parts = text.split(/(\[\d+\])/g);
  return (
    <>
      {parts.map((part, i) => {
        const m = part.match(/^\[(\d+)\]$/);
        const n = m ? Number(m[1]) : null;
        if (n === null || !known.has(n)) return <Fragment key={i}>{part}</Fragment>;
        const src = sources.find((s) => s.n === n);
        return (
          <button
            key={i}
            type="button"
            onClick={() => onCite(n)}
            title={src?.location}
            className="mx-0.5 inline-flex h-4 min-w-4 -translate-y-1 items-center justify-center rounded bg-primary/10 px-1 align-baseline text-[10px] font-semibold text-primary hover:bg-primary/20"
          >
            {n}
          </button>
        );
      })}
    </>
  );
}
