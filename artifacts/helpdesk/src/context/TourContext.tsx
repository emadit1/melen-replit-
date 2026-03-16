import React, { createContext, useContext, useState, useCallback, useEffect } from "react";
import { useAuth } from "./AuthContext";

export interface TourStep {
  id: string;
  title: string;
  description: string;
  targetSelector: string;
  navigateTo?: string;
  position?: "top" | "bottom" | "left" | "right";
  optional?: boolean;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: "whatsapp-setup",
    title: "1. ربط واتساب",
    description: "أدخل بيانات واتساب API الخاصة بك: Phone Number ID, Access Token, Verify Token لربط النظام بحسابك على واتساب.",
    targetSelector: "[data-tour='whatsapp-settings']",
    navigateTo: "/settings",
    position: "left",
  },
  {
    id: "create-department",
    title: "2. إنشاء أول قسم",
    description: "أنشئ قسماً لتنظيم التذاكر والمحادثات. مثال: قسم المبيعات، قسم الدعم الفني.",
    targetSelector: "[data-tour='create-department']",
    navigateTo: "/departments",
    position: "bottom",
  },
  {
    id: "add-agent",
    title: "3. إضافة أول وكيل",
    description: "أضف وكيل دعم ليتمكن من الرد على العملاء والتعامل مع التذاكر.",
    targetSelector: "[data-tour='add-user']",
    navigateTo: "/users",
    position: "bottom",
  },
  {
    id: "test-message",
    title: "4. إرسال رسالة تجريبية",
    description: "أدخل رقم اختبار واضغط إرسال للتأكد من عمل الاتصال بـ واتساب.",
    targetSelector: "[data-tour='send-test']",
    navigateTo: "/settings",
    position: "top",
  },
  {
    id: "business-hours",
    title: "5. ضبط ساعات الدوام",
    description: "حدد ساعات العمل وأيام الدوام لتفعيل الردود التلقائية خارج أوقات العمل.",
    targetSelector: "[data-tour='business-hours']",
    navigateTo: "/settings",
    position: "top",
  },
  {
    id: "knowledge-base",
    title: "6. رفع أول مقالة في قاعدة المعرفة",
    description: "أضف مقالات مساعدة ليتمكن سند والوكلاء من الإجابة على أسئلة العملاء بسرعة. (اختياري)",
    targetSelector: "[data-tour='add-article']",
    navigateTo: "/knowledge-base",
    position: "bottom",
    optional: true,
  },
];

interface TourContextType {
  isActive: boolean;
  currentStep: number;
  steps: TourStep[];
  completedSteps: string[];
  showWelcome: boolean;
  startTour: () => void;
  nextStep: () => void;
  prevStep: () => void;
  skipTour: () => void;
  resetTour: () => void;
  dismissWelcome: () => void;
  goToStep: (index: number) => void;
}

const TourContext = createContext<TourContextType | undefined>(undefined);

function getTourStorageKey(userId: number) {
  return `melen_tour_${userId}`;
}

export function TourProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [isActive, setIsActive] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<string[]>([]);
  const [showWelcome, setShowWelcome] = useState(false);

  useEffect(() => {
    if (user && user.role === "admin") {
      const key = getTourStorageKey(user.id);
      const stored = localStorage.getItem(key);
      if (stored) {
        try {
          const data = JSON.parse(stored);
          setCompletedSteps(data.completedSteps || []);
          if (!data.dismissed && !data.tourCompleted) {
            setShowWelcome(true);
          }
        } catch {
          setShowWelcome(true);
        }
      } else {
        setShowWelcome(true);
      }
    }
  }, [user]);

  const saveTourState = useCallback((updates: Record<string, any>) => {
    if (!user) return;
    const key = getTourStorageKey(user.id);
    const stored = localStorage.getItem(key);
    let data: Record<string, any> = {};
    try {
      data = stored ? JSON.parse(stored) : {};
    } catch {}
    const newData = { ...data, ...updates };
    localStorage.setItem(key, JSON.stringify(newData));
  }, [user]);

  const startTour = useCallback(() => {
    setShowWelcome(false);
    setIsActive(true);
    setCurrentStep(0);
    saveTourState({ dismissed: true });
  }, [saveTourState]);

  const nextStep = useCallback(() => {
    const step = TOUR_STEPS[currentStep];
    if (step) {
      const newCompleted = [...completedSteps, step.id].filter((v, i, a) => a.indexOf(v) === i);
      setCompletedSteps(newCompleted);
      saveTourState({ completedSteps: newCompleted });
    }
    if (currentStep < TOUR_STEPS.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      setIsActive(false);
      saveTourState({ tourCompleted: true, completedSteps: TOUR_STEPS.map(s => s.id) });
    }
  }, [currentStep, completedSteps, saveTourState]);

  const prevStep = useCallback(() => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  }, [currentStep]);

  const skipTour = useCallback(() => {
    setIsActive(false);
    setShowWelcome(false);
    saveTourState({ dismissed: true });
  }, [saveTourState]);

  const resetTour = useCallback(() => {
    setCompletedSteps([]);
    setCurrentStep(0);
    setIsActive(false);
    setShowWelcome(true);
    if (user) {
      localStorage.removeItem(getTourStorageKey(user.id));
    }
  }, [user]);

  const dismissWelcome = useCallback(() => {
    setShowWelcome(false);
    saveTourState({ dismissed: true });
  }, [saveTourState]);

  const goToStep = useCallback((index: number) => {
    if (index >= 0 && index < TOUR_STEPS.length) {
      setCurrentStep(index);
    }
  }, []);

  return (
    <TourContext.Provider value={{
      isActive,
      currentStep,
      steps: TOUR_STEPS,
      completedSteps,
      showWelcome,
      startTour,
      nextStep,
      prevStep,
      skipTour,
      resetTour,
      dismissWelcome,
      goToStep,
    }}>
      {children}
    </TourContext.Provider>
  );
}

export function useTour() {
  const context = useContext(TourContext);
  if (context === undefined) {
    throw new Error("useTour must be used within a TourProvider");
  }
  return context;
}
