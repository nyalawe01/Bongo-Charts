"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, useMotionValue, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { Globe, PlayCircle, Music2, Mail } from "lucide-react";

export interface CurvedNavItem {
  heading: string;
  href: string;
  subheading?: string;
}

interface NavLinkProps extends CurvedNavItem {
  setIsActive: (isActive: boolean) => void;
  index: number;
}

interface CurvedNavbarProps {
  setIsActive: (isActive: boolean) => void;
  navItems: CurvedNavItem[];
  footer?: React.ReactNode;
}

export interface CurvedMenuProps {
  navItems?: CurvedNavItem[];
  footer?: React.ReactNode;
}

const MENU_SLIDE_ANIMATION = {
  initial: { x: "calc(100% + 100px)" },
  enter: {
    x: "0",
    transition: { duration: 0.8, ease: [0.76, 0, 0.24, 1] as const },
  },
  exit: {
    x: "calc(100% + 100px)",
    transition: { duration: 0.8, ease: [0.76, 0, 0.24, 1] as const },
  },
};

const DEFAULT_NAV_ITEMS: CurvedNavItem[] = [
  { heading: "Home", href: "/" },
  { heading: "Charts", href: "/charts" },
  { heading: "Artists", href: "/artists" },
  { heading: "Top 50 Songs", href: "/charts/all-dsp/songs?period=weekly&scope=tanzanian" },
  { heading: "Top 50 Albums", href: "/charts/all-dsp/albums?period=weekly&scope=tanzanian" },
  { heading: "Top 25 Artists", href: "/charts/all-dsp/artists?period=weekly&scope=tanzanian" },
  { heading: "All-Time", href: "/charts/all-time/all-dsp/songs" },
  { heading: "Submit Profile", href: "/submit" },
];

const CustomFooter: React.FC = () => {
  return (
    <div
      style={{
        display: "flex",
        width: "100%",
        fontSize: "0.875rem",
        justifyContent: "space-between",
        alignItems: "center",
        color: "#f1920c",
        backgroundColor: "#000000",
        padding: "20px 36px",
        borderTop: "1px solid rgba(255, 255, 255, 0.14)",
      }}
    >
      <Link href="/" aria-label="Bongo Charts Home" style={{ color: "#f1920c" }}>
        <Globe size={22} />
      </Link>
      <Link href="/charts/youtube/songs" aria-label="YouTube Charts" style={{ color: "#ffffff" }}>
        <PlayCircle size={22} />
      </Link>
      <Link href="/charts" aria-label="All Charts" style={{ color: "#ffffff" }}>
        <Music2 size={22} />
      </Link>
      <a
        href="mailto:info@bongo-chart.com"
        aria-label="Email"
        style={{ color: "#f1920c" }}
      >
        <Mail size={22} />
      </a>
    </div>
  );
};

const NavLink: React.FC<NavLinkProps> = ({
  heading,
  href,
  setIsActive,
  index,
}) => {
  const ref = useRef<HTMLAnchorElement | null>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const handleMouseMove = (
    e: React.MouseEvent<HTMLAnchorElement, MouseEvent>
  ) => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    x.set(mouseX / rect.width - 0.5);
    y.set(mouseY / rect.height - 0.5);
  };

  const handleClick = () => {
    setIsActive(false);
  };

  return (
    <motion.div
      onClick={handleClick}
      initial="initial"
      whileHover="whileHover"
      style={{
        position: "relative",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        borderBottom: "1px solid rgba(255, 255, 255, 0.14)",
        padding: "10px 0",
        textTransform: "uppercase",
      }}
    >
      <Link
        ref={ref}
        onMouseMove={handleMouseMove}
        href={href}
        style={{ textDecoration: "none", width: "100%", display: "block" }}
      >
        <div style={{ position: "relative", display: "flex", alignItems: "baseline" }}>
          <span
            style={{
              color: "#F1920C",
              fontSize: "0.95rem",
              fontWeight: 700,
              marginRight: 10,
              lineHeight: 1,
            }}
          >
            {index}.
          </span>
          <div style={{ display: "flex", flexDirection: "row", gap: 4 }}>
            <motion.span
              variants={{
                initial: { x: 0 },
                whileHover: { x: -10 },
              }}
              transition={{
                type: "spring",
                staggerChildren: 0.04,
                delayChildren: 0.1,
              }}
              style={{
                position: "relative",
                zIndex: 10,
                display: "block",
                fontSize: "1.15rem",
                fontWeight: 600,
                color: "#ffffff",
                letterSpacing: "-0.01em",
                lineHeight: 1.2,
              }}
            >
              {heading.split("").map((letter, i) => (
                <motion.span
                  key={i}
                  variants={{
                    initial: { x: 0 },
                    whileHover: { x: 12 },
                  }}
                  transition={{ type: "spring" }}
                  style={{ display: "inline-block" }}
                >
                  {letter === " " ? "\u00A0" : letter}
                </motion.span>
              ))}
            </motion.span>
          </div>
        </div>
      </Link>
    </motion.div>
  );
};

const Curve: React.FC = () => {
  const [height, setHeight] = useState(800);

  useEffect(() => {
    const update = () => setHeight(window.innerHeight);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const initialPath = `M100 0 L200 0 L200 ${height} L100 ${height} Q-100 ${height / 2} 100 0`;
  const targetPath = `M100 0 L200 0 L200 ${height} L100 ${height} Q100 ${height / 2} 100 0`;

  const curve = {
    initial: { d: initialPath },
    enter: {
      d: targetPath,
      transition: { duration: 1, ease: [0.76, 0, 0.24, 1] as const },
    },
    exit: {
      d: initialPath,
      transition: { duration: 0.8, ease: [0.76, 0, 0.24, 1] as const },
    },
  };

  return (
    <svg
      style={{
        position: "absolute",
        top: 0,
        left: -99,
        width: 100,
        height: "100%",
        stroke: "none",
        fill: "#0d0d0d",
        pointerEvents: "none",
      }}
    >
      <motion.path
        variants={curve}
        initial="initial"
        animate="enter"
        exit="exit"
      />
    </svg>
  );
};

const CurvedNavbar: React.FC<CurvedNavbarProps> = ({
  setIsActive,
  navItems,
  footer,
}) => {
  return (
    <motion.div
      variants={MENU_SLIDE_ANIMATION}
      initial="initial"
      animate="enter"
      exit="exit"
      role="dialog"
      aria-modal="true"
      aria-label="Mobile navigation"
      style={{
        height: "100dvh",
        width: "100vw",
        maxWidth: 460,
        position: "fixed",
        right: 0,
        top: 0,
        zIndex: 90,
        backgroundColor: "#0d0d0d",
        borderLeft: "2px solid #f1920c",
        boxShadow: "-14px 0 42px rgba(0, 0, 0, 0.72)",
        touchAction: "none",
        overscrollBehavior: "none",
      }}
    >
      <div
        style={{
          height: "100%",
          paddingTop: 68,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            padding: "0 32px",
          }}
        >
          <section style={{ background: "transparent", marginTop: 0 }}>
            <div>
              {navItems.map((item, index) => (
                <NavLink
                  key={item.href}
                  {...item}
                  setIsActive={setIsActive}
                  index={index + 1}
                />
              ))}
            </div>
          </section>
        </div>
        {footer}
      </div>
      <Curve />
    </motion.div>
  );
};

export const CurvedMenu: React.FC<CurvedMenuProps> = ({
  navItems = DEFAULT_NAV_ITEMS,
  footer = <CustomFooter />,
}) => {
  const [isActive, setIsActive] = useState(false);

  useEffect(() => {
    if (!isActive) return;

    const scrollY = window.scrollY;
    const html = document.documentElement;
    const body = document.body;

    const prevHtmlOverflow = html.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyPosition = body.style.position;
    const prevBodyTop = body.style.top;
    const prevBodyLeft = body.style.left;
    const prevBodyRight = body.style.right;
    const prevBodyWidth = body.style.width;
    const prevBodyOverscroll = body.style.overscrollBehavior;
    const prevBodyTouchAction = body.style.touchAction;

    html.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";
    body.style.overflow = "hidden";
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";
    body.style.overscrollBehavior = "none";
    body.style.touchAction = "none";

    const preventScroll = (e: Event) => {
      e.preventDefault();
    };

    window.addEventListener("touchmove", preventScroll, { passive: false });
    window.addEventListener("wheel", preventScroll, { passive: false });

    return () => {
      window.removeEventListener("touchmove", preventScroll);
      window.removeEventListener("wheel", preventScroll);

      html.style.overflow = prevHtmlOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overflow = prevBodyOverflow;
      body.style.position = prevBodyPosition;
      body.style.top = prevBodyTop;
      body.style.left = prevBodyLeft;
      body.style.right = prevBodyRight;
      body.style.width = prevBodyWidth;
      body.style.overscrollBehavior = prevBodyOverscroll;
      body.style.touchAction = prevBodyTouchAction;

      window.scrollTo(0, scrollY);
    };
  }, [isActive]);

  return (
    <div className="curved-mobile-menu-only">
      <button
        type="button"
        onClick={() => setIsActive((v) => !v)}
        aria-label={isActive ? "Close navigation menu" : "Open navigation menu"}
        aria-expanded={isActive}
        style={{
          position: "fixed",
          right: 12,
          top: 14,
          zIndex: 100,
          width: 46,
          height: 46,
          borderRadius: 0,
          border: "none",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          backgroundColor: "#1f1f1f",
          padding: 0,
        }}
      >
        <div
          style={{
            position: "relative",
            width: 24,
            height: 18,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span
            style={{
              display: "block",
              height: 2.5,
              width: 22,
              backgroundColor: "#ffffff",
              transition: "transform 0.3s ease",
              transform: isActive ? "translateY(7.5px) rotate(45deg)" : "none",
            }}
          />
          <span
            style={{
              display: "block",
              height: 2.5,
              width: 22,
              backgroundColor: "#ffffff",
              transition: "opacity 0.3s ease",
              opacity: isActive ? 0 : 1,
            }}
          />
          <span
            style={{
              display: "block",
              height: 2.5,
              width: 22,
              backgroundColor: "#ffffff",
              transition: "transform 0.3s ease",
              transform: isActive ? "translateY(-7.5px) rotate(-45deg)" : "none",
            }}
          />
        </div>
      </button>

      <AnimatePresence mode="wait">
        {isActive && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsActive(false)}
              style={{
                position: "fixed",
                inset: 0,
                backgroundColor: "rgba(0, 0, 0, 0.35)",
                zIndex: 85,
              }}
            />
            <CurvedNavbar
              setIsActive={setIsActive}
              navItems={navItems}
              footer={footer}
            />
          </>
        )}
      </AnimatePresence>
    </div>
  );
};

export default CurvedMenu;
