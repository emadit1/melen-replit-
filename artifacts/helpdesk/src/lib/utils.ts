import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRelativeTime(dateString?: string | Date | null): string {
  if (!dateString) return "";
  const date = new Date(dateString);
  const now = new Date();
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);
  
  if (diffInSeconds < 60) return "الآن";
  if (diffInSeconds < 3600) return `منذ ${Math.floor(diffInSeconds / 60)} دقيقة`;
  if (diffInSeconds < 86400) return `منذ ${Math.floor(diffInSeconds / 3600)} ساعة`;
  if (diffInSeconds < 604800) return `منذ ${Math.floor(diffInSeconds / 86400)} يوم`;
  
  return date.toLocaleDateString('ar-SA');
}

export function getStatusColor(status: string | undefined): string {
  switch (status) {
    case 'open': return 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-500/20 dark:text-blue-400 dark:border-blue-500/30';
    case 'progress': return 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/20 dark:text-amber-400 dark:border-amber-500/30';
    case 'waiting': return 'bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-500/20 dark:text-purple-400 dark:border-purple-500/30';
    case 'closed': return 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-400 dark:border-emerald-500/30';
    case 'resolved': return 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-400 dark:border-emerald-500/30';
    default: return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/20 dark:text-slate-400 dark:border-slate-500/30';
  }
}

export function getStatusLabel(status: string | undefined): string {
  switch (status) {
    case 'open': return 'مفتوحة';
    case 'progress': return 'قيد المعالجة';
    case 'waiting': return 'بانتظار العميل';
    case 'closed': return 'مغلقة';
    case 'resolved': return 'محلولة';
    default: return status || 'غير معروف';
  }
}

export function getPriorityLabel(priority: string | undefined): string {
  switch (priority) {
    case 'low': return 'منخفضة';
    case 'normal': return 'عادية';
    case 'high': return 'عالية';
    case 'urgent': return 'عاجلة';
    default: return priority || 'غير معروف';
  }
}

export function getPriorityColor(priority: string | undefined): string {
  switch (priority) {
    case 'low': return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/20 dark:text-slate-400';
    case 'normal': return 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-500/20 dark:text-blue-400';
    case 'high': return 'bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-500/20 dark:text-orange-400';
    case 'urgent': return 'bg-red-100 text-red-700 border-red-200 dark:bg-red-500/20 dark:text-red-400';
    default: return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/20 dark:text-slate-400';
  }
}
