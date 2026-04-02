import { Switch, Route, Router as WouterRouter, useLocation, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { TourProvider } from "@/context/TourContext";
import { TourGuide } from "@/components/TourGuide";
import { Layout } from "@/components/Layout";

import NotFound from "@/pages/not-found";
import Login from "@/pages/Login";
import Dashboard from "@/pages/Dashboard";
import Tickets from "@/pages/Tickets";
import Departments from "@/pages/Departments";
import Users from "@/pages/Users";
import Inbox from "@/pages/Inbox";
import Reports from "@/pages/Reports";
import Settings from "@/pages/Settings";
import Setup from "@/pages/Setup";
import AISettings from "@/pages/AISettings";
import KnowledgeBase from "@/pages/KnowledgeBase";
import Copilot from "@/pages/Copilot";
import AIDashboard from "@/pages/AIDashboard";
import Automation from "@/pages/Automation";
import Integrations from "@/pages/Integrations";
import Portal from "@/pages/Portal";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ProtectedRoute({ component: Component, ...rest }: any) {
  const { user, isLoading } = useAuth();
  
  if (isLoading) {
    return <div className="flex h-screen items-center justify-center bg-background"><div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div></div>;
  }
  
  if (!user) {
    return <Redirect to="/login" />;
  }
  
  return (
    <Layout>
      <Component {...rest} />
    </Layout>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      <Route path="/setup" component={Setup} />
      
      <Route path="/">
        {() => <ProtectedRoute component={Dashboard} />}
      </Route>
      <Route path="/tickets">
        {() => <ProtectedRoute component={Tickets} />}
      </Route>
      <Route path="/departments">
        {() => <ProtectedRoute component={Departments} />}
      </Route>
      <Route path="/users">
        {() => <ProtectedRoute component={Users} />}
      </Route>
      <Route path="/inbox">
        {() => <ProtectedRoute component={Inbox} />}
      </Route>
      <Route path="/reports">
        {() => <ProtectedRoute component={Reports} />}
      </Route>
      <Route path="/settings">
        {() => <ProtectedRoute component={Settings} />}
      </Route>
      <Route path="/ai-settings">
        {() => <ProtectedRoute component={AISettings} />}
      </Route>
      <Route path="/knowledge-base">
        {() => <ProtectedRoute component={KnowledgeBase} />}
      </Route>
      <Route path="/knowledge_base">
        {() => <Redirect to="/knowledge-base" />}
      </Route>
      <Route path="/copilot">
        {() => <ProtectedRoute component={Copilot} />}
      </Route>
      <Route path="/ai-dashboard">
        {() => <ProtectedRoute component={AIDashboard} />}
      </Route>
      <Route path="/automation">
        {() => <ProtectedRoute component={Automation} />}
      </Route>
      <Route path="/integrations">
        {() => <ProtectedRoute component={Integrations} />}
      </Route>
      <Route path="/portal" component={Portal} />
      
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <TourProvider>
            <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
              <Router />
              <TourGuide />
            </WouterRouter>
            <Toaster />
          </TourProvider>
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
