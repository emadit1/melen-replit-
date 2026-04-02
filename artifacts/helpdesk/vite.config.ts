import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";
import { startApiServerPlugin } from "./vite-plugin-start-api";

/** جذر الريبو (لتشغيل الـ API الفرعي من نفس جلسة Vite) */
const workspaceRoot = path.resolve(import.meta.dirname, "..", "..");

/**
 * لا نستخدم `PORT` هنا لأن الباكند يعتمد غالباً على `PORT=8080` في نفس جلسة PowerShell،
 * فيصبح Vite يحاول 8080 ويتعارض مع الـ API. على Replit يُضبط المنفذ عبر `VITE_DEV_PORT` أو `REPL_ID`+`PORT`.
 */
const rawPort =
  process.env.VITE_DEV_PORT ??
  process.env.FRONTEND_PORT ??
  (process.env.REPL_ID !== undefined ? process.env.PORT : undefined) ??
  "5173";
const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH ?? "/";

export default defineConfig({
  base: basePath,
  plugins: [
    startApiServerPlugin(workspaceRoot),
    react(),
    tailwindcss(),
    runtimeErrorOverlay(),
    ...(process.env.NODE_ENV !== "production" &&
    process.env.REPL_ID !== undefined
      ? [
          await import("@replit/vite-plugin-cartographer").then((m) =>
            m.cartographer({
              root: path.resolve(import.meta.dirname, ".."),
            }),
          ),
          await import("@replit/vite-plugin-dev-banner").then((m) =>
            m.devBanner(),
          ),
        ]
      : []),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "@assets": path.resolve(import.meta.dirname, "..", "..", "attached_assets"),
      "@workspace/department-permissions": path.resolve(
        import.meta.dirname,
        "..",
        "..",
        "lib",
        "department-permissions",
        "src",
        "index.ts",
      ),
    },
    dedupe: ["react", "react-dom"],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
    proxy: {
      "/api": {
        // 127.0.0.1 يقلل مشاكل IPv6 على Windows
        target: "http://127.0.0.1:8080",
        changeOrigin: true,
        /** مساعد سند (SSE طويل) — بدون هذا قد يقطع الـ proxy الطلب فيُرجع 503 ويُخرج المستخدم من التطبيق */
        timeout: 3_600_000,
        proxyTimeout: 3_600_000,
        configure(proxy) {
          proxy.on("error", (_err, _req, res) => {
            const r = res as { headersSent?: boolean; writeHead: (c: number, h: Record<string, string>) => void; end: (b: string) => void } | undefined;
            if (r && !r.headersSent) {
              r.writeHead(503, {
                "Content-Type": "application/json; charset=utf-8",
              });
              r.end(
                JSON.stringify({
                  message:
                    "الخادم الخلفي غير يعمل. شغّل الـ API على المنفذ 8080 (انظر رسالة التنبيه أعلى الصفحة أو README).",
                }),
              );
            }
          });
        },
      },
    },
    fs: {
      strict: true,
      deny: ["**/.*"],
      // السماح باستيراد حزم workspace خارج مجلد helpdesk (مثل lib/department-permissions)
      allow: [path.resolve(import.meta.dirname, "..", "..")],
    },
  },
  preview: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
  },
});
