import React from "react";

type AuthShellProps = {
  title: React.ReactNode;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** شريط علوي اختياري (مثلاً حالة الخادم) */
  topSlot?: React.ReactNode;
};

export function AuthShell({ title, subtitle, children, footer, topSlot }: AuthShellProps) {
  return (
    <div className="relative min-h-[100dvh] w-full overflow-hidden bg-[#050810]">
      {/* خلفية متدرجة + شبكة */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.4]"
        style={{
          backgroundImage: `
            linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)
          `,
          backgroundSize: "48px 48px",
        }}
      />
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[520px] -translate-x-1/2 rounded-full bg-primary/25 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-32 -right-32 h-[420px] w-[420px] rounded-full bg-indigo-600/20 blur-[100px]" />
      <div className="pointer-events-none absolute top-1/3 -left-24 h-72 w-72 rounded-full bg-cyan-500/10 blur-[90px] animate-pulse" />

      <div className="relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-[1200px] flex-col-reverse items-center justify-center gap-10 px-4 py-10 sm:px-6 lg:flex-row lg:items-stretch lg:justify-between lg:gap-16 lg:px-10 lg:py-14">
        {/* هوية — تحت على الجوال بعد البطاقة */}
        <div className="flex max-w-md flex-col justify-center text-center lg:max-w-[420px] lg:text-start">
          <div className="mb-6 inline-flex items-center justify-center gap-2 self-center rounded-full border border-white/10 bg-white/[0.06] px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400 lg:self-start">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.8)]" />
            HelpDesk
          </div>
          <h2 className="text-3xl font-black leading-tight text-white sm:text-4xl lg:text-[2.75rem]">
            منصة دعم{" "}
            <span className="bg-clip-text text-transparent bg-gradient-to-l from-primary via-orange-300 to-amber-200">
              melen
            </span>
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-slate-400 sm:text-base">
            تذاكر، فريق، تقارير وذكاء اصطناعي في مكان واحد — تجربة عربية سلسة لفرق خدمة العملاء.
          </p>
          <ul className="mt-8 hidden space-y-3 text-sm text-slate-500 lg:block">
            <li className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/5 text-xs text-primary">✓</span>
              لوحة تحكم موحّدة للتذاكر والمحادثات
            </li>
            <li className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/5 text-xs text-primary">✓</span>
              أمان الجلسات وتعدد المستخدمين
            </li>
          </ul>
        </div>

        {/* بطاقة النموذج — أولاً على الجوال */}
        <div className="w-full max-w-[440px] shrink-0 lg:pt-4">
          <div className="rounded-[1.5rem] border border-white/[0.12] bg-gradient-to-b from-white/[0.09] to-white/[0.02] p-1 shadow-[0_0_0_1px_rgba(255,255,255,0.06),0_32px_80px_-24px_rgba(0,0,0,0.75)] backdrop-blur-xl">
            <div className="rounded-[1.35rem] bg-[#0a0f1a]/90 px-6 py-8 sm:px-8 sm:py-9">
              <header className="mb-6 text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-[#9a3412] shadow-lg shadow-primary/30 ring-1 ring-white/20">
                  <span className="text-xl font-black text-white">م</span>
                </div>
                <h1 className="text-xl font-black text-white sm:text-2xl">{title}</h1>
                {subtitle ? (
                  <p className="mt-2 text-sm font-medium leading-relaxed text-slate-400">{subtitle}</p>
                ) : null}
              </header>

              {topSlot}

              {children}
            </div>
          </div>

          {footer ? (
            <div className="mt-8 text-center text-sm text-slate-500">{footer}</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
