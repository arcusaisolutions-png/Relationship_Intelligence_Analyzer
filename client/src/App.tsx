import { Activity, Archive, Radar, ShieldAlert } from "lucide-react";
import { Route, Switch } from "wouter";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";

const navItems = [
  { icon: Radar, label: "Operations", path: "/", badge: "Core" },
  { icon: Activity, label: "Live Monitor", path: "/live", badge: "Stream" },
  { icon: Archive, label: "Session Vault", path: "/history", badge: "Archive" },
  { icon: ShieldAlert, label: "Admin Intel", path: "/admin", badge: "Admin" },
] as const;

function Router() {
  return (
    <Switch>
      <Route path="/">
        <Home mode="overview" navItems={navItems} />
      </Route>
      <Route path="/live">
        <Home mode="live" navItems={navItems} />
      </Route>
      <Route path="/history">
        <Home mode="history" navItems={navItems} />
      </Route>
      <Route path="/admin">
        <Home mode="admin" navItems={navItems} />
      </Route>
      <Route path="/sessions/:sessionId">
        {(params: { sessionId: string }) => {
          const numericSessionId = Number(params.sessionId);
          if (!Number.isFinite(numericSessionId) || numericSessionId <= 0) {
            return <NotFound />;
          }
          return <Home mode="review" navItems={navItems} routeSessionId={numericSessionId} />;
        }}
      </Route>
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark">
        <TooltipProvider>
          <Toaster richColors position="top-right" />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
