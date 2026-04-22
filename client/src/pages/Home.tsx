import { DashboardProvider, useDashboard } from "@/components/dashboard/DashboardContext";
import DashboardLayout from "@/components/DashboardLayout";
import { LandingOverview } from "@/components/dashboard/LandingOverview";
import { InboundAnalysis } from "@/components/dashboard/InboundAnalysis";
import { LiveMonitor } from "@/components/dashboard/LiveMonitor";
import { SessionVault } from "@/components/dashboard/SessionVault";
import { SessionReviewWorkspace } from "@/components/dashboard/SessionReviewWorkspace";
import { AdminConsole } from "@/components/dashboard/AdminConsole";
import { CollaborationSurface } from "@/components/dashboard/CollaborationSurface";
import type { LucideIcon } from "lucide-react";

type HomeDashboardNavItem = {
  icon: LucideIcon;
  label: string;
  path: string;
  badge: string;
};

type HomeProps = {
  mode: "overview" | "live" | "history" | "admin" | "review";
  navItems: readonly HomeDashboardNavItem[];
  routeSessionId?: number;
};

export default function Home(props: HomeProps) {
  return (
    <DashboardProvider mode={props.mode} routeSessionId={props.routeSessionId}>
      <HomeContent {...props} />
    </DashboardProvider>
  );
}

function HomeContent({ mode, navItems }: HomeProps) {
  const { session } = useDashboard();

  return (
    <DashboardLayout
      navItems={navItems}
      title="True Intent Analyzer"
      eyebrow={
        mode === "admin" 
          ? "Admin Intelligence Console" 
          : mode === "review" 
            ? "Session Review Workspace" 
            : "Conversation Intelligence Grid"
      }
    >
      <div className="mx-auto max-w-[1600px] space-y-6">
        <LandingOverview />

        {mode === "overview" && (
          <div className="grid gap-6">
            <div className="grid gap-6 lg:grid-cols-2">
              <InboundAnalysis />
              <SessionVault />
            </div>
          </div>
        )}

        {mode === "live" && <LiveMonitor />}

        {(mode === "history" || (mode === "overview" && session)) && (
          <div className="grid gap-6">
            <SessionReviewWorkspace />
            <CollaborationSurface />
          </div>
        )}

        {mode === "review" && (
          <div className="grid gap-6">
             <SessionReviewWorkspace />
             <CollaborationSurface />
          </div>
        )}

        {mode === "admin" && <AdminConsole />}
      </div>
    </DashboardLayout>
  );
}
