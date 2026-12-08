"use client";

import React, { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";

interface TooltipProps {
  content: string | React.ReactNode;
  children: React.ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  delayMs?: number;
  className?: string;
}

export const Tooltip: React.FC<TooltipProps> = ({
  content,
  children,
  side = "top",
  delayMs = 150,
  className = "",
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const [mounted, setMounted] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const targetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const updateCoords = () => {
    if (!targetRef.current) return;
    const rect = targetRef.current.getBoundingClientRect();
    const scrollY = window.scrollY;
    const scrollX = window.scrollX;

    let top = 0;
    let left = 0;

    if (side === "top") {
      top = rect.top + scrollY - 8;
      left = rect.left + scrollX + rect.width / 2;
    } else if (side === "bottom") {
      top = rect.bottom + scrollY + 8;
      left = rect.left + scrollX + rect.width / 2;
    } else if (side === "left") {
      top = rect.top + scrollY + rect.height / 2;
      left = rect.left + scrollX - 8;
    } else if (side === "right") {
      top = rect.top + scrollY + rect.height / 2;
      left = rect.right + scrollX + 8;
    }

    setCoords({ top, left });
  };

  const handleMouseEnter = () => {
    timerRef.current = setTimeout(() => {
      updateCoords();
      setIsVisible(true);
    }, delayMs);
  };

  const handleMouseLeave = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setIsVisible(false);
  };

  return (
    <div
      ref={targetRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`inline-flex items-center ${className}`}
    >
      {children}
      {mounted &&
        isVisible &&
        content &&
        createPortal(
          <div
            style={{
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              transform:
                side === "top"
                  ? "translate(-50%, -100%)"
                  : side === "bottom"
                  ? "translate(-50%, 0)"
                  : side === "left"
                  ? "translate(-100%, -50%)"
                  : "translate(0, -50%)",
            }}
            className="fixed z-[9999] pointer-events-none px-2.5 py-1.5 bg-[#f0f4f9] dark:bg-[#1e232a] text-[#1e293b] dark:text-[#f1f5f9] text-[11px] font-semibold rounded-[8px] border border-[#cbd5e1]/80 dark:border-[#334155]/80 shadow-[0_4px_16px_rgba(0,0,0,0.12)] whitespace-nowrap animate-in fade-in zoom-in-95 duration-100"
          >
            {content}
          </div>,
          document.body
        )}
    </div>
  );
};
