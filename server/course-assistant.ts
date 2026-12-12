/**
 * Course Assistant: answers questions from the course materials admins upload.
 *
 * The answering is done by the AshGPT service (Langchain RAG BOT/run_api.bat),
 * a separate Python app on 127.0.0.1. Browsers never talk to it: they call the
 * routes below, and THIS server decides who may use which course, then
 * forwards the request with the shared CHATBOT_SERVICE_KEY.
 *
 * Who sees what (same rule as GET /api/courses):
 *   admin, superadmin -> every course of their own tenant (and may upload/delete)
 *   student           -> only courses they are enrolled in (incl. via a batch)
 *
 * Routes
 *   GET    /api/course-assistant/status
 *   GET    /api/course-assistant/courses
 *   GET    /api/course-assistant/courses/:courseId/documents
 *   POST   /api/course-assistant/courses/:courseId/documents      (admin, multipart "file")
 *   DELETE /api/course-assistant/courses/:courseId/documents?source=name   (admin)
 *   POST   /api/course-assistant/ask   { question, courseId?, history? }
 */
import type { Express, Request, Response, NextFunction } from "express";
import multer from "multer";
import path from "path";
import type { Course } from "@shared/schema";
import { storage } from "./storage";

const ALLOWED_EXTENSIONS = new Set([".pdf", ".docx", ".xlsx", ".xls", ".csv"]);
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_QUESTION_CHARS = 2000;
const MAX_HISTORY = 12;
// Per-user question limit (in memory): protects the AI service and its cost.
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_MAX_QUESTIONS = 30;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (ALLOWED_EXTENSIONS.has(ext)) cb(null, true);
    else cb(new Error("Only PDF, Word (.docx), Excel (.xlsx/.xls) or CSV files are allowed."));
  },
});

class ChatbotError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function config() {
  return {
    url: (process.env.CHATBOT_URL || "http://127.0.0.1:8100").replace(/\/+$/, ""),
    key: process.env.CHATBOT_SERVICE_KEY || "",
  };
}

/** Call the AshGPT service. Turns every failure into a ChatbotError with a plain message. */
async function callChatbot(
  pathAndQuery: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<any> {
  const { url, key } = config();
  if (!key) {
    throw new ChatbotError(503, "Course Assistant is not set up: CHATBOT_SERVICE_KEY is missing in the LMS .env.");
  }
  let response: globalThis.Response;
  try {
    response = await fetch(`${url}${pathAndQuery}`, {
      ...init,
      headers: { ...(init.headers || {}), "X-Service-Key": key },
      signal: AbortSignal.timeout(init.timeoutMs ?? 120_000),
    });
  } catch (error: any) {
    if (error?.name === "TimeoutError") {
      throw new ChatbotError(504, "The Course Assistant took too long to answer. Please try again.");
    }
    throw new ChatbotError(503, "The Course Assistant is offline. Start the AshGPT API (run_api.bat).");
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof body?.error === "string" ? body.error : "The Course Assistant could not do that.";
    // 401 here means the two .env files hold different keys: a setup problem, not the user's.
    if (response.status === 401) throw new ChatbotError(503, "Course Assistant setup error: the service keys do not match.");
    throw new ChatbotError(response.status, message);
  }
  return body;
}

function canManage(user: Express.User): boolean {
  return user.role === "admin" || user.role === "superadmin";
}

/** The courses this person may ask about: the same rule as GET /api/courses. */
async function allowedCourses(user: Express.User): Promise<Course[]> {
  const courses = await storage.getCoursesByTenant(user.tenantId);
  if (canManage(user)) return courses;
  const enrollments = await storage.getEnrollmentsByUser(user.id);
  const enrolled = new Set(enrollments.map((e) => e.courseId));
  return courses.filter((c) => enrolled.has(c.id));
}

async function courseForRequest(req: Request): Promise<Course> {
  const courseId = Number.parseInt(String(req.params.courseId), 10);
  if (!Number.isInteger(courseId) || courseId <= 0) throw new ChatbotError(400, "Invalid course.");
  const course = (await allowedCourses(req.user!)).find((c) => c.id === courseId);
  // Same answer for "does not exist" and "not yours", so ids can't be probed.
  if (!course) throw new ChatbotError(404, "Course not found.");
  return course;
}

const recentQuestions = new Map<number, number[]>();
function overRateLimit(userId: number): boolean {
  const now = Date.now();
  const times = (recentQuestions.get(userId) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (times.length >= RATE_MAX_QUESTIONS) {
    recentQuestions.set(userId, times);
    return true;
  }
  times.push(now);
  recentQuestions.set(userId, times);
  return false;
}

function sendError(res: Response, error: unknown) {
  if (error instanceof ChatbotError) return res.status(error.status).json({ message: error.message });
  console.error("[course-assistant]", error);
  return res.status(500).json({ message: "Something went wrong in the Course Assistant." });
}

export function registerCourseAssistantRoutes(app: Express) {
  const signedIn = (req: Request, res: Response, next: NextFunction) => {
    if (req.isAuthenticated()) return next();
    res.status(401).json({ message: "Unauthorized" });
  };
  const managers = (req: Request, res: Response, next: NextFunction) => {
    if (req.isAuthenticated() && canManage(req.user!)) return next();
    res.status(403).json({ message: "Only admins can manage course materials." });
  };

  app.get("/api/course-assistant/status", signedIn, async (_req, res) => {
    try {
      await callChatbot("/health", { timeoutMs: 3000 });
      res.json({ online: true });
    } catch {
      res.json({ online: false });
    }
  });

  app.get("/api/course-assistant/courses", signedIn, async (req, res) => {
    try {
      const courses = await allowedCourses(req.user!);
      res.json({
        canManage: canManage(req.user!),
        courses: courses.map((c) => ({ id: c.id, title: c.title })),
      });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.get("/api/course-assistant/courses/:courseId/documents", signedIn, async (req, res) => {
    try {
      const course = await courseForRequest(req);
      const query = new URLSearchParams({ tenant_id: String(course.tenantId), course_id: String(course.id) });
      const body = await callChatbot(`/documents?${query}`, { timeoutMs: 15_000 });
      res.json(body);
    } catch (error) {
      sendError(res, error);
    }
  });

  app.post(
    "/api/course-assistant/courses/:courseId/documents",
    managers,
    (req, res, next) =>
      upload.single("file")(req, res, (err: any) => {
        if (!err) return next();
        const message = err?.code === "LIMIT_FILE_SIZE" ? "The file is larger than 25 MB." : err.message;
        res.status(400).json({ message });
      }),
    async (req, res) => {
      try {
        const course = await courseForRequest(req);
        if (!req.file) throw new ChatbotError(400, "Choose a file to upload.");
        const form = new FormData();
        form.append("tenant_id", String(course.tenantId));
        form.append("course_id", String(course.id));
        form.append("file", new Blob([req.file.buffer]), req.file.originalname);
        // Reading and embedding a large PDF can take a while.
        const body = await callChatbot("/documents", { method: "POST", body: form, timeoutMs: 600_000 });
        res.json(body);
      } catch (error) {
        sendError(res, error);
      }
    },
  );

  app.delete("/api/course-assistant/courses/:courseId/documents", managers, async (req, res) => {
    try {
      const course = await courseForRequest(req);
      const source = String(req.query.source || "").trim();
      if (!source) throw new ChatbotError(400, "Say which file to delete.");
      const query = new URLSearchParams({
        tenant_id: String(course.tenantId),
        course_id: String(course.id),
        source,
      });
      res.json(await callChatbot(`/documents?${query}`, { method: "DELETE", timeoutMs: 30_000 }));
    } catch (error) {
      sendError(res, error);
    }
  });

  app.post("/api/course-assistant/ask", signedIn, async (req, res) => {
    try {
      const user = req.user!;
      const question = String(req.body?.question || "").trim();
      if (!question) throw new ChatbotError(400, "Type a question.");
      if (question.length > MAX_QUESTION_CHARS) {
        throw new ChatbotError(400, `Keep the question under ${MAX_QUESTION_CHARS} characters.`);
      }
      if (overRateLimit(user.id)) {
        throw new ChatbotError(429, "You've asked a lot of questions in a short time. Please wait a few minutes.");
      }

      const courses = await allowedCourses(user);
      let courseIds = courses.map((c) => c.id);
      if (req.body?.courseId != null && req.body.courseId !== "") {
        const wanted = Number.parseInt(String(req.body.courseId), 10);
        if (!courseIds.includes(wanted)) throw new ChatbotError(404, "Course not found.");
        courseIds = [wanted];
      }
      if (courseIds.length === 0) {
        throw new ChatbotError(400, "You are not enrolled in any course yet.");
      }

      const history = Array.isArray(req.body?.history)
        ? req.body.history
            .filter((m: any) => m && typeof m.content === "string" && (m.role === "user" || m.role === "assistant"))
            .slice(-MAX_HISTORY)
            .map((m: any) => ({ role: m.role, content: m.content.slice(0, 4000) }))
        : [];

      const body = await callChatbot("/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, tenant_id: user.tenantId, course_ids: courseIds, history }),
        timeoutMs: 180_000,
      });

      const titles = new Map(courses.map((c) => [c.id, c.title]));
      for (const s of body.sources || []) s.course = titles.get(s.course_id) ?? null;
      res.json(body);
    } catch (error) {
      sendError(res, error);
    }
  });
}
