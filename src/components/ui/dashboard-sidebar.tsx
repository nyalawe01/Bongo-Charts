"use client";

import React, { useEffect, useState } from "react";
import {
  Search,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Command,
  Menu,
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
              className="bc-adm-hide-mobile"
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
                minWidth: "20px",
                height: "20px",
                padding: "0 6px",
                fontSize: "11px",
                fontWeight: 600,
                borderRadius: "999px",
                background: isActive ? "#111827" : "#F3F4F6",
                color: isActive ? "#FFFFFF" : "#374151",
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
  const [desktopOpen, setDesktopOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1024px)");
    const sync = () => {
      setIsMobileViewport(mq.matches);
      if (!mq.matches) {
        setMobileOpen(false);
      }
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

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
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleNavSelect = (id: string) => {
    if (id === "search") {
      setMobileOpen(false);
      setSearchOpen(true);
      return;
    }
    setMobileOpen(false);
    onSelect(id);
  };

  const toggleSidebar = () => {
    if (isMobileViewport) {
      setMobileOpen((v) => !v);
    } else {
      setDesktopOpen((v) => !v);
    }
  };

  const isSidebarExpanded = isMobileViewport ? mobileOpen : desktopOpen;

  return (
    <div className="bc-adm-layout">
      {/* MOBILE / TABLET DRAWER BACKDROP */}
      {mobileOpen ? (
        <div
          className="bc-adm-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      {/* COLLAPSIBLE LEFT SIDEBAR (Sticky on Desktop, Slide-Over Drawer on <=1024px) */}
      <aside
        className={`bc-adm-sidebar${desktopOpen ? " is-desktop-open" : " is-desktop-closed"}${
          mobileOpen ? " is-mobile-open" : ""
        }`}
        aria-label="Admin navigation"
      >
        <div className="bc-adm-sidebar-inner">
          {/* Brand Header */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "10px",
              padding: "6px 10px 16px",
              marginBottom: "10px",
              borderBottom: "1px solid #F3F4F6",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
              <div
                style={{
                  width: "32px",
                  height: "32px",
                  borderRadius: "8px",
                  background: "#111827",
                  color: "#FFFFFF",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 700,
                  fontSize: "12px",
                  letterSpacing: "0.02em",
                  flexShrink: 0,
                }}
              >
                BC
              </div>
              <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                <span
                  style={{
                    fontSize: "14.5px",
                    fontWeight: 700,
                    color: "#111827",
                    lineHeight: 1.2,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {workspaceName}
                </span>
                <span style={{ fontSize: "12px", color: "#6B7280", marginTop: "2px" }}>
                  {workspaceSubtitle}
                </span>
              </div>
            </div>

            <button
              type="button"
              className="bc-adm-mobile-close bc-sidebar-nav-btn"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
            >
              <X size={18} />
            </button>
          </div>

          {/* Nav Groups */}
          <div
            style={{
              flex: 1,
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: "18px",
              paddingTop: "4px",
            }}
          >
            {navGroups.map((group, idx) => (
              <div key={idx} style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                {group.heading ? (
                  <span
                    style={{
                      padding: "0 14px 4px",
                      fontSize: "11px",
                      fontWeight: 600,
                      letterSpacing: "0.07em",
                      textTransform: "uppercase",
                      color: "#9CA3AF",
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
              borderTop: "1px solid #F3F4F6",
              display: "flex",
              flexDirection: "column",
              gap: "4px",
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
      <div className="bc-adm-workspace">
        {/* Responsive Sticky Top Bar */}
        <header className="bc-adm-header">
          <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={isSidebarExpanded ? "Collapse sidebar" : "Expand sidebar"}
              className="bc-adm-toggle-btn"
            >
              {isMobileViewport ? (
                <Menu size={18} strokeWidth={1.8} />
              ) : desktopOpen ? (
                <PanelLeftClose size={17} strokeWidth={1.7} />
              ) : (
                <PanelLeftOpen size={17} strokeWidth={1.7} />
              )}
            </button>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "14.5px",
                color: "#6B7280",
                overflow: "hidden",
                minWidth: 0,
              }}
            >
              <span className="bc-adm-hide-mobile" style={{ whiteSpace: "nowrap" }}>
                {workspaceName}
              </span>
              <span className="bc-adm-hide-mobile" style={{ color: "#D1D5DB" }}>
                /
              </span>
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

          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="bc-adm-jump-btn"
              aria-label="Quick search"
            >
              <Search size={15} strokeWidth={1.8} />
              <span className="bc-adm-hide-mobile">Jump to...</span>
              <kbd className="bc-adm-hide-mobile bc-adm-kbd">⌘K</kbd>
            </button>

            <div
              className="bc-adm-user-pill"
              title={`${userEmail} (${userRole})`}
            >
              <div className="bc-adm-user-avatar">
                {userEmail.charAt(0).toUpperCase()}
              </div>
              <span className="bc-adm-user-email bc-adm-hide-mobile">
                {userEmail}
              </span>
            </div>
          </div>
        </header>

        <main className="bc-adm-main">
          {children}
        </main>
      </div>

      {/* ⌘K QUICK NAVIGATION MODAL */}
      {searchOpen ? (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 140,
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "center",
            paddingTop: "12vh",
            paddingLeft: "14px",
            paddingRight: "14px",
            background: "rgba(17,24,39,0.4)",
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
              borderRadius: "12px",
              overflow: "hidden",
              boxShadow: "0 16px 40px rgba(17,24,39,0.16)",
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
              <Search size={16} style={{ color: "#6B7280", marginRight: "10px", flexShrink: 0 }} />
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
                  padding: "14px 0",
                  color: "#111827",
                  fontSize: "15px",
                  fontFamily: "var(--adm-font)",
                }}
              />
              <button
                type="button"
                className="bc-sidebar-nav-btn"
                onClick={() => setSearchOpen(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#6B7280",
                  cursor: "pointer",
                  padding: "6px",
                }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ padding: "6px", maxHeight: "340px", overflowY: "auto" }}>
              {filteredSearchItems.length === 0 ? (
                <div style={{ padding: "28px 16px", textAlign: "center", color: "#6B7280", fontSize: "14px" }}>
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
                      className={`bc-sidebar-nav-btn${isAct ? " active" : ""}`}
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
                        background: isAct ? "#F3F4F6" : "transparent",
                        color: "#111827",
                        fontSize: "14.5px",
                        fontWeight: isAct ? 600 : 500,
                        cursor: "pointer",
                        textAlign: "left",
                        fontFamily: "var(--adm-font)",
                      }}
                    >
                      <Icon size={16} style={{ color: isAct ? "#111827" : "#6B7280", flexShrink: 0 }} />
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
