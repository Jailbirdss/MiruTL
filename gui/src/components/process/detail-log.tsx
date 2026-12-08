"use client";

import React, { useState, useRef, useEffect } from "react";
import { useI18n } from "@/lib/i18n";
import { CustomSelect } from "@/components/ui/custom-select";
import { motion, AnimatePresence } from "framer-motion";
import {
  Terminal,
  ChevronDown,
  ArrowDown,
  Copy,
  Check,
  CheckCircle2,
  AlertCircle
} from "lucide-react";
import { toast } from "sonner";

export interface LogEntry {
  id: string;
  timestamp: string;
  message: string;
  level: "info" | "error" | "success";
}

const TypewriterText: React.FC<{ text: string; isLatest: boolean; speed?: number }> = ({
  text,
  isLatest,
  speed = 14,
}) => {
  const [displayedText, setDisplayedText] = useState(isLatest ? "" : text);

  useEffect(() => {
    if (!isLatest) {
      setDisplayedText(text);
      return;
    }

    let currentIndex = 0;
    setDisplayedText("");

    const interval = setInterval(() => {
      currentIndex++;
      if (currentIndex <= text.length) {
        setDisplayedText(text.slice(0, currentIndex));
      } else {
        clearInterval(interval);
      }
    }, speed);

    return () => clearInterval(interval);
  }, [text, isLatest, speed]);

  return <span>{displayedText}</span>;
};

interface DetailLogProps {
  logs: LogEntry[];
  isOpen: boolean;
  onToggle: () => void;
  isRunning?: boolean;
  isFailed?: boolean;
}

export const DetailLog: React.FC<DetailLogProps> = ({
  logs,
  isOpen,
  onToggle,
  isRunning = true,
  isFailed = false,
}) => {
  const { t, lang } = useI18n();
  const [filter, setFilter] = useState<"all" | "info" | "error">("all");
  const [userScrolledUp, setUserScrolledUp] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const logContainerRef = useRef<HTMLDivElement>(null);

  const isEn = lang === "en";

  const filterOptions = [
    { value: "all", label: t.process.filterAll },
    { value: "error", label: t.process.filterErrors },
  ];

  const filteredLogs = logs.filter((log) => {
    if (filter === "info") return log.level === "info" || log.level === "success";
    if (filter === "error") return log.level === "error";
    return true;
  });

  const handleScroll = () => {
    if (!logContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = logContainerRef.current;
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 30;
    setUserScrolledUp(!isAtBottom);
  };

  const scrollToBottom = () => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
      setUserScrolledUp(false);
    }
  };

  useEffect(() => {
    if (isOpen && !userScrolledUp) {
      scrollToBottom();
    }
  }, [logs, isOpen, userScrolledUp]);

  const handleCopyLogs = () => {
    const textToCopy = logs
      .map((l) => `${l.timestamp}  >  ${l.message}`)
      .join("\n");

    navigator.clipboard.writeText(textToCopy);
    setIsCopied(true);
    toast.success(isEn ? "Terminal logs copied to clipboard!" : "Log terminal berhasil disalin!");
    setTimeout(() => setIsCopied(false), 2000);
  };

  return (
    <div className="w-full border border-[#2D293E] rounded-[16px] bg-[#13121F] overflow-hidden shadow-2xl transition-all">
      {/* Studio CLI Terminal Header Bar (Matching Image #2 EXACTLY with SKTL Color Palette) */}
      <div className="px-4 py-3 flex items-center justify-between bg-[#191728] border-b border-[#2D293E]">
        <div className="flex items-center space-x-3">
          {/* macOS Window Control Dots */}
          <div className="flex items-center space-x-1.5 mr-1">
            <span className="w-3 h-3 rounded-full bg-[#FF5F56] inline-block" />
            <span className="w-3 h-3 rounded-full bg-[#FFBD2E] inline-block" />
            <span className="w-3 h-3 rounded-full bg-[#27C93F] inline-block" />
          </div>

          <button
            type="button"
            onClick={onToggle}
            className="flex items-center space-x-2 text-[13px] font-mono font-semibold text-white hover:text-[#CBB9F6] transition-colors focus:outline-none"
          >
            <Terminal className="w-4 h-4 text-[#9B82E3]" />
            <span>translate-worker.log</span>
            <motion.div animate={{ rotate: isOpen ? 180 : 0 }} transition={{ duration: 0.2 }}>
              <ChevronDown className="w-4 h-4 text-[#8C889F]" />
            </motion.div>
          </button>
        </div>

        {/* Right Status Badge & Actions (Matching Image #2) */}
        <div className="flex items-center space-x-3">
          {isOpen && (
            <button
              type="button"
              onClick={handleCopyLogs}
              className="h-7 px-2.5 rounded-[6px] bg-[#221F33] hover:bg-[#2D293E] border border-[#35304B] text-[#CBB9F6] text-[11px] font-mono transition-all flex items-center space-x-1.5"
            >
              {isCopied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#51CF66]" />
                  <span className="text-[#51CF66]">{isEn ? "Copied" : "Tersalin"}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#9B82E3]" />
                  <span>{isEn ? "Copy Log" : "Salin Log"}</span>
                </>
              )}
            </button>
          )}

          {/* Dynamic Status Pill Badge (Running / Completed / Error) */}
          <span
            className={`px-3 py-0.5 rounded-full text-[11.5px] font-mono font-bold border transition-all ${
              isFailed
                ? "bg-[#FF6B6B]/20 text-[#FF6B6B] border-[#FF6B6B]/40"
                : isRunning
                ? "bg-[#7950F2]/20 text-[#B197FC] border-[#7950F2]/40 animate-pulse"
                : "bg-[#51CF66]/20 text-[#51CF66] border-[#51CF66]/40"
            }`}
          >
            {isFailed ? "Error" : isRunning ? "Running" : "Completed"}
          </span>
        </div>
      </div>

      {/* Terminal Log Console Body (Matching Image #2: HH:mm:ss > message + cursor) */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="relative overflow-hidden bg-[#13121F]"
          >
            <div
              ref={logContainerRef}
              onScroll={handleScroll}
              className="p-4 max-h-64 overflow-y-auto space-y-2 font-mono text-[13px] text-[#E2E0EC] selection:bg-[#7357C4]/40 selection:text-white"
            >
              {filteredLogs.length === 0 ? (
                <p className="text-[#7A7490] text-[12px] italic py-3 text-center">
                  22:59:54 &gt; {isEn ? "Waiting for translation pipeline log output..." : "Memulai koneksi log terjemahan..."}
                </p>
              ) : (
                filteredLogs.map((log, index) => {
                  const isLast = index === filteredLogs.length - 1;
                  const isErr = log.level === "error";
                  const isSuccess = log.level === "success";

                  return (
                    <div
                      key={log.id}
                      className="flex items-start space-x-3 py-0.5 px-1 rounded hover:bg-[#1C1A2E] transition-colors leading-relaxed"
                    >
                      {/* Timestamp (Dim Gray) */}
                      <span className="text-[#7A7490] tabular-nums select-none flex-shrink-0">
                        {log.timestamp}
                      </span>

                      {/* Arrow Separator > */}
                      <span className="text-[#9B82E3] font-bold select-none flex-shrink-0">
                        &gt;
                      </span>

                      {/* Log Message Text with Vector Icons & Typewriter Effect */}
                      <span className={`break-words inline-flex items-center flex-wrap ${isErr ? "text-[#FF8787] font-semibold" : isSuccess ? "text-[#51CF66] font-medium" : "text-[#E2E0EC]"}`}>
                        {isSuccess && <CheckCircle2 className="w-3.5 h-3.5 text-[#51CF66] mr-1.5 flex-shrink-0 inline" />}
                        {isErr && <AlertCircle className="w-3.5 h-3.5 text-[#FF8787] mr-1.5 flex-shrink-0 inline" />}
                        <TypewriterText text={log.message} isLatest={isLast && isRunning} />
                        {/* Blinking Cursor Block on latest running log line */}
                        {isLast && isRunning && (
                          <span className="inline-block w-2 h-4 ml-1.5 bg-[#9B82E3] animate-pulse align-middle" />
                        )}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            {/* Jump to Bottom Floating Terminal Pill */}
            {userScrolledUp && (
              <button
                type="button"
                onClick={scrollToBottom}
                className="absolute bottom-3 right-3 px-3 py-1.5 rounded-full bg-[#7950F2] text-white text-[11px] font-mono shadow-lg flex items-center space-x-1.5 hover:bg-[#6940E0] transition-all border border-white/20"
              >
                <ArrowDown className="w-3.5 h-3.5" />
                <span>{isEn ? "Latest Output" : "Output Terbaru"}</span>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
