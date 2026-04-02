import React, { useState, useEffect, useMemo } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/context/AuthContext";
import {
  useListNotifications,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useGetSettings,
  getListNotificationsQueryKey,
} from "@workspace/api-client-react";
import type { Notification, Settings as SettingsType } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { canAccessNavHref } from "@workspace/department-permissions";
import { 
  LayoutDashboard, 
  Ticket, 
  Building2, 
  Users, 
  MessageCircle, 
  BarChart3, 
  Settings, 
  Search, 
  Bell, 
  LogOut,
  Menu,
  X,
  Moon,
  Sun,
  Bot,
  BookOpen,
  Sparkles,
  TrendingUp,
  Zap,
  Webhook,
  AtSign,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

const navItems = [
  { href: "/", label: "لوحة التحكم", icon: LayoutDashboard },
  { href: "/tickets", label: "التذاكر", icon: Ticket },
  { href: "/inbox", label: "صندوق الوارد", icon: MessageCircle },
  { href: "/copilot", label: "المساعد سند", icon: Bot },
  { href: "/departments", label: "الأقسام", icon: Building2 },
  { href: "/users", label: "المستخدمين", icon: Users },
  { href: "/knowledge-base", label: "قاعدة المعرفة", icon: BookOpen },
  { href: "/ai-dashboard", label: "تتبع الذكاء", icon: TrendingUp },
  { href: "/reports", label: "التقارير", icon: BarChart3 },
  { href: "/automation", label: "الأتمتة", icon: Zap },
  { href: "/integrations", label: "التكاملات", icon: Webhook },
  { href: "/ai-settings", label: "إعدادات الذكاء", icon: Sparkles },
  { href: "/settings", label: "الإعدادات", icon: Settings },
];

function getNotifIcon(type: string | undefined) {
  switch (type) {
    case "mention": return AtSign;
    case "sla_warning": case "sla_breach": return AlertCircle;
    case "assignment": return Users;
    case "conversation": case "whatsapp": return MessageCircle;
    default: return Ticket;
  }
}

export function Layout({ children }: { children: React.ReactNode }) {
  const [location, navigate] = useLocation();
  const { user, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(() => document.documentElement.classList.contains("dark"));
  const [globalSearch, setGlobalSearch] = useState("");
  const queryClient = useQueryClient();

  const { data: settingsData } = useGetSettings();
  const brandLogo = settingsData?.brand_logo || "";
  const brandName = settingsData?.brand_name || "melen";

  const { data: notifications, refetch: refetchNotifs } = useListNotifications(
    { unread_only: true },
    {
      query: {
        queryKey: getListNotificationsQueryKey({ unread_only: true }),
        refetchInterval: 30000,
      },
    },
  );
  const markAllRead = useMarkAllNotificationsRead();
  const markOneRead = useMarkNotificationRead();

  const notifList = Array.isArray(notifications) ? (notifications as Notification[]) : [];
  const unreadCount = notifList.length;

  const visibleNavItems = useMemo(() => {
    if (!user) return navItems;
    return navItems.filter((item) =>
      canAccessNavHref(user.role, user.department_permissions ?? null, item.href),
    );
  }, [user]);

  const handleMarkAllRead = async () => {
    try {
      await markAllRead.mutateAsync();
      refetchNotifs();
    } catch {}
  };

  const handleNotifClick = async (notif: Notification) => {
    if (!notif.read) {
      try {
        await markOneRead.mutateAsync({ id: notif.id });
        refetchNotifs();
      } catch {}
    }
    setShowNotifications(false);
    if (notif.ticket_id) {
      navigate(`/tickets?selected=${notif.ticket_id}`);
    } else if (notif.type === "conversation" || notif.type === "whatsapp") {
      navigate("/inbox");
    }
  };

  const toggleDarkMode = () => {
    const newDarkMode = !isDarkMode;
    setIsDarkMode(newDarkMode);
    if (newDarkMode) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  };

  return (
    <div className="flex h-screen bg-background overflow-hidden font-sans text-foreground" dir="rtl">
      
      <aside className="hidden lg:flex w-64 flex-col bg-[#111827] text-slate-300 relative z-20 shadow-2xl border-l border-slate-800">
        <div className="h-20 flex items-center px-6 border-b border-white/10 gap-3">
          {brandLogo ? (
            <img src={brandLogo} alt={brandName} className="w-10 h-10 rounded-xl object-contain bg-white/10 p-1" />
          ) : (
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-[#FF7A52] flex items-center justify-center font-black text-white text-xl shadow-[0_0_20px_rgba(232,92,54,0.4)]">
              {brandName?.charAt(0) || "م"}
            </div>
          )}
          <span className="font-black text-2xl text-white tracking-tight">{brandName}</span>
        </div>
        
        <nav className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
            return (
              <Link 
                key={item.href} 
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 group relative",
                  isActive 
                    ? "bg-primary/10 text-white font-bold" 
                    : "hover:bg-white/5 hover:text-white font-medium"
                )}
              >
                {isActive && (
                  <motion.div 
                    layoutId="activeNav" 
                    className="absolute inset-0 bg-primary/15 rounded-xl border border-primary/30" 
                    transition={{ type: "spring", stiffness: 300, damping: 30 }}
                  />
                )}
                <item.icon className={cn("w-5 h-5 relative z-10 transition-colors", isActive ? "text-primary" : "text-slate-400 group-hover:text-white")} />
                <span className="relative z-10">{item.label}</span>
                
                {item.href === "/inbox" && unreadCount > 0 && (
                  <span className="relative z-10 ms-auto bg-primary text-white text-xs font-bold px-2 py-0.5 rounded-full shadow-lg shadow-primary/30">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10">
          <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white/5 border border-white/10">
            <img 
              src={user?.avatar_url || `${import.meta.env.BASE_URL}images/avatar-placeholder.png`} 
              alt={user?.full_name}
              className="w-10 h-10 rounded-full border-2 border-slate-700 object-cover"
              onError={(e) => {
                e.currentTarget.src = `https://ui-avatars.com/api/?name=${user?.full_name || 'U'}&background=random`;
              }}
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-white truncate">{user?.full_name}</p>
              <p className="text-xs text-slate-400 truncate">{user?.role === 'admin' ? 'مدير نظام' : user?.role === 'supervisor' ? 'مشرف' : 'وكيل دعم'}</p>
            </div>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        <header className="h-20 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-4 lg:px-8 z-30 shrink-0 shadow-sm">
          <div className="flex items-center gap-4">
            <button 
              className="lg:hidden p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-xl font-bold text-slate-800 dark:text-white hidden sm:block">
              {navItems.find(i => location === i.href || (i.href !== "/" && location.startsWith(i.href)))?.label || "نظام الدعم"}
            </h1>
          </div>

          <div className="flex items-center gap-4">
            <form className="relative hidden md:block w-64" onSubmit={(e) => { e.preventDefault(); if (globalSearch.trim()) { navigate(`/tickets?search=${encodeURIComponent(globalSearch.trim())}`); setGlobalSearch(""); } }}>
              <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-4 text-slate-400" />
              <input 
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="ابحث عن تذكرة، عميل..." 
                className="w-full bg-slate-100 dark:bg-slate-800 border-none rounded-full py-2.5 ps-10 pe-4 text-sm focus:ring-2 focus:ring-primary/20 focus:bg-white dark:focus:bg-slate-900 transition-all outline-none text-slate-700 dark:text-slate-200"
              />
            </form>

            <button 
              onClick={toggleDarkMode}
              className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              {isDarkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>

            <div className="relative">
              <button 
                onClick={(e) => { e.stopPropagation(); setShowNotifications(!showNotifications); }}
                className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors relative"
              >
                <Bell className="w-5 h-5" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -end-0.5 min-w-[18px] h-[18px] bg-red-500 rounded-full border-2 border-white dark:border-slate-900 flex items-center justify-center text-[10px] font-bold text-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>
              
              <AnimatePresence>
                {showNotifications && (
                  <>
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="fixed inset-0 z-[49]"
                      onClick={() => setShowNotifications(false)}
                    />
                    <motion.div 
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      className="fixed top-20 end-4 w-96 max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-slate-100 dark:border-slate-700 overflow-hidden z-[50]"
                    >
                      <div className="p-4 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
                        <h3 className="font-bold text-slate-800 dark:text-white">الإشعارات</h3>
                        {unreadCount > 0 && (
                          <button
                            onClick={handleMarkAllRead}
                            className="text-xs text-primary font-bold hover:underline"
                          >
                            تحديد الكل كمقروء
                          </button>
                        )}
                      </div>
                      <div className="max-h-80 overflow-y-auto">
                        {notifList.length > 0 ? (
                          notifList.map((notif) => {
                            const Icon = getNotifIcon(notif.type);
                            return (
                              <div
                                key={notif.id}
                                onClick={() => handleNotifClick(notif)}
                                className={cn(
                                  "p-3 mx-2 my-1 rounded-xl cursor-pointer transition-colors flex gap-3",
                                  notif.read
                                    ? "hover:bg-slate-50 dark:hover:bg-slate-700/50"
                                    : "bg-primary/5 hover:bg-primary/10"
                                )}
                              >
                                <div className={cn(
                                  "w-8 h-8 rounded-full flex items-center justify-center shrink-0",
                                  notif.type === "sla_warning" || notif.type === "sla_breach"
                                    ? "bg-red-50 dark:bg-red-500/10"
                                    : "bg-primary/10"
                                )}>
                                  <Icon className={cn("w-4 h-4", notif.type === "sla_warning" || notif.type === "sla_breach" ? "text-red-500" : "text-primary")} />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className={cn("text-sm text-slate-800 dark:text-white", !notif.read && "font-bold")}>{notif.title}</p>
                                  <p className="text-xs text-slate-500 mt-0.5 truncate">{notif.body}</p>
                                  {notif.created_at && (
                                    <p className="text-[10px] text-slate-400 mt-1">{new Date(notif.created_at).toLocaleString("ar-SA", { hour: "2-digit", minute: "2-digit", month: "short", day: "numeric" })}</p>
                                  )}
                                </div>
                                {!notif.read && <span className="w-2 h-2 bg-primary rounded-full mt-2 shrink-0"></span>}
                              </div>
                            );
                          })
                        ) : (
                          <div className="p-8 text-center">
                            <CheckCircle2 className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                            <p className="text-sm text-slate-500 font-medium">لا توجد إشعارات جديدة</p>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

            <button 
              onClick={logout}
              className="w-10 h-10 rounded-full bg-red-50 dark:bg-red-500/10 flex items-center justify-center text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-500/20 transition-colors"
              title="تسجيل الخروج"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 md:p-6 lg:p-8 relative pb-20 lg:pb-12">
          <AnimatePresence mode="wait">
            <motion.div
              key={location}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="h-full"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>

        <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-around p-2 pb-safe">
          {visibleNavItems.slice(0, 5).map((item) => {
            const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
            return (
              <Link key={item.href} href={item.href} className={`flex flex-col items-center p-2 rounded-xl transition-colors relative ${isActive ? "text-primary" : "text-slate-500 dark:text-slate-400"}`}>
                <item.icon className="w-5 h-5 mb-1" />
                <span className="text-[10px] font-bold">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </div>

      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 z-[30] lg:hidden backdrop-blur-sm"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside 
              initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }}
              transition={{ type: "spring", bounce: 0, duration: 0.3 }}
              className="fixed inset-y-0 start-0 w-72 bg-[#111827] z-[31] flex flex-col shadow-2xl lg:hidden"
            >
              <div className="p-6 flex items-center justify-between border-b border-white/10">
                <div className="flex items-center gap-3">
                  {brandLogo ? (
                    <img src={brandLogo} alt={brandName} className="w-8 h-8 rounded-xl object-contain bg-white/10 p-0.5" />
                  ) : (
                    <div className="w-8 h-8 rounded-xl bg-primary flex items-center justify-center font-bold text-white text-lg">{brandName?.charAt(0) || "م"}</div>
                  )}
                  <span className="font-bold text-xl text-white">{brandName}</span>
                </div>
                <button onClick={() => setMobileMenuOpen(false)} className="p-2 bg-white/5 rounded-lg text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 px-4 py-6 space-y-2 overflow-y-auto">
                {visibleNavItems.map((item) => {
                  const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
                  return (
                    <Link 
                      key={item.href} 
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(
                        "flex items-center gap-3 px-4 py-3 rounded-xl transition-colors",
                        isActive ? "bg-primary/20 text-primary font-bold" : "text-slate-300 hover:bg-white/5 hover:text-white font-medium"
                      )}
                    >
                      <item.icon className="w-5 h-5" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}