"use client";

import React, { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, Check, Search } from "lucide-react";
import { duration, ease } from "@/lib/motion";

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
  group?: string;
  fontFamily?: string;
}

export interface SelectGroup {
  label: string;
  options: SelectOption[];
}

interface CustomSelectProps {
  options: (SelectOption | SelectGroup)[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  showSamplePreview?: boolean;
  sampleText?: string;
  hintText?: string;
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
  options,
  value,
  onChange,
  placeholder = "Pilih opsi...",
  disabled = false,
  className = "",
  showSamplePreview = false,
  sampleText = "HALO! INI CONTOH TULISANNYA.",
  hintText,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [coords, setCoords] = useState<{ top: number; left: number; width: number; placeAbove: boolean }>({
    top: 0,
    left: 0,
    width: 200,
    placeAbove: false,
  });

  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Flatten options to find active item
  const flatOptions: SelectOption[] = [];
  const groups: SelectGroup[] = [];

  options.forEach((item) => {
    if ("options" in item) {
      groups.push(item);
      item.options.forEach((opt) => flatOptions.push(opt));
    } else {
      flatOptions.push(item);
    }
  });

  const selectedOption = flatOptions.find((opt) => opt.value === value);

  // Measure position for Portal placement
  const updatePosition = () => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const placeAbove = spaceBelow < 260 && rect.top > 260;

    setCoords({
      top: placeAbove ? rect.top - 8 : rect.bottom + 6,
      left: rect.left,
      width: Math.max(rect.width, 240),
      placeAbove,
    });
  };

  const handleToggle = () => {
    if (disabled) return;
    if (!isOpen) {
      updatePosition();
      setIsOpen(true);
      setSearchQuery("");
    } else {
      setIsOpen(false);
    }
  };

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        buttonRef.current &&
        !buttonRef.current.contains(e.target as Node) &&
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      window.addEventListener("scroll", updatePosition, true);
      window.addEventListener("resize", updatePosition);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [isOpen]);

  // Focus search input when popover opens
  useEffect(() => {
    if (isOpen && flatOptions.length > 10 && searchInputRef.current) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
  }, [isOpen, flatOptions.length]);

  // Filter options based on search query
  const filterOption = (opt: SelectOption) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      opt.label.toLowerCase().includes(q) ||
      (opt.sublabel && opt.sublabel.toLowerCase().includes(q))
    );
  };

  const hasSearch = flatOptions.length > 10;

  return (
    <div className={`w-full ${className}`}>
      {/* Trigger Button */}
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        className={`w-full h-10 px-3.5 rounded-[10px] bg-[var(--surface)] border transition-all flex items-center justify-between text-left text-[14px] ${
          disabled
            ? "bg-[var(--surface-muted)] border-[var(--border)] text-[var(--fg-subtle)] cursor-not-allowed opacity-70"
            : isOpen
            ? "border-[var(--accent-600)] ring-2 ring-[var(--accent-500)]/20 shadow-sm"
            : "border-[var(--border)] hover:border-[var(--accent-300)] text-[var(--fg)] shadow-sm"
        }`}
      >
        <span
          className="truncate font-medium flex items-center space-x-2 text-[var(--fg)]"
          style={selectedOption?.fontFamily ? { fontFamily: selectedOption.fontFamily } : undefined}
        >
          <span>{selectedOption ? selectedOption.label : placeholder}</span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[var(--fg-subtle)] flex-shrink-0 transition-transform duration-200 ${
            isOpen ? "rotate-180 text-[var(--accent-600)]" : ""
          }`}
        />
      </button>

      {/* Font Sample Line Preview */}
      {showSamplePreview && (
        <div className="mt-2 p-2.5 rounded-[8px] bg-[var(--surface-muted)] border border-[var(--border)] min-h-[36px] flex items-center justify-center">
          <span
            className="text-[14px] text-[var(--fg)] tracking-wide font-semibold text-center truncate"
            style={selectedOption?.fontFamily ? { fontFamily: selectedOption.fontFamily } : undefined}
          >
            {sampleText}
          </span>
        </div>
      )}

      {/* Hint Text */}
      {hintText && !showSamplePreview && (
        <p className="mt-1 text-[12px] text-[var(--fg-subtle)] leading-snug">{hintText}</p>
      )}

      {/* Portal Popover Dropdown with Smooth Exit Motion */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {isOpen && (
              <motion.div
                ref={popoverRef}
                initial={{ opacity: 0, y: coords.placeAbove ? 6 : -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: coords.placeAbove ? 4 : -4, scale: 0.96, transition: { duration: 0.15 } }}
                transition={{ duration: duration.base, ease: ease.out }}
                style={{
                  position: "fixed",
                  top: coords.placeAbove ? undefined : coords.top,
                  bottom: coords.placeAbove ? window.innerHeight - coords.top : undefined,
                  left: coords.left,
                  width: coords.width,
                  zIndex: 99999,
                }}
                className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[12px] shadow-2xl overflow-hidden py-1.5 flex flex-col max-h-64"
              >
                {/* Optional Search Input */}
                {hasSearch && (
                  <div className="p-2 border-b border-[var(--border)]">
                    <div className="relative flex items-center">
                      <Search className="w-3.5 h-3.5 absolute left-2.5 text-[var(--fg-subtle)]" />
                      <input
                        ref={searchInputRef}
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari..."
                        className="w-full h-8 pl-8 pr-3 rounded-[6px] bg-[var(--surface-muted)] text-[12px] text-[var(--fg)] border-none focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {/* Scrollable Options List */}
                <div className="overflow-y-auto flex-1 p-1 space-y-1">
                  {options.map((item, idx) => {
                    if ("options" in item) {
                      const filteredGrpOpts = item.options.filter(filterOption);
                      if (filteredGrpOpts.length === 0) return null;
                      return (
                        <div key={idx} className="space-y-1">
                          <div className="px-3 py-1 text-[11px] font-bold text-[var(--fg-subtle)] uppercase tracking-wider">
                            {item.label}
                          </div>
                          {filteredGrpOpts.map((opt) => (
                            <OptionRow
                              key={opt.value}
                              opt={opt}
                              isSelected={opt.value === value}
                              onSelect={() => {
                                onChange(opt.value);
                                setIsOpen(false);
                              }}
                            />
                          ))}
                        </div>
                      );
                    } else {
                      if (!filterOption(item)) return null;
                      return (
                        <OptionRow
                          key={item.value}
                          opt={item}
                          isSelected={item.value === value}
                          onSelect={() => {
                            onChange(item.value);
                            setIsOpen(false);
                          }}
                        />
                      );
                    }
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};

const OptionRow: React.FC<{
  opt: SelectOption;
  isSelected: boolean;
  onSelect: () => void;
}> = ({ opt, isSelected, onSelect }) => {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full px-3 py-2 rounded-[8px] flex items-center justify-between text-left text-[13px] transition-colors ${
        isSelected
          ? "bg-[var(--accent-50)] text-[var(--accent-600)] dark:text-[var(--accent-500)] font-semibold"
          : "hover:bg-[var(--surface-muted)] text-[var(--fg)]"
      }`}
    >
      <div className="flex flex-col min-w-0 pr-2">
        <span
          className="truncate"
          style={opt.fontFamily ? { fontFamily: opt.fontFamily } : undefined}
        >
          {opt.label}
        </span>
        {opt.sublabel && (
          <span className="text-[11px] text-[var(--fg-subtle)] font-normal truncate">
            {opt.sublabel}
          </span>
        )}
      </div>
      {isSelected && <Check className="w-4 h-4 text-[var(--accent-600)] flex-shrink-0 ml-2" />}
    </button>
  );
};
