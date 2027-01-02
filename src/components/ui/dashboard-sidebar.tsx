"use client";

import React, { useEffect, useState } from "react";
import {
  Search,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Command,
  X,
} from "lucide-react";

export type NavItemData = {
  id: string;
  title: string;
  icon: React.ElementType;
  badge?: number | string;
  shortcut?: string;
  children?: NavItemData[];
};

export type NavGroupData = {
  heading?: string;
  items: NavItemData[];
};

function NavItem({
  item,
  activeId,
  onSelect,
  level = 0,
}: {
  item: NavItemData;
  activeId: string;
  onSelect: (id: string) => void;
  level?: number;
}) {
  const isActive = activeId === item.id;
  const hasChildren = Boolean(item.children && item.children.length > 0);
  const [isOpen, setIsOpen] = useState(true);
  const [hovered, setHovered] = useState(false);
  const Icon = item.icon;

  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%" }}>
      <button
        type="button"
        className={`bc-sidebar-nav-btn${isActive ? " active" : ""}`}
        onClick={() => (hasChildren ? setIsOpen((v) => !v) : onSelect(item.id))}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: `11px 14px 11px ${level * 12 + 14}px`,
          borderRadius: "8px",
          border: "none",
          cursor: "pointer",
          textAlign: "left",
          fontFamily: "var(--adm-font)",
          transition: "background 120ms ease, color 120ms ease",
          background: isActive
            ? "#F3F4F6"
            : hovered
            ? "#F9FAFB"
            : "transparent",
          color: isActive ? "#111827" : "#4B5563",
          fontWeight: isActive ? 600 : 500,
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: "11px", minWidth: 0 }}>
          <Icon
            size={17}
            strokeWidth={1.8}
            style={{
              flexShrink: 0,
              color: isActive ? "#111827" : "#6B7280",
            }}
          />
          <span
            style={{
              fontSize: "15px",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {item.title}
          </span>
        </span>

        <span style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
          {item.shortcut ? (
            <kbd
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                height: "18px",
                padding: "0 5px",
                fontSize: "10px",
                fontFamily: "var(--adm-font)",
                color: "#6B7280",
                background: "#FFFFFF",
                border: "1px solid #E5E7EB",
                borderRadius: "4px",
              }}
            >
              {item.shortcut}
            </kbd>
          ) : null}

          {item.badge !== undefined ? (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                minWidth: "18px",
                height: "18px",
                padding: "0 5px",
                fontSize: "10px",
                fontWeight: 600,
                borderRadius: "999px",
                background: isActive ? "#0756C9" : "#F3F4F6",
                color: isActive ? "#FFFFFF" : "#374151",
              }}
            >
              {item.badge}
            </span>
          ) : null}

          {hasChildren ? (
            <ChevronRight
              size={13}
              strokeWidth={2}
              style={{
                color: "#9CA3AF",
                transform: isOpen ? "rotate(90deg)" : "rotate(0deg)",
                transition: "transform 160ms ease",
              }}
            />
          ) : null}
        </span>
      </button>

      {hasChildren && isOpen ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "2px", marginTop: "2px" }}>
          {item.children!.map((child) => (
            <NavItem
              key={child.id}
              item={child}
              activeId={activeId}
              onSelect={onSelect}
              level={level + 1}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function DashboardSidebarLayout({
  workspaceName,
  workspaceSubtitle,
  userEmail,
  userRole,
  navGroups,
  bottomItems,
  activeId,
  onSelect,
  children,
}: {
  workspaceName: string;
  workspaceSubtitle: string;
  userEmail: string;
  userRole: string;
  navGroups: NavGroupData[];
  bottomItems: NavItemData[];
  activeId: string;
  onSelect: (id: string) => void;
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const allFlatItems = React.useMemo(() => {
    const flatten = (items: NavItemData[]): NavItemData[] =>
      items.reduce<NavItemData[]>((acc, item) => {
        acc.push(item);
        if (item.children) acc.push(...flatten(item.children));
        return acc;
      }, []);
    return [...flatten(navGroups.flatMap((g) => g.items)), ...flatten(bottomItems)];
  }, [navGroups, bottomItems]);

  const activeItem = allFlatItems.find((i) => i.id === activeId);
  const activeTitle = activeItem ? activeItem.title : "Overview";

  const filteredSearchItems = allFlatItems.filter(
    (item) =>
      item.id !== "search" &&
      !item.children &&
      item.title.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleNavSelect = (id: string) => {
    if (id === "search") {
      setSearchOpen(true);
      return;
    }
    onSelect(id);
  };

  return (
    <div
      style={{
        display: "flex",
        minHeight: "100vh",
        width: "100%",
        background: "#F7F8FA",
        color: "#111827",
        position: "relative",
        fontFamily: "var(--adm-font)",
      }}
    >
      {/* PERSISTENT COLLAPSIBLE LEFT SIDEBAR */}
      <aside
        style={{
          width: sidebarOpen ? "248px" : "0px",
          opacity: sidebarOpen ? 1 : 0,
          overflow: "hidden",
          flexShrink: 0,
          transition: "width 200ms ease, opacity 160ms ease",
          background: "#FFFFFF",
          borderRight: sidebarOpen ? "1px solid #E5E7EB" : "none",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            width: "248px",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            padding: "14px 10px",
          }}
        >
          {/* Brand Header */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "4px 8px 14px",
              marginBottom: "8px",
              borderBottom: "1px solid #E5E7EB",
            }}
          >
            <div
              style={{
                width: "28px",
                height: "28px",
                borderRadius: "6px",
                background: "#111827",
                color: "#FFFFFF",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 700,
                fontSize: "11px",
                letterSpacing: "0.02em",
                flexShrink: 0,
              }}
            >
              BC
            </div>
            <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
              <span
                style={{
                  fontSize: "13px",
                  fontWeight: 600,
                  color: "#111827",
                  lineHeight: 1.2,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {workspaceName}
              </span>
              <span style={{ fontSize: "11px", color: "#6B7280", marginTop: "1px" }}>
                {workspaceSubtitle}
              </span>
            </div>
          </div>

          {/* Nav Groups */}
          <div
            style={{
              flex: 1,
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: "14px",
              paddingTop: "2px",
            }}
          >
            {navGroups.map((group, idx) => (
              <div key={idx} style={{ display: "flex", flexDirection: "column", gap: "1px" }}>
                {group.heading ? (
                  <span
                    style={{
                      padding: "0 10px 4px",
                      fontSize: "10.5px",
                      fontWeight: 600,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                      color: "#6B7280",
                    }}
                  >
                    {group.heading}
                  </span>
                ) : null}
                {group.items.map((item) => (
                  <NavItem
                    key={item.id}
                    item={item}
                    activeId={activeId}
                    onSelect={handleNavSelect}
                  />
                ))}
              </div>
            ))}
          </div>

          {/* Bottom Actions */}
          <div
            style={{
              marginTop: "auto",
              paddingTop: "10px",
              borderTop: "1px solid #E5E7EB",
              display: "flex",
              flexDirection: "column",
              gap: "1px",
            }}
          >
            {bottomItems.map((item) => (
              <NavItem
                key={item.id}
                item={item}
                activeId={activeId}
                onSelect={handleNavSelect}
              />
            ))}
          </div>
        </div>
      </aside>

      {/* MAIN WORKSPACE */}
      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          background: "#F7F8FA",
        }}
      >
        {/* Compact Top Bar */}
        <header
          style={{
            height: "52px",
            borderBottom: "1px solid #E5E7EB",
            background: "#FFFFFF",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 20px",
            gap: "12px",
            flexShrink: 0,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
              style={{
                padding: "5px",
                borderRadius: "6px",
                background: "#FFFFFF",
                border: "1px solid #E5E7EB",
                color: "#4B5563",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
              }}
            >
              {sidebarOpen ? (
                <PanelLeftClose size={16} strokeWidth={1.6} />
              ) : (
                <PanelLeftOpen size={16} strokeWidth={1.6} />
              )}
            </button>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "13px",
                color: "#6B7280",
                overflow: "hidden",
              }}
            >
              <span style={{ whiteSpace: "nowrap" }}>{workspaceName}</span>
              <span style={{ color: "#D1D5DB" }}>/</span>
              <span
                style={{
                  fontWeight: 600,
                  color: "#111827",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {activeTitle}
              </span>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "5px 10px",
                borderRadius: "6px",
                background: "#F9FAFB",
                border: "1px solid #E5E7EB",
                color: "#6B7280",
                fontSize: "12px",
                cursor: "pointer",
                fontFamily: "var(--adm-font)",
              }}
            >
              <Search size={13} strokeWidth={1.7} />
              <span>Jump to...</span>
              <kbd
                style={{
                  fontSize: "10px",
                  padding: "1px 4px",
                  borderRadius: "4px",
                  background: "#FFFFFF",
                  border: "1px solid #E5E7EB",
                  color: "#6B7280",
                }}
              >
                ⌘K
              </kbd>
            </button>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "3px 10px 3px 4px",
                borderRadius: "999px",
                background: "#FFFFFF",
                border: "1px solid #E5E7EB",
              }}
              title={`${userEmail} (${userRole})`}
            >
              <div
                style={{
                  width: "22px",
                  height: "22px",
                  borderRadius: "999px",
                  background: "#0756C9",
                  color: "#FFFFFF",
                  fontSize: "10.5px",
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {userEmail.charAt(0).toUpperCase()}
              </div>
              <span
                style={{
                  fontSize: "12px",
                  fontWeight: 500,
                  color: "#111827",
                  maxWidth: "150px",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {userEmail}
              </span>
            </div>
          </div>
        </header>

        <main style={{ flex: 1, padding: "24px", overflowY: "auto", maxWidth: "1440px", width: "100%", margin: "0 auto" }}>
          {children}
        </main>
      </div>

      {/* ⌘K QUICK NAVIGATION MODAL */}
      {searchOpen ? (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 130,
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "center",
            paddingTop: "14vh",
            paddingLeft: "16px",
            paddingRight: "16px",
            background: "rgba(17,24,39,0.35)",
          }}
          onClick={() => setSearchOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "500px",
              background: "#FFFFFF",
              border: "1px solid #E5E7EB",
              borderRadius: "10px",
              overflow: "hidden",
              boxShadow: "0 12px 32px rgba(17,24,39,0.12)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                padding: "0 14px",
                borderBottom: "1px solid #E5E7EB",
              }}
            >
              <Search size={15} style={{ color: "#6B7280", marginRight: "10px" }} />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Jump to a section..."
                style={{
                  flex: 1,
                  background: "transparent",
                  border: "none",
                  outline: "none",
                  padding: "13px 0",
                  color: "#111827",
                  fontSize: "13.5px",
                  fontFamily: "var(--adm-font)",
                }}
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#6B7280",
                  cursor: "pointer",
                  padding: "4px",
                }}
              >
                <X size={15} />
              </button>
            </div>

            <div style={{ padding: "6px", maxHeight: "320px", overflowY: "auto" }}>
              {filteredSearchItems.length === 0 ? (
                <div style={{ padding: "28px 16px", textAlign: "center", color: "#6B7280", fontSize: "13px" }}>
                  <Command size={20} style={{ margin: "0 auto 8px", opacity: 0.45 }} />
                  No matching sections
                </div>
              ) : (
                filteredSearchItems.map((item) => {
                  const Icon = item.icon;
                  const isAct = activeId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelect(item.id);
                        setSearchOpen(false);
                        setSearchQuery("");
                      }}
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        gap: "9px",
                        padding: "9px 10px",
                        borderRadius: "6px",
                        border: "none",
                        background: isAct ? "#EEF4FC" : "transparent",
                        color: isAct ? "#0756C9" : "#111827",
                        fontSize: "13px",
                        fontWeight: isAct ? 600 : 500,
                        cursor: "pointer",
                        textAlign: "left",
                        fontFamily: "var(--adm-font)",
                      }}
                    >
                      <Icon size={14} style={{ color: isAct ? "#0756C9" : "#6B7280" }} />
                      <span>{item.title}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
