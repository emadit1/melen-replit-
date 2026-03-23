import express, { type Express, type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import router from "./routes";

const app: Express = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  // eslint-disable-next-line no-console -- server error logging
  console.error("[api] unhandled error:", err);
  const message =
    err instanceof Error ? err.message : "خطأ داخلي في الخادم";
  if (!res.headersSent) {
    res.status(500).json({ message });
  }
});

export default app;
