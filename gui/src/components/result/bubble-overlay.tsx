import React, { useRef, useState, useCallback, useEffect } from "react";
import { Check, X, RotateCw } from "lucide-react";

export interface BubbleItem {
  id: number;
  bbox: [number, number, number, number]; // [x1, y1, x2, y2]
  text_ocr: string;
  text_translated: string;
  label?: string;
  fontSize?: number;
  fontFamily?: string;
  isBold?: boolean;
  isItalic?: boolean;
  offset_x?: number;
  offset_y?: number;
  textColor?: string;
  strokeColor?: string;
  rotation?: number;
}

interface BubbleOverlayProps {
  imageUrl: string;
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
}

function wrapText(text: string, maxW: number, fontSize: number): string[] {
  if (!text) return [];
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";
  const charWidth = fontSize * 0.55;
  const maxChars = Math.max(1, Math.floor(maxW / charWidth));

  for (const word of words) {
    if ((current + " " + word).trim().length <= maxChars) {
      current = (current + " " + word).trim();
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export const BubbleOverlay: React.FC<BubbleOverlayProps> = ({
  imageUrl,
  bubbles,
  showBubbles,
  selectedBubbleId,
  onSelectBubble,
  onSaveEditedBubble,
  onDeleteBubble,
  onUpdateBubbleBBox,
}) => {
  const imgRef = useRef<HTMLImageElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [naturalDimensions, setNaturalDimensions] = useState<{ width: number; height: number } | null>(null);
  const [editingBubbleId, setEditingBubbleId] = useState<number | null>(null);
  const [editingText, setEditingText] = useState<string>("");

  // Local bboxes & rotations for real-time drag preview (keyed by bubble id)
  const [localBBoxes, setLocalBBoxes] = useState<Map<number, [number, number, number, number]>>(new Map());
  const [localRotations, setLocalRotations] = useState<Map<number, number>>(new Map());

  // Sync local state when bubbles prop changes
  useEffect(() => {
    setLocalBBoxes(new Map(bubbles.map((b) => [b.id, b.bbox])));
    setLocalRotations(new Map(bubbles.map((b) => [b.id, b.rotation || 0])));
  }, [bubbles]);

  // Drag & Resize state
  const dragStateRef = useRef<{
    bubbleId: number;
    action: "move" | "resize-nw" | "resize-ne" | "resize-sw" | "resize-se";
    startPos: { x: number; y: number };
    startBBox: [number, number, number, number];
  } | null>(null);

  // Rotate state
  const rotateStateRef = useRef<{
    bubbleId: number;
    center: { x: number; y: number };
    startMouseAngle: number;
    startRotation: number;
  } | null>(null);

  const [isDragging, setIsDragging] = useState(false);

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const target = e.currentTarget;
    setNaturalDimensions({ width: target.naturalWidth, height: target.naturalHeight });
  };

  const handleStartInlineEdit = (b: BubbleItem, e: React.MouseEvent) => {
    e.stopPropagation();
    onSelectBubble(b.id);
    setEditingText(b.text_translated);
    setEditingBubbleId(b.id);
  };

  const handleSaveInlineEdit = (id: number, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (onSaveEditedBubble) onSaveEditedBubble(id, editingText);
    setEditingBubbleId(null);
  };

  // Convert client mouse → SVG viewBox coordinates
  const getSvgCoordinates = useCallback(
    (e: MouseEvent): { x: number; y: number } | null => {
      if (!svgRef.current || !naturalDimensions) return null;
      const rect = svgRef.current.getBoundingClientRect();
      const scaleX = naturalDimensions.width / rect.width;
      const scaleY = naturalDimensions.height / rect.height;
      return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY,
      };
    },
    [naturalDimensions]
  );

  const handleMouseDownOnBubble = (
    b: BubbleItem,
    action: "move" | "resize-nw" | "resize-ne" | "resize-sw" | "resize-se",
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    onSelectBubble(b.id);

    if (!svgRef.current || !naturalDimensions) return;
    const rect = svgRef.current.getBoundingClientRect();
    const scaleX = naturalDimensions.width / rect.width;
    const scaleY = naturalDimensions.height / rect.height;
    const startPos = {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };

    dragStateRef.current = {
      bubbleId: b.id,
      action,
      startPos,
      startBBox: (localBBoxes.get(b.id) ?? b.bbox).slice() as [number, number, number, number],
    };
    setIsDragging(true);
  };

  const handleMouseDownOnRotate = (b: BubbleItem, e: React.MouseEvent) => {
    e.stopPropagation();
    onSelectBubble(b.id);

    if (!svgRef.current || !naturalDimensions) return;
    const rect = svgRef.current.getBoundingClientRect();
    const scaleX = naturalDimensions.width / rect.width;
    const scaleY = naturalDimensions.height / rect.height;

    const [x1, y1, x2, y2] = localBBoxes.get(b.id) ?? b.bbox;
    const w = x2 - x1;
    const h = y2 - y1;
    const center = { x: x1 + w / 2, y: y1 + h / 2 };

    const mouseX = (e.clientX - rect.left) * scaleX;
    const mouseY = (e.clientY - rect.top) * scaleY;
    const startMouseAngle = Math.atan2(mouseY - center.y, mouseX - center.x) * (180 / Math.PI);

    rotateStateRef.current = {
      bubbleId: b.id,
      center,
      startMouseAngle,
      startRotation: localRotations.get(b.id) ?? b.rotation ?? 0,
    };
    setIsDragging(true);
  };

  // Compute new bbox from drag delta — pure function, no state read
  const computeNewBBox = (
    action: string,
    startBBox: [number, number, number, number],
    dx: number,
    dy: number,
    imgW: number,
    imgH: number
  ): [number, number, number, number] => {
    let [x1, y1, x2, y2] = startBBox;
    if (action === "move") {
      const w = x2 - x1;
      const h = y2 - y1;
      const nx1 = Math.max(0, Math.min(imgW - w, x1 + dx));
      const ny1 = Math.max(0, Math.min(imgH - h, y1 + dy));
      return [Math.round(nx1), Math.round(ny1), Math.round(nx1 + w), Math.round(ny1 + h)];
    } else if (action === "resize-se") {
      return [x1, y1, Math.max(x1 + 24, Math.min(imgW, Math.round(x2 + dx))), Math.max(y1 + 24, Math.min(imgH, Math.round(y2 + dy)))];
    } else if (action === "resize-sw") {
      return [Math.max(0, Math.min(x2 - 24, Math.round(x1 + dx))), y1, x2, Math.max(y1 + 24, Math.min(imgH, Math.round(y2 + dy)))];
    } else if (action === "resize-ne") {
      return [x1, Math.max(0, Math.min(y2 - 24, Math.round(y1 + dy))), Math.max(x1 + 24, Math.min(imgW, Math.round(x2 + dx))), y2];
    } else if (action === "resize-nw") {
      return [Math.max(0, Math.min(x2 - 24, Math.round(x1 + dx))), Math.max(0, Math.min(y2 - 24, Math.round(y1 + dy))), x2, y2];
    }
    return [x1, y1, x2, y2];
  };

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      // 1. Move / Resize handling
      const ds = dragStateRef.current;
      if (ds && naturalDimensions) {
        const pos = getSvgCoordinates(e);
        if (pos) {
          const dx = pos.x - ds.startPos.x;
          const dy = pos.y - ds.startPos.y;
          const newBBox = computeNewBBox(ds.action, ds.startBBox, dx, dy, naturalDimensions.width, naturalDimensions.height);

          setLocalBBoxes((prev) => {
            const next = new Map(prev);
            next.set(ds.bubbleId, newBBox);
            return next;
          });
        }
        return;
      }

      // 2. Rotate handling
      const rs = rotateStateRef.current;
      if (rs && naturalDimensions) {
        const pos = getSvgCoordinates(e);
        if (pos) {
          const currentMouseAngle = Math.atan2(pos.y - rs.center.y, pos.x - rs.center.x) * (180 / Math.PI);
          const deltaAngle = currentMouseAngle - rs.startMouseAngle;
          let newRotation = Math.round(rs.startRotation + deltaAngle);
          
          // Smart snap to 0°, 90°, 180°, -90° when within 4 degrees
          if (Math.abs(newRotation) < 4) newRotation = 0;
          else if (Math.abs(newRotation - 90) < 4) newRotation = 90;
          else if (Math.abs(newRotation + 90) < 4) newRotation = -90;
          else if (Math.abs(newRotation - 180) < 4) newRotation = 180;
          else if (Math.abs(newRotation + 180) < 4) newRotation = -180;

          // Keep within [-180, 180]
          if (newRotation > 180) newRotation -= 360;
          if (newRotation < -180) newRotation += 360;

          setLocalRotations((prev) => {
            const next = new Map(prev);
            next.set(rs.bubbleId, newRotation);
            return next;
          });
        }
      }
    },
    [getSvgCoordinates, naturalDimensions]
  );

  const handleMouseUp = useCallback(
    (e: MouseEvent) => {
      // 1. Move / Resize end
      const ds = dragStateRef.current;
      dragStateRef.current = null;

      if (ds && naturalDimensions && onUpdateBubbleBBox) {
        const pos = getSvgCoordinates(e);
        if (pos) {
          const dx = pos.x - ds.startPos.x;
          const dy = pos.y - ds.startPos.y;
          // Only trigger backend re-render if user actually dragged > 4px (not a simple click)
          if (Math.hypot(dx, dy) > 4) {
            const finalBBox = computeNewBBox(ds.action, ds.startBBox, dx, dy, naturalDimensions.width, naturalDimensions.height);
            onUpdateBubbleBBox(ds.bubbleId, finalBBox);
          } else {
            // Revert localBBoxes if it was just a click
            setLocalBBoxes((prev) => {
              const next = new Map(prev);
              next.delete(ds.bubbleId);
              return next;
            });
          }
        }
      }

      // 2. Rotate end
      const rs = rotateStateRef.current;
      rotateStateRef.current = null;

      if (rs && onSaveEditedBubble) {
        const finalRotation = localRotations.get(rs.bubbleId) ?? rs.startRotation;
        const b = bubbles.find((item) => item.id === rs.bubbleId);
        if (b) {
          onSaveEditedBubble(
            b.id,
            b.text_translated,
            b.fontSize,
            b.fontFamily,
            b.isBold,
            b.isItalic,
            b.offset_x,
            b.offset_y,
            b.textColor,
            b.strokeColor,
            finalRotation
          );
        }
      }

      setIsDragging(false);
    },
    [bubbles, getSvgCoordinates, naturalDimensions, onSaveEditedBubble, onUpdateBubbleBBox, localRotations]
  );

  useEffect(() => {
    if (isDragging) {
      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp);
      return () => {
        window.removeEventListener("mousemove", handleMouseMove);
        window.removeEventListener("mouseup", handleMouseUp);
      };
    }
  }, [isDragging, handleMouseMove, handleMouseUp]);

  return (
    <div className="relative inline-block max-h-[calc(100vh-140px)] select-none">
      <img
        ref={imgRef}
        src={imageUrl}
        alt="Bubble Overlay Base"
        onLoad={handleImageLoad}
        className="max-h-[calc(100vh-140px)] object-contain rounded-[10px] shadow-sm block"
        draggable={false}
      />

      {/* SVG Overlay: bounding boxes, drag handles, rotate handle */}
      {naturalDimensions && (
        <svg
          ref={svgRef}
          className="absolute inset-0 w-full h-full pointer-events-auto"
          style={{ overflow: "visible" }}
          viewBox={`0 0 ${naturalDimensions.width} ${naturalDimensions.height}`}
          preserveAspectRatio="xMidYMid meet"
        >
          {bubbles.map((b) => {
            const [x1, y1, x2, y2] = localBBoxes.get(b.id) ?? b.bbox;
            const currentRotation = localRotations.get(b.id) ?? b.rotation ?? 0;
            const w = Math.max(24, x2 - x1);
            const h = Math.max(24, y2 - y1);
            const isSelected = selectedBubbleId === b.id;
            const isEditing = editingBubbleId === b.id;

            return (
              <g
                key={b.id}
                id={`bubble-${b.id}`}
                transform={`rotate(${currentRotation}, ${x1 + w / 2}, ${y1 + h / 2})`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectBubble(b.id);
                }}
                className="cursor-pointer"
              >
                {/* Bounding box rect */}
                {showBubbles && (
                  <rect
                    x={x1}
                    y={y1}
                    width={w}
                    height={h}
                    rx={8}
                    fill={isSelected ? "rgba(115, 87, 196, 0.10)" : "rgba(139, 111, 214, 0.04)"}
                    stroke={isSelected ? "#7357C4" : "#8B6FD6"}
                    strokeWidth={isSelected ? 2.5 : 1.5}
                    strokeDasharray={isSelected ? undefined : "5 3"}
                    onMouseDown={(e) => handleMouseDownOnBubble(b, "move", e)}
                    className="cursor-move"
                  />
                )}

                {/* Corner resize handles when selected */}
                {showBubbles && isSelected && (
                  <>
                    <circle cx={x1} cy={y1} r={7} fill="#7357C4" stroke="#fff" strokeWidth={2} className="cursor-nwse-resize" onMouseDown={(e) => handleMouseDownOnBubble(b, "resize-nw", e)} />
                    <circle cx={x2} cy={y1} r={7} fill="#7357C4" stroke="#fff" strokeWidth={2} className="cursor-nesw-resize" onMouseDown={(e) => handleMouseDownOnBubble(b, "resize-ne", e)} />
                    <circle cx={x1} cy={y2} r={7} fill="#7357C4" stroke="#fff" strokeWidth={2} className="cursor-nesw-resize" onMouseDown={(e) => handleMouseDownOnBubble(b, "resize-sw", e)} />
                    <circle cx={x2} cy={y2} r={7} fill="#7357C4" stroke="#fff" strokeWidth={2} className="cursor-nwse-resize" onMouseDown={(e) => handleMouseDownOnBubble(b, "resize-se", e)} />

                    {/* Smart Rotate Handle: 52px above if top space allows, 52px below if flipped to bottom */}
                    {(() => {
                      // Chip label (#N ✏️ ✕) height is 24px (at y1-32 when top, or y2+8 when bottom).
                      // When top: rotate circle center at y1-52 (occupies y1-62 to y1-42), chip top at y1-32 -> 10px gap.
                      // When bottom: rotate circle center at y2+52 (occupies y2+42 to y2+62), chip bottom at y2+32 -> 10px gap.
                      const rotateAbove = y1 >= 56;
                      const ry = rotateAbove ? y1 - 52 : y2 + 52;
                      const rStemY = rotateAbove ? y1 : y2;
                      return (
                        <>
                          <line x1={x1 + w / 2} y1={rStemY} x2={x1 + w / 2} y2={ry} stroke="#7357C4" strokeWidth={2} strokeDasharray="3 2" />
                          <g
                            transform={`translate(${x1 + w / 2}, ${ry})`}
                            onMouseDown={(e) => handleMouseDownOnRotate(b, e)}
                            className="cursor-grab active:cursor-grabbing group/rot"
                          >
                            <circle
                              cx={0}
                              cy={0}
                              r={10}
                              fill="#7357C4"
                              stroke="#ffffff"
                              strokeWidth={2}
                              className="group-hover/rot:fill-[#5B43A8] transition-colors"
                            />
                            <g transform="scale(0.44) translate(-12, -12)" style={{ pointerEvents: "none" }}>
                              <path
                                d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"
                                fill="none"
                                stroke="#ffffff"
                                strokeWidth="2.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M21 3v5h-5"
                                fill="none"
                                stroke="#ffffff"
                                strokeWidth="2.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </g>
                          </g>
                        </>
                      );
                    })()}
                  </>
                )}

                {/* Index chip + edit/trash icons with smart position flip */}
                {showBubbles && (
                  (() => {
                    const chipAbove = y1 >= 36;
                    const chipY = chipAbove ? y1 - 32 : (y2 + 36 <= naturalDimensions.height ? y2 + 8 : y1 + 4);
                    return (
                      <g transform={`translate(${x1}, ${chipY})`}>
                        <rect x={0} y={0} width={isSelected && onDeleteBubble ? 70 : 50} height={24} rx={6} fill={isSelected ? "#7357C4" : "#8B6FD6"} />
                        <text x={14} y={16} fill="#fff" fontSize={11} fontWeight="bold" textAnchor="middle">
                          #{b.id + 1}
                        </text>
                        {/* Pencil edit icon (centered at x=34, y=12) */}
                        <g transform="translate(34, 12)" onClick={(e) => handleStartInlineEdit(b, e)} className="hover:opacity-80 cursor-pointer">
                          <circle cx={0} cy={0} r={8} fill="#fff" opacity={0.3} />
                          <g transform="scale(0.38) translate(-12, -12)" style={{ pointerEvents: "none" }}>
                            <path
                              d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"
                              fill="none"
                              stroke="#ffffff"
                              strokeWidth="2.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </g>
                        </g>
                        {/* Trash / Delete icon (selected only, centered at x=54, y=12) */}
                        {isSelected && onDeleteBubble && (
                          <g transform="translate(54, 12)" onClick={(e) => { e.stopPropagation(); onDeleteBubble(b.id); }} className="hover:opacity-80 cursor-pointer">
                            <circle cx={0} cy={0} r={8} fill="#EF4444" opacity={0.95} />
                            <path d="M-2.8 -2.8 L2.8 2.8 M2.8 -2.8 L-2.8 2.8" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" style={{ pointerEvents: "none" }} />
                          </g>
                        )}
                      </g>
                    );
                  })()
                )}



                {/* Inline edit popover with smart bounds check so it NEVER clips */}
                {isEditing && (
                  (() => {
                    const popoverW = Math.max(280, w);
                    const popoverH = 175;
                    let popoverX = x1;
                    let popoverY = y1 + h + 8;

                    // If popover overflows bottom of canvas, flip above bubble
                    if (popoverY + popoverH > naturalDimensions.height) {
                      popoverY = Math.max(8, y1 - popoverH - 8);
                    }
                    // If popover overflows right of canvas, adjust left
                    if (popoverX + popoverW > naturalDimensions.width) {
                      popoverX = Math.max(8, naturalDimensions.width - popoverW - 8);
                    }

                    return (
                      <foreignObject x={popoverX} y={popoverY} width={popoverW} height={popoverH}>
                        <div
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            background: "white",
                            border: "2px solid #7357C4",
                            borderRadius: 12,
                            padding: 12,
                            boxShadow: "0 20px 40px rgba(0,0,0,0.35)",
                            display: "flex",
                            flexDirection: "column",
                            gap: 8,
                            fontFamily: "sans-serif",
                            boxSizing: "border-box",
                            width: "100%",
                            height: "100%",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                            <span style={{ fontSize: 11, fontWeight: "bold", color: "#7357C4", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                              Edit Balon #{b.id + 1}
                            </span>
                            <button type="button" onClick={() => setEditingBubbleId(null)} style={{ background: "none", border: "none", cursor: "pointer", padding: 2, color: "#64748b" }}>
                              <X style={{ width: 14, height: 14 }} />
                            </button>
                          </div>
                          <textarea
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            autoFocus
                            rows={3}
                            style={{
                              width: "100%",
                              fontSize: 12,
                              padding: 8,
                              border: "1px solid #cbd5e1",
                              borderRadius: 8,
                              outline: "none",
                              color: "#0f172a",
                              background: "#f8fafc",
                              resize: "none",
                              boxSizing: "border-box",
                              flex: 1,
                            }}
                          />
                          <button
                            type="button"
                            onClick={(e) => handleSaveInlineEdit(b.id, e)}
                            style={{
                              width: "100%",
                              padding: 6,
                              background: "#7357C4",
                              color: "white",
                              fontSize: 12,
                              fontWeight: "bold",
                              border: "none",
                              borderRadius: 8,
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              gap: 6,
                            }}
                          >
                            <Check style={{ width: 14, height: 14 }} />
                            <span>Simpan</span>
                          </button>
                        </div>
                      </foreignObject>
                    );
                  })()
                )}
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
};
