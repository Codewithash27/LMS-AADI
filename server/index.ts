import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";

const app = express();
// Configure express with higher limits for routes that include images
// rawBody is kept only for the Razorpay webhook, whose signature is computed over the exact bytes sent.
app.use(express.json({
  limit: '10mb',
  verify: (req, _res, buf) => {
    if (req.url?.startsWith('/api/payments/razorpay-webhook')) (req as any).rawBody = Buffer.from(buf);
  },
}));
// Additional specific limit for image routes
app.use('/api/ai/chat', express.json({ limit: '20mb' }));
app.use('/api/ai/image-analysis', express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: false }));

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  const server = await registerRoutes(app);

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    res.status(status).json({ message });
    throw err;
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (app.get("env") === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  // Allow deployment platforms and reverse proxies to override the port.
  // Keep 5000 as the default so local development and the existing setup still work.
  const port = Number(process.env.PORT) || 5000;
  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      console.error(
        `\nPort ${port} is already in use. Stop the other process or run:\n` +
          `  npx kill-port ${port}\n` +
          `Then run npm run dev again.\n`
      );
      process.exit(1);
    }
    throw err;
  });
  server.listen(
    {
      port,
      host: "0.0.0.0",
    },
    () => {
      log(`serving on port ${port}`);
    }
  );
})();
