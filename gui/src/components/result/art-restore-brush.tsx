"use client";

import React, { useRef, useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { TransformWrapper, TransformComponent } from "react-zoom-pan-pinch";
import {
  Brush,
  RotateCcw,
  Trash2,
  Check,
  X,
  Eraser,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Info,
  Hand,
  Sparkles,
  Palette,
} from "lucide-react";

import { useI18n } from "@/lib/i18n";

export type BrushMode = "restore" | "color" | "eraser";

interface HistorySnapshot {
  maskData: ImageData;
  colorData: ImageData;
}

interface ArtRestoreBrushProps {
  originalUrl: string;
  resultUrl: string;
  onSaveRestoredImage: (dataUrl: string) => void;
  onClose: () => void;
}

export const ArtRestoreBrush: React.FC<ArtRestoreBrushProps> = ({
  originalUrl,
  resultUrl,
  onSaveRestoredImage,
  onClose,
}) => {
  const { lang } = useI18n();
  const isEn = lang === "en";
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const colorCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const transformRef = useRef<any>(null);

  const [brushSize, setBrushSize] = useState<number>(24);
  const [brushMode, setBrushMode] = useState<BrushMode>("restore");
  const [customColor, setCustomColor] = useState<string>("#ffffff");
  const [isPanMode, setIsPanMode] = useState<boolean>(false);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [strokeHistory, setStrokeHistory] = useState<HistorySnapshot[]>([]);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const [scalePercent, setScalePercent] = useState<number>(100);

  const origImgRef = useRef<HTMLImageElement | null>(null);
  const resImgRef = useRef<HTMLImageElement | null>(null);

  // Helper to resolve full URL for images (handling relative / static backend paths)
  const resolveFullUrl = (url: string) => {
    if (!url) return "";
    if (url.startsWith("data:") || url.startsWith("blob:") || url.startsWith("http://") || url.startsWith("https://")) {
      return url;
    }
    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || "http://127.0.0.1:8000";
    return `${backendUrl}${url.startsWith("/") ? "" : "/"}${url}`;
  };

  // Initialize Canvas & load images
  useEffect(() => {
    let isSubscribed = true;

    const origImg = new Image();
    const resImg = new Image();

    const finalOrigUrl = resolveFullUrl(originalUrl);
    const finalResUrl = resolveFullUrl(resultUrl);

    if (finalOrigUrl.startsWith("http://") || finalOrigUrl.startsWith("https://")) {
      origImg.crossOrigin = "anonymous";
    }
    if (finalResUrl.startsWith("http://") || finalResUrl.startsWith("https://")) {
      resImg.crossOrigin = "anonymous";
    }

    let loadedCount = 0;
    const checkLoaded = () => {
      loadedCount++;
      if (loadedCount >= 2 && isSubscribed) {
        origImgRef.current = origImg;
        resImgRef.current = resImg;

        const w = resImg.naturalWidth || origImg.naturalWidth || 800;
        const h = resImg.naturalHeight || origImg.naturalHeight || 1200;

        const mainCanvas = canvasRef.current;
        if (!mainCanvas) return;

        mainCanvas.width = w;
        mainCanvas.height = h;

        // Mask canvas for original image restore
        const maskCanvas = document.createElement("canvas");
        maskCanvas.width = w;
        maskCanvas.height = h;
        maskCanvasRef.current = maskCanvas;

        // Color canvas for custom solid paint
        const colorCanvas = document.createElement("canvas");
        colorCanvas.width = w;
        colorCanvas.height = h;
        colorCanvasRef.current = colorCanvas;

        const maskCtx = maskCanvas.getContext("2d");
        const colorCtx = colorCanvas.getContext("2d");
        const mainCtx = mainCanvas.getContext("2d");

        if (mainCtx && maskCtx && colorCtx) {
          if (resImg.naturalWidth > 0) {
            mainCtx.drawImage(resImg, 0, 0, w, h);
          } else if (origImg.naturalWidth > 0) {
            mainCtx.drawImage(origImg, 0, 0, w, h);
          }
          const initialSnapshot: HistorySnapshot = {
            maskData: maskCtx.getImageData(0, 0, w, h),
            colorData: colorCtx.getImageData(0, 0, w, h),
          };
          setStrokeHistory([initialSnapshot]);
        }

        setIsLoaded(true);
      }
    };

    origImg.onload = checkLoaded;
    resImg.onload = checkLoaded;

    origImg.onerror = () => {
      console.warn("Original image failed to load in ArtRestoreBrush, using result fallback");
      checkLoaded();
    };
    resImg.onerror = () => {
      console.warn("Result image failed to load in ArtRestoreBrush");
      checkLoaded();
    };

    origImg.src = finalOrigUrl;
    resImg.src = finalResUrl;

    return () => {
      isSubscribed = false;
    };
  }, [originalUrl, resultUrl]);

  // Redraw Main Canvas with Restore Mask & Custom Color Layer
  const renderComposite = () => {
    const mainCanvas = canvasRef.current;
    const maskCanvas = maskCanvasRef.current;
    const colorCanvas = colorCanvasRef.current;
    const origImg = origImgRef.current;
    const resImg = resImgRef.current;

    if (!mainCanvas || !maskCanvas || !colorCanvas || !origImg || !resImg) return;

    const ctx = mainCanvas.getContext("2d");
    if (!ctx) return;

    const w = mainCanvas.width;
    const h = mainCanvas.height;

    // Base: Inprinted result image
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(resImg, 0, 0, w, h);

    // Layer 1: Restored Original Comic Pixels via Mask
    ctx.save();
    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = w;
    tempCanvas.height = h;
    const tempCtx = tempCanvas.getContext("2d");

    if (tempCtx) {
      tempCtx.drawImage(maskCanvas, 0, 0);
      tempCtx.globalCompositeOperation = "source-in";
      tempCtx.drawImage(origImg, 0, 0, w, h);
    }
    ctx.drawImage(tempCanvas, 0, 0);
    ctx.restore();

    // Layer 2: Custom Solid Color Paint Strokes
    ctx.drawImage(colorCanvas, 0, 0);
  };

  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isLoaded || isPanMode) return;
    setIsDrawing(true);
    const coords = getCanvasCoords(e);
    drawStroke(coords.x, coords.y, true);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isPanMode) return;
    const coords = getCanvasCoords(e);
    if (isDrawing) {
      drawStroke(coords.x, coords.y, false);
    }
  };

  const handleMouseUp = () => {
    if (isDrawing) {
      setIsDrawing(false);
      // Save layer snapshots into history
      const maskCanvas = maskCanvasRef.current;
      const colorCanvas = colorCanvasRef.current;
      if (maskCanvas && colorCanvas) {
        const maskCtx = maskCanvas.getContext("2d");
        const colorCtx = colorCanvas.getContext("2d");
        const w = maskCanvas.width;
        const h = maskCanvas.height;

        if (maskCtx && colorCtx) {
          const snapshot: HistorySnapshot = {
            maskData: maskCtx.getImageData(0, 0, w, h),
            colorData: colorCtx.getImageData(0, 0, w, h),
          };
          setStrokeHistory((prev) => [...prev.slice(-15), snapshot]);
        }
      }
    }
  };

  const drawStroke = (x: number, y: number, isStart: boolean) => {
    const maskCanvas = maskCanvasRef.current;
    const colorCanvas = colorCanvasRef.current;
    if (!maskCanvas || !colorCanvas) return;

    const maskCtx = maskCanvas.getContext("2d");
    const colorCtx = colorCanvas.getContext("2d");
    if (!maskCtx || !colorCtx) return;

    if (brushMode === "restore") {
      // Paint original comic art pixels onto mask
      maskCtx.save();
      maskCtx.lineWidth = brushSize;
      maskCtx.lineCap = "round";
      maskCtx.lineJoin = "round";
      maskCtx.globalCompositeOperation = "source-over";
      maskCtx.strokeStyle = "rgba(255,255,255,1)";
      maskCtx.fillStyle = "rgba(255,255,255,1)";

      if (isStart) {
        maskCtx.beginPath();
        maskCtx.arc(x, y, brushSize / 2, 0, Math.PI * 2);
        maskCtx.fill();
      } else {
        maskCtx.lineTo(x, y);
        maskCtx.stroke();
        maskCtx.beginPath();
        maskCtx.moveTo(x, y);
      }
      maskCtx.restore();
    } else if (brushMode === "color") {
      // Paint custom solid color
      colorCtx.save();
      colorCtx.lineWidth = brushSize;
      colorCtx.lineCap = "round";
      colorCtx.lineJoin = "round";
      colorCtx.globalCompositeOperation = "source-over";
      colorCtx.strokeStyle = customColor;
      colorCtx.fillStyle = customColor;

      if (isStart) {
        colorCtx.beginPath();
        colorCtx.arc(x, y, brushSize / 2, 0, Math.PI * 2);
        colorCtx.fill();
      } else {
        colorCtx.lineTo(x, y);
        colorCtx.stroke();
        colorCtx.beginPath();
        colorCtx.moveTo(x, y);
      }
      colorCtx.restore();
    } else if (brushMode === "eraser") {
      // Erase both restore mask and custom color layers
      for (const cCtx of [maskCtx, colorCtx]) {
        cCtx.save();
        cCtx.lineWidth = brushSize;
        cCtx.lineCap = "round";
        cCtx.lineJoin = "round";
        cCtx.globalCompositeOperation = "destination-out";
        cCtx.strokeStyle = "rgba(0,0,0,1)";
        cCtx.fillStyle = "rgba(0,0,0,1)";

        if (isStart) {
          cCtx.beginPath();
          cCtx.arc(x, y, brushSize / 2, 0, Math.PI * 2);
          cCtx.fill();
        } else {
          cCtx.lineTo(x, y);
          cCtx.stroke();
          cCtx.beginPath();
          cCtx.moveTo(x, y);
        }
        cCtx.restore();
      }
    }

    renderComposite();
  };

  const handleUndo = () => {
    if (strokeHistory.length <= 1) return;
    const newHistory = strokeHistory.slice(0, strokeHistory.length - 1);
    setStrokeHistory(newHistory);

    const prevSnapshot = newHistory[newHistory.length - 1];
    const maskCanvas = maskCanvasRef.current;
    const colorCanvas = colorCanvasRef.current;

    if (maskCanvas && colorCanvas && prevSnapshot) {
      const maskCtx = maskCanvas.getContext("2d");
      const colorCtx = colorCanvas.getContext("2d");
      if (maskCtx && colorCtx) {
        maskCtx.putImageData(prevSnapshot.maskData, 0, 0);
        colorCtx.putImageData(prevSnapshot.colorData, 0, 0);
        renderComposite();
      }
    }
  };

  const handleClearMask = () => {
    const maskCanvas = maskCanvasRef.current;
    const colorCanvas = colorCanvasRef.current;
    if (maskCanvas) {
      const ctx = maskCanvas.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
    }
    if (colorCanvas) {
      const ctx = colorCanvas.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, colorCanvas.width, colorCanvas.height);
    }
    renderComposite();
  };

  const handleSave = () => {
    const mainCanvas = canvasRef.current;
    if (!mainCanvas) return;
    const dataUrl = mainCanvas.toDataURL("image/jpeg", 0.95);
    onSaveRestoredImage(dataUrl);
    onClose();
  };

  const handleZoomIn = () => {
    if (transformRef.current) transformRef.current.zoomIn(0.2);
  };

  const handleZoomOut = () => {
    if (transformRef.current) transformRef.current.zoomOut(0.2);
  };

  const handleResetZoom = () => {
    if (transformRef.current) transformRef.current.resetTransform();
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex flex-col items-center justify-between p-4 select-none"
      >
        {/* Floating Toolbar Header */}
        <motion.div
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -20, opacity: 0 }}
          transition={{ type: "spring", stiffness: 400, damping: 30 }}
          className="bg-[var(--surface)] border border-[var(--border)] rounded-full px-5 py-2.5 shadow-2xl flex items-center space-x-3 z-50 flex-wrap gap-y-2 justify-center max-w-full"
        >
          <div className="flex items-center space-x-1.5 font-bold text-[13px] text-[var(--fg)]">
            <Sparkles className="w-4 h-4 text-[var(--accent-600)]" />
            <span className="hidden md:inline">{isEn ? "Restoration & Clean Canvas" : "Restorasi & Clean Canvas"}</span>
          </div>

          <div className="h-4 w-px bg-[var(--border)] hidden md:block" />

          {/* Tool Mode Buttons */}
          <div className="flex items-center space-x-1 bg-[var(--surface-muted)] p-1 rounded-full border border-[var(--border)]">
            <motion.button
              type="button"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => {
                setBrushMode("restore");
                setIsPanMode(false);
              }}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold flex items-center space-x-1 transition-all cursor-pointer ${
                brushMode === "restore" && !isPanMode
                  ? "bg-[var(--accent-600)] text-white shadow-xs"
                  : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
              }`}
              title={isEn ? "Art Restore Brush (Recover original artwork/lineart)" : "Kuas Restorasi (Mengembalikan gambar/art komik asli)"}
            >
              <Brush className="w-3.5 h-3.5" />
              <span>{isEn ? "Art Restore Brush" : "Kuas Restorasi"}</span>
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => {
                setBrushMode("color");
                setIsPanMode(false);
              }}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold flex items-center space-x-1 transition-all cursor-pointer ${
                brushMode === "color" && !isPanMode
                  ? "bg-purple-600 text-white shadow-xs"
                  : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
              }`}
              title={isEn ? "Normal Brush (Paint white/custom color to erase text)" : "Kuas Biasa (Sapukan warna putih/kustom untuk bersihkan teks)"}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>{isEn ? "Normal Brush" : "Kuas Biasa"}</span>
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => {
                setBrushMode("eraser");
                setIsPanMode(false);
              }}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold flex items-center space-x-1 transition-all cursor-pointer ${
                brushMode === "eraser" && !isPanMode
                  ? "bg-rose-500 text-white shadow-xs"
                  : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
              }`}
              title={isEn ? "Eraser (Remove brush strokes)" : "Penghapus (Hapus coretan kuas)"}
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>{isEn ? "Eraser" : "Penghapus"}</span>
            </motion.button>

            <motion.button
              type="button"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => setIsPanMode(!isPanMode)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center space-x-1 transition-all cursor-pointer ${
                isPanMode
                  ? "bg-amber-500 text-white shadow-xs"
                  : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
              }`}
              title={isEn ? "Pan Image (Move around)" : "Geser Gambar (Pan Mode)"}
            >
              <Hand className="w-3.5 h-3.5" />
              <span>{isEn ? "Pan" : "Geser"}</span>
            </motion.button>
          </div>

          {/* Color Selector Container with Stable Layout */}
          <div className="flex items-center space-x-1.5 bg-[var(--surface-muted)] px-2 py-1 rounded-full border border-[var(--border)]">
            {["#ffffff", "#f8fafc", "#000000", "#ffd1d1"].map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => {
                  setCustomColor(hex);
                  if (brushMode !== "color") setBrushMode("color");
                  if (isPanMode) setIsPanMode(false);
                }}
                className={`w-4 h-4 rounded-full border shadow-2xs transition-all cursor-pointer ${
                  brushMode === "color" && customColor.toLowerCase() === hex ? "scale-125 ring-2 ring-purple-600" : "hover:scale-110 opacity-80 hover:opacity-100"
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}

            <label className="relative w-5 h-5 rounded-full border border-[var(--border)] hover:border-purple-600 cursor-pointer overflow-hidden flex items-center justify-center bg-[var(--surface)] shadow-2xs hover:scale-110 transition-all">
              <Palette className="w-3 h-3 text-purple-600" />
              <input
                type="color"
                value={customColor}
                onChange={(e) => {
                  setCustomColor(e.target.value);
                  if (brushMode !== "color") setBrushMode("color");
                  if (isPanMode) setIsPanMode(false);
                }}
                className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
                title={isEn ? "Select Custom Color (Hex)" : "Pilih Warna Kustom (Hex)"}
              />
            </label>
          </div>

          {/* Brush Size Slider */}
          {!isPanMode && (
            <div className="flex items-center space-x-2 text-[11px] font-medium text-[var(--fg-subtle)]">
              <span>{isEn ? "Size:" : "Ukuran:"}</span>
              <input
                type="range"
                min={6}
                max={80}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                className="w-16 sm:w-20 accent-[var(--accent-600)] cursor-pointer"
              />
              <span className="w-6 font-mono text-[var(--fg)] font-bold">{brushSize}px</span>
            </div>
          )}

          <div className="h-4 w-px bg-[var(--border)] hidden sm:block" />

          {/* Zoom Controls */}
          <div className="flex items-center space-x-0.5 bg-[var(--surface-muted)] p-1 rounded-full border border-[var(--border)]">
            <motion.button
              type="button"
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={handleZoomOut}
              className="w-6 h-6 rounded-full hover:bg-[var(--surface)] flex items-center justify-center text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors cursor-pointer"
              title={isEn ? "Zoom Out" : "Perkecil"}
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </motion.button>
            <span className="text-[10.5px] font-mono font-bold text-[var(--fg)] min-w-[34px] text-center">
              {scalePercent}%
            </span>
            <motion.button
              type="button"
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={handleZoomIn}
              className="w-6 h-6 rounded-full hover:bg-[var(--surface)] flex items-center justify-center text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors cursor-pointer"
              title={isEn ? "Zoom In" : "Perbesar"}
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </motion.button>
            <motion.button
              type="button"
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={handleResetZoom}
              className="w-6 h-6 rounded-full hover:bg-[var(--surface)] flex items-center justify-center text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors cursor-pointer"
              title={isEn ? "Fit to Screen" : "Reset Layar"}
            >
              <Maximize2 className="w-3 h-3" />
            </motion.button>
          </div>

          <div className="h-4 w-px bg-[var(--border)] hidden sm:block" />

          {/* Undo & Clear */}
          <motion.button
            type="button"
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={handleUndo}
            disabled={strokeHistory.length <= 1}
            className="p-1.5 rounded-full hover:bg-[var(--surface-muted)] text-[var(--fg-muted)] hover:text-[var(--fg)] disabled:opacity-40 transition-all cursor-pointer"
            title={isEn ? "Undo Brush Stroke" : "Batal Coretan (Undo)"}
          >
            <RotateCcw className="w-4 h-4" />
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={handleClearMask}
            className="p-1.5 rounded-full hover:bg-[var(--surface-muted)] text-rose-500 hover:text-rose-600 transition-all cursor-pointer"
            title={isEn ? "Clear All Strokes" : "Bersihkan Semua Coretan"}
          >
            <Trash2 className="w-4 h-4" />
          </motion.button>

          <div className="h-4 w-px bg-[var(--border)] hidden sm:block" />

          {/* Save & Apply */}
          <motion.button
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={handleSave}
            className="h-8 px-4 rounded-full bg-[var(--success)] text-white text-[12px] font-bold flex items-center space-x-1.5 shadow-md hover:brightness-110 transition-all cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>{isEn ? "Apply Changes" : "Terapkan Hasil"}</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-[var(--surface-muted)] text-[var(--fg-subtle)] hover:text-[var(--fg)] transition-all cursor-pointer"
            title={isEn ? "Close / Cancel" : "Tutup / Batal"}
          >
            <X className="w-4 h-4" />
          </motion.button>
        </motion.div>

        {/* Main Canvas Area with Pinch Zoom & Pan Support */}
        <div ref={containerRef} className="flex-1 w-full flex items-center justify-center relative overflow-hidden py-2">
          <TransformWrapper
            ref={transformRef}
            initialScale={1}
            minScale={0.2}
            maxScale={5.0}
            centerOnInit
            wheel={{ step: 0.002 }}
            panning={{ disabled: !isPanMode }}
            onTransform={(ref) => setScalePercent(Math.round(ref.state.scale * 100))}
          >
            <TransformComponent
              wrapperStyle={{ width: "100%", height: "100%" }}
              contentStyle={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}
            >
              <div className="flex items-center justify-center w-full h-full p-4 overflow-hidden">
                <canvas
                  ref={canvasRef}
                  onMouseDown={handleMouseDown}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleMouseUp}
                  onMouseLeave={handleMouseUp}
                  className={`max-h-[calc(100vh-140px)] object-contain rounded-[12px] shadow-2xl border border-[var(--border)] ${
                    isPanMode ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair"
                  }`}
                />
              </div>
            </TransformComponent>
          </TransformWrapper>
        </div>

        {/* Bottom Tips Footer with Info Icon */}
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 20, opacity: 0 }}
          className="text-[11.5px] text-white/95 bg-black/60 px-4 py-1.5 rounded-full backdrop-blur-md border border-white/10 font-medium flex items-center space-x-2 shadow-lg"
        >
          <Info className="w-4 h-4 text-sky-400 flex-shrink-0" />
          <span>
            {isEn ? (
              <>
                Use <strong>Art Restore Brush</strong> to recover original comic lineart, or <strong>Normal Brush</strong> (White/Hex) to manually cover unwanted text/artifacts.
              </>
            ) : (
              <>
                Gunakan <strong>Kuas Restorasi</strong> untuk mengembalikan art komik asli, atau <strong>Kuas Biasa</strong> (Putih/Hex) untuk menutup teks/artefak secara manual.
              </>
            )}
          </span>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};
