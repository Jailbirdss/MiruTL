"use client";

import React, { useState, useRef, useCallback, useEffect } from "react";
import { useI18n } from "@/lib/i18n";
import { MoveHorizontal } from "lucide-react";

interface CompareViewProps {
  originalUrl: string;
  resultUrl: string;
}

interface ImageSize {
  url: string;
  width: number;
  height: number;
}

function readSize(image: HTMLImageElement, url: string): ImageSize {
  return { url, width: image.naturalWidth, height: image.naturalHeight };
}

export const CompareView: React.FC<CompareViewProps> = ({
  originalUrl,
  resultUrl,
}) => {
  const { lang } = useI18n();
  const isEn = lang === "en";
  const [sliderPosition, setSliderPosition] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const [originalSize, setOriginalSize] = useState<ImageSize | null>(null);
  const [resultSize, setResultSize] = useState<ImageSize | null>(null);
  const [available, setAvailable] = useState({ width: 0, height: 0 });
  const viewportRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setAvailable({ width, height });
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  const handleMove = useCallback(
    (clientX: number) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const x = clientX - rect.left;
      let percentage = (x / rect.width) * 100;
      if (percentage < 0) percentage = 0;
      if (percentage > 100) percentage = 100;
      setSliderPosition(percentage);
    },
    []
  );

  const handleMouseDown = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsDragging(true);
  };
  const handleMouseUp = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isDragging) return;
    handleMove(e.clientX);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (e.touches.length > 0) {
      handleMove(e.touches[0].clientX);
    }
  };

  const resolveFullUrl = (url: string) => {
    if (!url) return "";
    if (url.startsWith("data:") || url.startsWith("blob:") || url.startsWith("http://") || url.startsWith("https://")) {
      return url;
    }
    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || "http://127.0.0.1:8000";
    return `${backendUrl}${url.startsWith("/") ? "" : "/"}${url}`;
  };

  const original = originalSize?.url === originalUrl ? originalSize : null;
  const result = resultSize?.url === resultUrl ? resultSize : null;
  const scale = original && original.width > 0 && original.height > 0
    ? Math.min(1, available.width / original.width, available.height / original.height)
    : 0;
  const frameWidth = original ? original.width * scale : 0;
  const frameHeight = original ? original.height * scale : 0;
  // Older LaMa outputs may have right/bottom padding. Render at the same
  // pixel scale as the original and let the shared frame clip those edges.
  const padded = original && result &&
    result.width === Math.ceil(original.width / 8) * 8 &&
    result.height === Math.ceil(original.height / 8) * 8;
  const overlaySize = padded
    ? { width: result.width * scale, height: result.height * scale }
    : { width: frameWidth, height: frameHeight };

  return (
    <div className="flex flex-col items-center select-none w-full h-full justify-center">
      {/* Sleek Top Indicator Bar (Does NOT overlap comic image content) */}
      <div className="w-auto min-w-[280px] shrink-0 flex items-center justify-between px-4 py-1.5 mb-2 bg-[var(--surface-muted)] border border-[var(--border)] rounded-full text-xs font-semibold shadow-xs gap-3">
        <div className="flex items-center gap-2 text-[var(--fg-subtle)] shrink-0">
          <span className="w-2 h-2 rounded-full bg-slate-400" />
          <span className="whitespace-nowrap">{isEn ? "Original (Left)" : "Komik Asli (Kiri)"}</span>
        </div>
        <div className="px-2 py-0.5 rounded-md bg-[var(--surface)] text-[11px] text-[var(--fg-muted)] font-mono tabular-nums border border-[var(--border)] shrink-0">
          {Math.round(sliderPosition)}%
        </div>
        <div className="flex items-center gap-2 text-[var(--accent-600)] shrink-0">
          <span className="whitespace-nowrap">{isEn ? "Translated (Right)" : "Hasil Terjemahan (Kanan)"}</span>
          <span className="w-2 h-2 rounded-full bg-[var(--accent-600)]" />
        </div>
      </div>

      <div ref={viewportRef} className="flex min-h-0 w-full flex-1 items-center justify-center">
      <div
        ref={containerRef}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onMouseMove={handleMouseMove}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onClick={(e) => {
          e.stopPropagation();
          handleMove(e.clientX);
        }}
        className="relative shrink-0 rounded-[10px] overflow-hidden shadow-sm block cursor-ew-resize react-transform-component-no-pan"
        style={{ width: frameWidth, height: frameHeight }}
      >
        {/* Layer 1: Original Image (Bottom) */}
        <img
          src={resolveFullUrl(originalUrl)}
          alt="Original"
          draggable={false}
          onLoad={(event) => setOriginalSize(readSize(event.currentTarget, originalUrl))}
          className="pointer-events-none absolute inset-0 h-full w-full max-w-none object-fill"
        />

        {/* Layer 2: Translated Image (Top with Clipped Overlay) */}
        <div
          className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none"
          style={{
            clipPath: `polygon(${sliderPosition}% 0, 100% 0, 100% 100%, ${sliderPosition}% 100%)`,
          }}
        >
          <img
            src={resolveFullUrl(resultUrl)}
            alt="Translated"
            draggable={false}
            onLoad={(event) => setResultSize(readSize(event.currentTarget, resultUrl))}
            style={overlaySize}
            className="w-full h-full max-w-none object-contain object-left-top block"
          />
        </div>

        {/* Vertical Divider Slider Handle */}
        <div
          className="absolute top-0 bottom-0 z-10 w-[2px] -ml-[1px] bg-white shadow-[0_0_12px_rgba(0,0,0,0.5)] pointer-events-none"
          style={{ left: `${sliderPosition}%` }}
        >
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[var(--accent-600)] text-white shadow-xl border-2 border-white flex items-center justify-center pointer-events-auto cursor-ew-resize">
            <MoveHorizontal className="w-4 h-4 text-white" />
          </div>
        </div>
      </div>
      </div>
    </div>
  );
};
