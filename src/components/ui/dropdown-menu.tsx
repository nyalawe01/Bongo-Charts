"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

export type DropdownMenuOption = {
  label: string;
  onClick: () => void;
  Icon?: React.ReactNode;
  active?: boolean;
};

export type DropdownMenuProps = {
  options: DropdownMenuOption[];
  children?: React.ReactNode;
  ariaLabel?: string;
  className?: string;
};

export function DropdownMenu({
  options,
  children,
  ariaLabel,
  className,
}: DropdownMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const toggleDropdown = () => {
    setIsOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        rootRef.current &&
        event.target instanceof Node &&
        !rootRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div
      ref={rootRef}
      className={`bc-dd-root${className ? ` ${className}` : ""}`}
    >
      <button
        type="button"
        onClick={toggleDropdown}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        className="bc-dd-trigger"
      >
        <span className="bc-dd-trigger-label">{children ?? "Menu"}</span>
        <motion.span
          className="bc-dd-chevron"
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={{ duration: 0.4, ease: "easeInOut", type: "spring" }}
        >
          <ChevronDown size={16} aria-hidden="true" />
        </motion.span>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="listbox"
            aria-label={ariaLabel}
            initial={{ y: -5, scale: 0.95, opacity: 0, filter: "blur(10px)" }}
            animate={{ y: 0, scale: 1, opacity: 1, filter: "blur(0px)" }}
            exit={{ y: -5, scale: 0.95, opacity: 0, filter: "blur(10px)" }}
            transition={{ duration: 0.6, ease: "circInOut", type: "spring" }}
            className="bc-dd-menu"
          >
            {options && options.length > 0 ? (
              options.map((option, index) => (
                <motion.button
                  type="button"
                  role="option"
                  aria-selected={Boolean(option.active)}
                  initial={{
                    opacity: 0,
                    x: 10,
                    scale: 0.95,
                    filter: "blur(10px)",
                  }}
                  animate={{ opacity: 1, x: 0, scale: 1, filter: "blur(0px)" }}
                  exit={{
                    opacity: 0,
                    x: 10,
                    scale: 0.95,
                    filter: "blur(10px)",
                  }}
                  transition={{
                    duration: 0.4,
                    delay: index * 0.1,
                    ease: "easeInOut",
                    type: "spring",
                  }}
                  whileHover={{
                    backgroundColor: option.active
                      ? "rgba(241, 146, 12, 0.18)"
                      : "rgba(255, 255, 255, 0.07)",
                    transition: {
                      duration: 0.25,
                      ease: "easeInOut",
                    },
                  }}
                  whileTap={{
                    scale: 0.96,
                    transition: {
                      duration: 0.2,
                      ease: "easeInOut",
                    },
                  }}
                  key={option.label}
                  onClick={() => {
                    setIsOpen(false);
                    option.onClick();
                  }}
                  className={`bc-dd-option${option.active ? " is-active" : ""}`}
                >
                  <span className="bc-dd-option-main">
                    {option.Icon && (
                      <span className="bc-dd-option-icon" aria-hidden="true">
                        {option.Icon}
                      </span>
                    )}
                    <span>{option.label}</span>
                  </span>
                  {option.active && (
                    <Check
                      size={15}
                      className="bc-dd-option-check"
                      aria-hidden="true"
                    />
                  )}
                </motion.button>
              ))
            ) : (
              <div className="bc-dd-empty">No options</div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default DropdownMenu;
