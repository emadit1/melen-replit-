import { spawn, execSync, type ChildProcess } from "child_process";
import type { Plugin } from "vite";

/**
 * يحرّر المنفذ 8080 من أي Node قديم (غالباً API بكود قديم) ثم يشغّل الـ API من السورس الحالي.
 * سابقاً: إذا كان healthz ناجحاً كنا نتخطى التشغيل → الفرونت يبقى يضرب عملية قديمة ولا يرى تعديلات الـ API.
 * عطّل بـ: VITE_SKIP_API_CHILD=1 (وشغّل الـ API يدوياً من طرفية).
 */
function freePort8080(): void {
  try {
    if (process.platform === "win32") {
      let out: string;
      try {
        out = execSync("netstat -ano", { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 });
      } catch {
        return;
      }
      const pids = new Set<string>();
      for (const line of out.split(/\r?\n/)) {
        const t = line.trim();
        if (!t.includes("LISTENING") || !t.includes(":8080")) continue;
        const parts = t.split(/\s+/);
        const pid = parts[parts.length - 1];
        if (/^\d+$/.test(pid)) pids.add(pid);
      }
      for (const pid of pids) {
        try {
          execSync(`taskkill /PID ${pid} /F`, { stdio: "ignore" });
        } catch {
          /* ignore */
        }
      }
    } else {
      try {
        const out = execSync("lsof -ti:8080", { encoding: "utf8" }).trim();
        if (!out) return;
        for (const line of out.split("\n")) {
          const pid = line.trim();
          if (!/^\d+$/.test(pid)) continue;
          try {
            execSync(`kill -9 ${pid}`, { stdio: "ignore" });
          } catch {
            /* ignore */
          }
        }
      } catch {
        /* لا مستمع على 8080 */
      }
    }
  } catch {
    /* ignore */
  }
}

export function startApiServerPlugin(workspaceRoot: string): Plugin {
  let child: ChildProcess | null = null;

  return {
    name: "melen-start-api",
    apply: "serve",
    async configureServer() {
      if (process.env.VITE_SKIP_API_CHILD === "1") {
        console.log("\n[vite] VITE_SKIP_API_CHILD=1 — الـ API لا يُشغَّل من هنا.\n");
        return;
      }

      console.log(
        "\n[vite] إيقاف أي عملية على 8080 ثم تشغيل الـ API من السورس (لتجنّب بقاء خادم قديم).\n",
      );
      freePort8080();
      await new Promise((r) => setTimeout(r, 450));

      const port = process.env.PORT ?? "8080";
      const isWin = process.platform === "win32";

      console.log(`\n[vite] تشغيل الـ API (PORT=${port})…\n`);

      child = spawn("corepack", ["pnpm", "run", "dev:api"], {
        cwd: workspaceRoot,
        shell: isWin,
        env: { ...process.env, PORT: port },
        stdio: "inherit",
      });

      child.on("error", (err) => {
        console.error("[vite] فشل تشغيل الـ API:", err);
        console.error(
          "[vite] جرّب: corepack pnpm --filter @workspace/api-server exec tsx ./src/index.ts من جذر المشروع",
        );
      });

      const shutdown = () => {
        if (!child?.pid) return;
        try {
          if (isWin) {
            execSync(`taskkill /pid ${child.pid} /f /t`, { stdio: "ignore" });
          } else {
            child.kill("SIGTERM");
          }
        } catch {
          /* ignore */
        }
        child = null;
      };

      process.once("SIGINT", shutdown);
      process.once("SIGTERM", shutdown);
      process.once("exit", shutdown);
    },
  };
}
