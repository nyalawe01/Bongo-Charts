"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  Award,
  BarChart3,
  Database,
  ExternalLink,
  History,
  Layers,
  LayoutDashboard,
  ListMusic,
  LogOut,
  Radio,
  RefreshCw,
  ScrollText,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";
import {
  DashboardSidebarLayout,
  type NavGroupData,
  type NavItemData,
} from "@/components/ui/dashboard-sidebar";
import { OverviewSection } from "@/components/admin/OverviewSection";
import { PerformanceIntelligenceSection } from "@/components/admin/PerformanceIntelligenceSection";
import { ContentIntelligenceSection } from "@/components/admin/ContentIntelligenceSection";
import { DataInfrastructureSection } from "@/components/admin/DataInfrastructureSection";
import { ChartsAdminSection } from "@/components/admin/ChartsAdminSection";
import { SettingsAdminSection } from "@/components/admin/SettingsAdminSection";
import { ProfileSubmissionsSection } from "@/components/admin/ProfileSubmissionsSection";

export function AdminDashboardShell({
  userEmail,
  userRole,
  pendingMatches,
  pendingSubmissions = 0,
}: {
  userEmail: string;
  userRole: string;
  pendingMatches: number;
  pendingSubmissions?: number;
}) {
  const router = useRouter();
  const [activeId, setActiveId] = useState("overview");

  const navGroups: NavGroupData[] = [
    {
      heading: "Workspace",
      items: [
        { id: "search", title: "Quick Search", icon: Search, shortcut: "⌘K" },
        { id: "overview", title: "Overview", icon: LayoutDashboard },
        { id: "activity", title: "Activity", icon: Activity },
        {
          id: "submissions",
          title: "Profile Submissions",
          icon: UserPlus,
          badge: pendingSubmissions > 0 ? pendingSubmissions : undefined,
        },
      ],
    },
    {
      heading: "Charts",
      items: [
        { id: "chart-management", title: "Chart Management", icon: ListMusic },
        { id: "chart-entries", title: "Chart Entries", icon: Layers },
        { id: "chart-history", title: "Chart History", icon: History },
      ],
    },
    {
      heading: "Intelligence",
      items: [
        { id: "performance", title: "Performance Intelligence", icon: TrendingUp },
        { id: "dsp-analytics", title: "DSP Analytics", icon: BarChart3 },
        { id: "flagship-analytics", title: "Flagship Analytics", icon: Award },
        { id: "chart-records", title: "Chart Records", icon: ScrollText },
      ],
    },
    {
      heading: "Content",
      items: [
        { id: "content-intelligence", title: "Content Intelligence", icon: Sparkles },
      ],
    },
    {
      heading: "Data Infrastructure",
      items: [
        { id: "data-sources", title: "Data Sources", icon: Database },
        { id: "automated-ingestion", title: "Automated Ingestion", icon: RefreshCw },
        { id: "ingestion-logs", title: "Ingestion Logs", icon: ScrollText },
        {
          id: "data-quality",
          title: "Data Quality",
          icon: ShieldCheck,
          badge: pendingMatches > 0 ? pendingMatches : undefined,
        },
      ],
    },
    {
      heading: "Settings",
      items: [
        { id: "users", title: "Users & Permissions", icon: Users },
        { id: "settings", title: "General Settings", icon: Settings },
      ],
    },
  ];

  const bottomItems: NavItemData[] = [
    { id: "live-site", title: "Public Chart Site", icon: ExternalLink },
    { id: "logout", title: "Sign Out", icon: LogOut },
  ];

  const handleSelect = async (id: string) => {
    if (id === "live-site") {
      router.push("/");
      return;
    }
    if (id === "logout") {
      await fetch("/api/admin/auth/logout", { method: "POST" });
      router.refresh();
      return;
    }
    setActiveId(id);
  };

  // Silence unused import warning if Radio is kept for future DSP slots
  void Radio;

  return (
    <DashboardSidebarLayout
      workspaceName="Bongo Charts"
      workspaceSubtitle="Intelligence Platform"
      userEmail={userEmail}
      userRole={userRole}
      navGroups={navGroups}
      bottomItems={bottomItems}
      activeId={activeId}
      onSelect={handleSelect}
    >
      {(activeId === "overview" || activeId === "activity") && (
        <OverviewSection mode={activeId} onNavigate={setActiveId} />
      )}

      {activeId === "submissions" && <ProfileSubmissionsSection />}

      {(activeId === "chart-management" ||
        activeId === "chart-entries" ||
        activeId === "chart-history") && (
        <ChartsAdminSection mode={activeId} />
      )}

      {(activeId === "performance" ||
        activeId === "dsp-analytics" ||
        activeId === "flagship-analytics" ||
        activeId === "chart-records") && (
        <PerformanceIntelligenceSection mode={activeId} />
      )}

      {activeId === "content-intelligence" && <ContentIntelligenceSection />}

      {(activeId === "data-sources" ||
        activeId === "automated-ingestion" ||
        activeId === "ingestion-logs" ||
        activeId === "data-quality") && (
        <DataInfrastructureSection mode={activeId} />
      )}

      {(activeId === "users" || activeId === "settings") && (
        <SettingsAdminSection
          mode={activeId}
          userEmail={userEmail}
          userRole={userRole}
        />
      )}
    </DashboardSidebarLayout>
  );
}
