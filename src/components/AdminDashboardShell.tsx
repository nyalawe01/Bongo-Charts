"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  LayoutDashboard,
  Sliders,
  PlayCircle,
  Radio,
  Mail,
  ExternalLink,
  LogOut,
} from "lucide-react";
import {
  DashboardSidebarLayout,
  type NavGroupData,
  type NavItemData,
} from "@/components/ui/dashboard-sidebar";
import { AdminStudio } from "@/components/AdminStudio";
import { DspRegistryAdminPanel } from "@/components/DspRegistryAdminPanel";
import { YouTubeAdminPanel } from "@/components/YouTubeAdminPanel";
import { NewsletterAdminPanel } from "@/components/NewsletterAdminPanel";
import { AudiomackAdminPanel } from "@/components/AudiomackAdminPanel";

export function AdminDashboardShell({
  userEmail,
  userRole,
  pendingMatches,
  initialIntegrations,
}: {
  userEmail: string;
  userRole: string;
  pendingMatches: number;
  initialIntegrations: {
    spotifyApiConfigured: boolean;
    youtubeApiConfigured: boolean;
  };
}) {
  const router = useRouter();
  const [activeId, setActiveId] = useState("studio");

  const navGroups: NavGroupData[] = [
    {
      items: [
        { id: "search", title: "Quick Search", icon: Search, shortcut: "⌘K" },
        {
          id: "studio",
          title: "Curator Studio",
          icon: LayoutDashboard,
          badge: pendingMatches > 0 ? pendingMatches : undefined,
        },
      ],
    },
    {
      heading: "Platforms & Sync",
      items: [
        { id: "dsp-registry", title: "DSP Registry & Weights", icon: Sliders },
        { id: "youtube", title: "YouTube Ingestion", icon: PlayCircle },
        { id: "audiomack", title: "Audiomack Sync", icon: Radio },
      ],
    },
    {
      heading: "Audience",
      items: [{ id: "newsletter", title: "Newsletter & Subscribers", icon: Mail }],
    },
  ];

  const bottomItems: NavItemData[] = [
    { id: "live-site", title: "View Live Site", icon: ExternalLink },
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

  return (
    <DashboardSidebarLayout
      workspaceName="Bongo Charts"
      workspaceSubtitle="Curator Studio"
      userEmail={userEmail}
      userRole={userRole}
      navGroups={navGroups}
      bottomItems={bottomItems}
      activeId={activeId}
      onSelect={handleSelect}
    >
      {activeId === "studio" && (
        <AdminStudio hideMasthead initialIntegrations={initialIntegrations} />
      )}
      {activeId === "dsp-registry" && <DspRegistryAdminPanel />}
      {activeId === "youtube" && <YouTubeAdminPanel />}
      {activeId === "audiomack" && <AudiomackAdminPanel />}
      {activeId === "newsletter" && <NewsletterAdminPanel />}
    </DashboardSidebarLayout>
  );
}
