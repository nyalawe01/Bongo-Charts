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

  const handleClick = () => {
    if (hasChildren) {
      setIsOpen((v) => !v);
    } else {
      onSelect(item.id);
    }
  };

  const Icon = item.icon;

  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%" }}>
      <button
        type="button"
        onClick={handleClick}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: `8px 10px 8px ${level * 12 + 10}px`,
          borderRadius: "8px",
          border: "none",
          cursor: "pointer",
          textAlign: "left",
          transition: "background 150ms ease, color 150ms ease",
          background: isActive
            ? "#000000"
            : hovered
            ? "rgba(0, 0, 0, 0.06)"
            : "transparent",
          color: isActive ? "#FFFFFF" : "#000000",
          fontWeight: isActive ? 600 : 500,
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
          <Icon
            size={16}
            strokeWidth={1.75}
            style={{
              flexShrink: 0,
              color: isActive ? "#FFFFFF" : "#000000",
            }}
          />
          <span
            style={{
              fontSize: "13px",
              letterSpacing: "0.01em",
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
                height: "20px",
                padding: "0 6px",
                fontSize: "10px",
                fontFamily: "var(--font-code), monospace",
                color: isActive ? "#FFFFFF" : "#000000",
                background: isActive ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.06)",
                border: isActive
                  ? "1px solid rgba(255,255,255,0.25)"
                  : "1px solid rgba(0,0,0,0.14)",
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
                minWidth: "20px",
                height: "20px",
                padding: "0 6px",
                fontSize: "10px",
                fontWeight: 700,
                borderRadius: "999px",
                background: isActive ? "#FFFFFF" : "#000000",
                color: isActive ? "#000000" : "#FFFFFF",
              }}
            >
              {item.badge}
            </span>
          ) : null}

          {hasChildren ? (
            <ChevronRight
              size={14}
              strokeWidth={2}
              style={{
                color: isActive ? "#FFFFFF" : "#000000",
                transform: isOpen ? "rotate(90deg)" : "rotate(0deg)",
                transition: "transform 180ms ease",
              }}
            />
          ) : null}
        </span>
      </button>

      {hasChildren && isOpen ? (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "2px",
            marginTop: "2px",
            position: "relative",
          }}
        >
          <div
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: `${level * 12 + 17}px`,
              width: "1px",
              background: "rgba(0,0,0,0.12)",
            }}
          />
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
  const activeTitle = activeItem ? activeItem.title : "Dashboard";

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
        minHeight: "calc(100vh - 64px)",
        width: "100%",
        background: "#FFFFFF",
        color: "#000000",
        position: "relative",
      }}
    >
      {/* COLLAPSIBLE LEFT SIDEBAR */}
      <aside
        style={{
          width: sidebarOpen ? "260px" : "0px",
          opacity: sidebarOpen ? 1 : 0,
          overflow: "hidden",
          flexShrink: 0,
          transition: "width 240ms ease, opacity 200ms ease",
          background: "#FFFFFF",
          borderRight: sidebarOpen ? "1px solid rgba(0,0,0,0.12)" : "none",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            width: "260px",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            padding: "14px 12px",
          }}
        >
          {/* Workspace Header */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              padding: "8px 8px 16px",
              marginBottom: "8px",
              borderBottom: "1px solid rgba(0,0,0,0.1)",
            }}
          >
            <div
              style={{
                width: "34px",
                height: "34px",
                borderRadius: "8px",
                background: "#000000",
                color: "#FFFFFF",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 900,
                fontSize: "13px",
                flexShrink: 0,
              }}
            >
              BC
            </div>
            <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
              <span
                style={{
                  fontSize: "14px",
                  fontWeight: 700,
                  color: "#000000",
                  lineHeight: 1.2,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {workspaceName}
              </span>
              <span
                style={{
                  fontSize: "11px",
                  color: "rgba(0,0,0,0.6)",
                  fontWeight: 600,
                  marginTop: "2px",
                }}
              >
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
              gap: "18px",
              paddingTop: "6px",
            }}
          >
            {navGroups.map((group, idx) => (
              <div key={idx} style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                {group.heading ? (
                  <span
                    style={{
                      padding: "0 10px 6px",
                      fontSize: "10px",
                      fontWeight: 700,
                      letterSpacing: "0.12em",
                      textTransform: "uppercase",
                      color: "rgba(0,0,0,0.5)",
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
              paddingTop: "12px",
              borderTop: "1px solid rgba(0,0,0,0.1)",
              display: "flex",
              flexDirection: "column",
              gap: "2px",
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

      {/* MAIN CONTENT AREA */}
      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          background: "#FFFFFF",
          color: "#000000",
        }}
      >
        {/* Top Breadcrumb & Quick-Search Bar */}
        <header
          style={{
            height: "56px",
            borderBottom: "1px solid rgba(0,0,0,0.12)",
            background: "#FFFFFF",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 20px",
            gap: "12px",
            flexShrink: 0,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
              style={{
                padding: "6px",
                borderRadius: "6px",
                background: "#FFFFFF",
                border: "1px solid rgba(0,0,0,0.16)",
                color: "#000000",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
              }}
            >
              {sidebarOpen ? (
                <PanelLeftClose size={17} strokeWidth={1.6} />
              ) : (
                <PanelLeftOpen size={17} strokeWidth={1.6} />
              )}
            </button>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                fontSize: "13px",
                color: "rgba(0,0,0,0.55)",
                overflow: "hidden",
              }}
            >
              <span style={{ whiteSpace: "nowrap" }}>{workspaceName}</span>
              <span>/</span>
              <span
                style={{
                  fontWeight: 700,
                  color: "#000000",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {activeTitle}
              </span>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "6px 12px",
                borderRadius: "8px",
                background: "#FFFFFF",
                border: "1px solid rgba(0,0,0,0.18)",
                color: "#000000",
                fontSize: "12px",
                cursor: "pointer",
              }}
            >
              <Search size={14} strokeWidth={1.6} />
              <span>Quick jump...</span>
              <kbd
                style={{
                  fontSize: "10px",
                  fontFamily: "var(--font-code), monospace",
                  padding: "1px 5px",
                  borderRadius: "4px",
                  background: "rgba(0,0,0,0.06)",
                  color: "#000000",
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
                padding: "4px 10px 4px 6px",
                borderRadius: "999px",
                background: "#FFFFFF",
                border: "1px solid rgba(0,0,0,0.18)",
              }}
              title={`${userEmail} (${userRole})`}
            >
              <div
                style={{
                  width: "24px",
                  height: "24px",
                  borderRadius: "999px",
                  background: "#000000",
                  color: "#FFFFFF",
                  fontSize: "11px",
                  fontWeight: 800,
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
                  fontWeight: 600,
                  color: "#000000",
                  maxWidth: "160px",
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

        {/* Active Panel Body */}
        <main style={{ flex: 1, padding: "24px", overflowY: "auto", background: "#FFFFFF", color: "#000000" }}>
          {children}
        </main>
      </div>

      {/* ⌘K QUICK SEARCH COMMAND MODAL */}
      {searchOpen ? (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100,
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "center",
            paddingTop: "14vh",
            paddingLeft: "16px",
            paddingRight: "16px",
            background: "rgba(0,0,0,0.45)",
            backdropFilter: "blur(4px)",
          }}
          onClick={() => setSearchOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "520px",
              background: "#FFFFFF",
              border: "1px solid rgba(0,0,0,0.18)",
              borderRadius: "14px",
              overflow: "hidden",
              boxShadow: "0 20px 60px rgba(0,0,0,0.22)",
              color: "#000000",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                padding: "0 16px",
                borderBottom: "1px solid rgba(0,0,0,0.12)",
              }}
            >
              <Search size={17} style={{ color: "#000000", marginRight: "10px" }} />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Jump to a Curator Studio section..."
                style={{
                  flex: 1,
                  background: "transparent",
                  border: "none",
                  outline: "none",
                  padding: "14px 0",
                  color: "#000000",
                  fontSize: "14px",
                }}
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#000000",
                  cursor: "pointer",
                  padding: "4px",
                }}
              >
                <X size={17} />
              </button>
            </div>

            <div style={{ padding: "8px", maxHeight: "320px", overflowY: "auto" }}>
              {filteredSearchItems.length === 0 ? (
                <div
                  style={{
                    padding: "28px 16px",
                    textAlign: "center",
                    color: "rgba(0,0,0,0.55)",
                    fontSize: "13px",
                  }}
                >
                  <Command size={22} style={{ margin: "0 auto 8px", opacity: 0.4 }} />
                  No matching sections
                </div>
              ) : (
                filteredSearchItems.map((item) => {
                  const Icon = item.icon;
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
                        gap: "10px",
                        padding: "10px 12px",
                        borderRadius: "8px",
                        border: "none",
                        background: activeId === item.id ? "#000000" : "transparent",
                        color: activeId === item.id ? "#FFFFFF" : "#000000",
                        fontSize: "13px",
                        fontWeight: 500,
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <Icon size={15} style={{ color: activeId === item.id ? "#FFFFFF" : "#000000" }} />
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
