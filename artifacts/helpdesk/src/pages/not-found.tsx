import { Link } from "wouter";
import { Home, ArrowRight } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900 p-4" dir="rtl">
      <div className="text-center max-w-md">
        <div className="text-8xl font-black text-primary/20 mb-4 select-none">404</div>
        <h1 className="text-2xl font-black text-slate-800 dark:text-white mb-2">الصفحة غير موجودة</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-8 leading-relaxed">
          الصفحة التي تبحث عنها غير موجودة أو تم نقلها. تأكد من الرابط وحاول مرة أخرى.
        </p>
        <Link href="/">
          <a className="inline-flex items-center gap-2 bg-primary text-white px-6 py-3 rounded-xl font-bold shadow-lg shadow-primary/20 hover:bg-primary/90 hover:-translate-y-0.5 transition-all">
            <Home className="w-5 h-5" />
            العودة للرئيسية
            <ArrowRight className="w-4 h-4 rtl:rotate-180" />
          </a>
        </Link>
      </div>
    </div>
  );
}
