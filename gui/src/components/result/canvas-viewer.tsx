"use client";

import React, { useRef } from "react";
import { TransformWrapper, TransformComponent } from "react-zoom-pan-pinch";
import { CompareView } from "./compare-view";
import { BubbleOverlay, type BubbleItem } from "./bubble-overlay";
import type { ResultTab } from "./view-tabs";

interface CanvasViewerProps {
  activeTab: ResultTab | "original";
  originalUrl: string;
  resultUrl: string;
  bubbles: BubbleItem[];
  showBubbles: boolean;
  selectedBubbleId: number | null;
  onSelectBubble: (id: number | null) => void;
  onSaveEditedBubble?: (
    id: number,
    newText: string,
    newFontSize?: number,
    fontFamily?: string,
    isBold?: boolean,
    isItalic?: boolean,
    offset_x?: number,
    offset_y?: number,
    textColor?: string,
    strokeColor?: string,
    rotation?: number
  ) => void;
  onDeleteBubble?: (id: number) => void;
  onUpdateBubbleBBox?: (id: number, newBBox: [number, number, number, number]) => void;
  transformRef: any;
  onScaleChange?: (scalePercent: number) => void;
}

export const CanvasViewer: React.FC<CanvasViewerProps> = ({
  activeTab,
  originalUrl,
  resultUrl,
  bubbles,
  showBubbles,
  selectedBubbleId,
  onSelectBubble,
  onSaveEditedBubble,
  onDeleteBubble,
  onUpdateBubbleBBox,
  transformRef,
  onScaleChange,
}) => {
  const resolveFullUrl = (url: string) => {
    if (!url) return "";
    if (url.startsWith("data:") || url.startsWith("blob:") || url.startsWith("http://") || url.startsWith("https://")) {
      return url;
    }
    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || "http://127.0.0.1:8000";
    return `${backendUrl}${url.startsWith("/") ? "" : "/"}${url}`;
  };

  const finalResultUrl = resolveFullUrl(resultUrl);
  const finalOriginalUrl = resolveFullUrl(originalUrl);

  return (
    <div className="w-full h-full flex-1 bg-[var(--surface-muted)] flex items-center justify-center relative overflow-hidden">
      <TransformWrapper
        ref={transformRef}
        initialScale={1}
        minScale={1.0}
        maxScale={5.0}
        centerOnInit
        limitToBounds={true}
        wheel={{ step: 0.003 }}
        doubleClick={{ disabled: false, mode: "zoomIn" }}
        panning={{ velocityDisabled: true }}
        onTransform={(ref: any) => {
          if (onScaleChange) {
            onScaleChange(Math.round(ref.state.scale * 100));
          }
        }}
      >
        {() => (
          <TransformComponent
            wrapperStyle={{ width: "100%", height: "100%", maxHeight: "calc(100vh - 80px)" }}
            contentStyle={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}
          >
            <div className="flex items-center justify-center w-full h-full p-4 overflow-hidden">
              {activeTab === "compare" ? (
                <CompareView originalUrl={finalOriginalUrl} resultUrl={finalResultUrl} />
              ) : activeTab === "original" ? (
                <div className="relative inline-block max-w-full max-h-full shadow-2xl rounded-[8px] overflow-hidden select-none">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={finalOriginalUrl} alt="Original Comic Page" className="block max-w-full max-h-[calc(100vh-120px)] object-contain pointer-events-none" />
                </div>
              ) : (
                <BubbleOverlay
                  imageUrl={finalResultUrl}
                  bubbles={bubbles}
                  showBubbles={showBubbles}
                  selectedBubbleId={selectedBubbleId}
                  onSelectBubble={onSelectBubble}
                  onSaveEditedBubble={onSaveEditedBubble}
                  onDeleteBubble={onDeleteBubble}
                  onUpdateBubbleBBox={onUpdateBubbleBBox}
                />
              )}
            </div>
          </TransformComponent>
        )}
      </TransformWrapper>
    </div>
  );
};
