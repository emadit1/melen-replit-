import React, { useEffect, useState, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useLocation } from "wouter";
import { useTour } from "@/context/TourContext";
import { X, ChevronLeft, ChevronRight, Sparkles, CheckCircle2, PartyPopper } from "lucide-react";

function WelcomeModal() {
  const { showWelcome, startTour, dismissWelcome } = useTour();

  if (!showWelcome) return null;

  return createPortal(
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm"
        onClick={dismissWelcome}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 20 }}
          transition={{ type: "spring", duration: 0.5 }}
          className="bg-white dark:bg-slate-800 rounded-3xl shadow-2xl max-w-md w-full mx-4 overflow-hidden"
          onClick={e => e.stopPropagation()}
        >
          <div className="bg-gradient-to-br from-primary to-[#FF7A52] p-8 text-center">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center mb-4">
              <Sparkles className="w-8 h-8 text-white" />
            </div>
            <h2 className="text-2xl font-black text-white mb-2">مرحباً بك في ميلين!</h2>
            <p className="text-white/80 text-sm">نظام خدمة العملاء المتكامل</p>
          </div>

          <div className="p-6 text-center" dir="rtl">
            <p className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed mb-6">
              هل تريد جولة إرشادية سريعة لإعداد النظام؟ سنساعدك خطوة بخطوة في ربط واتساب، إنشاء الأقسام، وإضافة فريقك.
            </p>

            <div className="flex flex-col gap-3">
              <button
                onClick={startTour}
                className="w-full bg-primary text-white py-3 rounded-xl font-bold text-sm shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all hover:-translate-y-0.5"
              >
                ابدأ الجولة الإرشادية
              </button>
              <button
                onClick={dismissWelcome}
                className="w-full text-slate-500 py-2 rounded-xl font-medium text-sm hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors"
              >
                تخطي - أعرف طريقي
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body
  );
}

function CompletionModal({ onClose }: { onClose: () => void }) {
  return createPortal(
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 20 }}
          transition={{ type: "spring", duration: 0.5 }}
          className="bg-white dark:bg-slate-800 rounded-3xl shadow-2xl max-w-md w-full mx-4 overflow-hidden"
          onClick={e => e.stopPropagation()}
        >
          <div className="bg-gradient-to-br from-green-500 to-emerald-600 p-8 text-center">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center mb-4">
              <PartyPopper className="w-8 h-8 text-white" />
            </div>
            <h2 className="text-2xl font-black text-white mb-2">جاهز للعمل!</h2>
          </div>

          <div className="p-6 text-center" dir="rtl">
            <div className="flex items-center justify-center gap-2 mb-4">
              <CheckCircle2 className="w-5 h-5 text-green-500" />
              <span className="text-green-600 font-bold">اكتملت الجولة الإرشادية</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed mb-6">
              أنت جاهز لاستقبال العملاء! يمكنك العودة للإعدادات في أي وقت لتعديل أو إعادة الجولة.
            </p>

            <div className="grid grid-cols-2 gap-2 mb-6">
              <a href="/inbox" className="block p-3 rounded-xl bg-slate-50 dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 transition-colors text-center">
                <span className="text-sm font-bold text-slate-700 dark:text-white">صندوق الوارد</span>
              </a>
              <a href="/tickets" className="block p-3 rounded-xl bg-slate-50 dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 transition-colors text-center">
                <span className="text-sm font-bold text-slate-700 dark:text-white">التذاكر</span>
              </a>
            </div>

            <button
              onClick={onClose}
              className="w-full bg-primary text-white py-3 rounded-xl font-bold text-sm shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all"
            >
              فهمت، شكراً!
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body
  );
}

function TourTooltip() {
  const { isActive, currentStep, steps, completedSteps, nextStep, prevStep, skipTour } = useTour();
  const [, navigate] = useLocation();
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const [showCompletion, setShowCompletion] = useState(false);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const retryRef = useRef<number>(0);

  const step = steps[currentStep];
  const progress = ((currentStep + 1) / steps.length) * 100;

  const findTarget = useCallback(() => {
    if (!step) return null;
    return document.querySelector(step.targetSelector);
  }, [step]);

  useEffect(() => {
    if (!isActive || !step) return;

    const navigateAndFind = () => {
      const target = findTarget();
      if (target) {
        const rect = target.getBoundingClientRect();
        setTargetRect(rect);
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        retryRef.current = 0;
        return;
      }

      if (step.navigateTo && retryRef.current === 0) {
        navigate(step.navigateTo);
        retryRef.current = 1;
      }
    };

    navigateAndFind();

    const interval = setInterval(() => {
      const target = findTarget();
      if (target) {
        const rect = target.getBoundingClientRect();
        setTargetRect(rect);
      } else {
        setTargetRect(null);
      }
    }, 500);

    const timeout = setTimeout(navigateAndFind, 600);

    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [isActive, currentStep, step, findTarget, navigate]);

  const handleNext = () => {
    if (currentStep === steps.length - 1) {
      setShowCompletion(true);
      nextStep();
    } else {
      nextStep();
    }
  };

  if (showCompletion) {
    return <CompletionModal onClose={() => setShowCompletion(false)} />;
  }

  if (!isActive || !step) return null;

  const getTooltipPosition = (): React.CSSProperties => {
    if (!targetRect) {
      return {
        position: "fixed",
        top: "50%",
        left: "50%",
        transform: "translate(-50%, -50%)",
      };
    }

    const pos = step.position || "bottom";
    const gap = 16;

    switch (pos) {
      case "top":
        return {
          position: "fixed",
          top: targetRect.top - gap,
          left: targetRect.left + targetRect.width / 2,
          transform: "translate(-50%, -100%)",
        };
      case "bottom":
        return {
          position: "fixed",
          top: targetRect.bottom + gap,
          left: targetRect.left + targetRect.width / 2,
          transform: "translate(-50%, 0)",
        };
      case "left":
        return {
          position: "fixed",
          top: targetRect.top + targetRect.height / 2,
          left: targetRect.left - gap,
          transform: "translate(-100%, -50%)",
        };
      case "right":
        return {
          position: "fixed",
          top: targetRect.top + targetRect.height / 2,
          left: targetRect.right + gap,
          transform: "translate(0, -50%)",
        };
      default:
        return {
          position: "fixed",
          top: targetRect.bottom + gap,
          left: targetRect.left + targetRect.width / 2,
          transform: "translate(-50%, 0)",
        };
    }
  };

  return createPortal(
    <>
      <div className="fixed inset-0 z-[9990]" onClick={skipTour} />

      {targetRect && (
        <div
          className="fixed z-[9991] pointer-events-none"
          style={{
            top: targetRect.top - 6,
            left: targetRect.left - 6,
            width: targetRect.width + 12,
            height: targetRect.height + 12,
            borderRadius: 16,
            boxShadow: "0 0 0 9999px rgba(0,0,0,0.5), 0 0 20px rgba(232,92,54,0.3)",
            border: "2px solid rgba(232,92,54,0.6)",
            transition: "all 0.3s ease",
          }}
        />
      )}

      <motion.div
        ref={tooltipRef}
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        key={currentStep}
        className="z-[9992] bg-white dark:bg-slate-800 rounded-2xl shadow-2xl border border-slate-100 dark:border-slate-700 w-80 overflow-hidden"
        style={getTooltipPosition()}
        dir="rtl"
      >
        <div className="px-4 pt-4 pb-2">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-bold text-primary">{currentStep + 1} / {steps.length}</span>
            <button onClick={skipTour} className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors">
              <X className="w-4 h-4 text-slate-400" />
            </button>
          </div>

          <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-1.5 mb-3">
            <motion.div
              className="bg-primary h-1.5 rounded-full"
              initial={{ width: 0 }}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.3 }}
            />
          </div>
        </div>

        <div className="px-4 pb-3">
          <h4 className="font-bold text-slate-800 dark:text-white text-sm mb-1">{step.title}</h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{step.description}</p>
          {step.optional && (
            <span className="inline-block mt-1 text-[10px] font-bold text-amber-600 bg-amber-50 dark:bg-amber-500/10 px-2 py-0.5 rounded-full">
              اختياري
            </span>
          )}
        </div>

        <div className="px-4 pb-4 flex items-center justify-between gap-2">
          <button
            onClick={prevStep}
            disabled={currentStep === 0}
            className="flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronRight className="w-3 h-3" />
            السابق
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={skipTour}
              className="text-xs font-medium text-slate-400 hover:text-slate-600 transition-colors"
            >
              تخطي
            </button>
            <button
              onClick={handleNext}
              className="flex items-center gap-1 bg-primary text-white px-4 py-1.5 rounded-lg text-xs font-bold hover:bg-primary/90 transition-colors shadow-sm"
            >
              {currentStep === steps.length - 1 ? "إنهاء" : "التالي"}
              <ChevronLeft className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="px-4 pb-3 flex gap-1 justify-center">
          {steps.map((s, i) => (
            <div
              key={s.id}
              className={`w-2 h-2 rounded-full transition-all ${
                i === currentStep
                  ? "bg-primary w-4"
                  : completedSteps.includes(s.id)
                  ? "bg-green-400"
                  : "bg-slate-200 dark:bg-slate-600"
              }`}
            />
          ))}
        </div>
      </motion.div>
    </>,
    document.body
  );
}

export function TourGuide() {
  return (
    <>
      <WelcomeModal />
      <TourTooltip />
    </>
  );
}
