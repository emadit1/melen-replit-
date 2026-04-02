const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

function getHeaders(): Record<string, string> {
  const token = localStorage.getItem("auth_token");
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (token) h["Authorization"] = `Bearer ${token}`;
  return h;
}

/** يستخرج نصاً مقروءاً من detail طويل (JSON مزود الذكاء) — يمنع عرض `عذراً، {` في الواجهة */
function humanizeStreamHttpError(e: { message?: string; detail?: string }): string {
  const base = (e.message || "خطأ في الطلب").trim();
  const d = typeof e.detail === "string" ? e.detail.trim() : "";
  if (!d) return base;
  if (d.startsWith("{")) {
    try {
      const j = JSON.parse(d) as { error?: { message?: string; status?: string }; message?: string };
      const inner = j.error?.message || j.message;
      if (inner && typeof inner === "string" && inner.length < 2000) {
        return `${base}: ${inner}`;
      }
    } catch {
      /* ليس JSON صالحاً */
    }
    const oneLine = d.replace(/\s+/g, " ").trim();
    return `${base}: ${oneLine.length > 420 ? `${oneLine.slice(0, 420)}…` : oneLine}`;
  }
  const short = d.length > 480 ? `${d.slice(0, 480)}…` : d;
  return `${base}: ${short}`;
}

export async function apiFetch<T = unknown>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}/api${path}`, {
    ...options,
    headers: { ...getHeaders(), ...options?.headers },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(humanizeStreamHttpError(err as { message?: string; detail?: string }));
  }
  return res.json();
}

interface SSEData {
  done?: boolean;
  content?: string;
  error?: boolean;
  /** رسالة خطأ مقروءة من الخادم (يفضّلها على تضمين JSON داخل content) */
  message?: string;
}

export async function apiStream(
  path: string,
  body: unknown,
  onChunk: (text: string) => void,
  onDone: () => void,
) {
  const res = await fetch(`${BASE}/api${path}`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(humanizeStreamHttpError(err as { message?: string; detail?: string }));
  }
  const reader = res.body?.getReader();
  const decoder = new TextDecoder();
  if (!reader) {
    onDone();
    return;
  }

  /** تجميع أحداث SSE حتى `\n\n` — يمنع كسر JSON عند تقسيم الحزم على الشبكة */
  let eventBuffer = "";

  const handlePayload = (payload: string) => {
    const trimmed = payload.trim();
    if (!trimmed) return;
    let data: SSEData;
    try {
      data = JSON.parse(trimmed) as SSEData;
    } catch {
      return;
    }
    if (data.done) {
      onDone();
      return true as const;
    }
    if (data.error) {
      if (typeof data.message === "string" && data.message.trim()) {
        throw new Error(data.message.trim());
      }
      if (typeof data.content === "string" && data.content.includes("[خطأ:")) {
        const inner = data.content
          .replace(/^\s*\n*\[خطأ:\s*/i, "")
          .replace(/\]\s*$/, "")
          .trim();
        throw new Error(inner || "فشل توليد الرد من مزود الذكاء");
      }
      throw new Error("فشل توليد الرد من مزود الذكاء");
    }
    if (typeof data.content === "string" && data.content.length > 0) {
      onChunk(data.content);
    }
    return undefined;
  };

  const processEventBlock = (block: string) => {
    const lines = block.split("\n");
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith("data:")) {
        dataLines.push(line.startsWith("data: ") ? line.slice(6) : line.slice(5));
      }
    }
    if (dataLines.length === 0) return undefined;
    return handlePayload(dataLines.join("\n"));
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    eventBuffer += decoder.decode(value, { stream: true });

    let sep: number;
    while ((sep = eventBuffer.indexOf("\n\n")) !== -1) {
      const block = eventBuffer.slice(0, sep);
      eventBuffer = eventBuffer.slice(sep + 2);
      const finished = processEventBlock(block);
      if (finished === true) return;
    }
  }

  const tail = eventBuffer.trim();
  if (tail) {
    const finished = processEventBlock(tail);
    if (finished === true) return;
  }

  onDone();
}
