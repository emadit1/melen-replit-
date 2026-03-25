import express, { type Express, type Request, type Response, type NextFunction } from "express";
import path from "path";
import cors from "cors";
import router from "./routes";

const app: Express = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use((req, _res, next) => {
  if (
    (req.method === "POST" || req.method === "PATCH" || req.method === "PUT") &&
    (req.body === undefined || req.body === null)
  ) {
    req.body = {};
  }
  next();
});

app.use("/api", router);

if (process.env.NODE_ENV === "production") {
  const clientDir = path.resolve(__dirname, "../../helpdesk/dist/public");
  app.use(express.static(clientDir));
  app.get("*", (_req, res) => {
    res.sendFile(path.join(clientDir, "index.html"));
  });
}

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error("[api] unhandled error:", err);
  const message =
    err instanceof Error ? err.message : "خطأ داخلي في الخادم";
  if (!res.headersSent) {
    res.status(500).json({ message });
  }
});

export default app;
