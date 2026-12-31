"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  DownloadIcon,
  FilmIcon,
  LayersIcon,
  PlusIcon,
  TrashIcon,
  UndoIcon,
} from "@/components/icons/Icons";
import { VideoTimelineEditor } from "@/components/studio/VideoTimelineEditor";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";
import { triggerBlobDownload } from "@/lib/media/format";
import type {
  StudioLayer,
  StudioPreset,
  StudioProject,
  StudioProjectState,
} from "@/lib/types";
import {
  fetchStudioProjects,
  recordJob,
  saveStudioProject,
} from "@/services/api";

const STUDIO_PRESETS: StudioPreset[] = [
  {
    key: "youtube_thumb",
    label: "YouTube Thumb",
    width: 1280,
    height: 720,
    ratioLabel: "16:9",
  },
  {
    key: "reels_cover",
    label: "Reels / TikTok",
    width: 1080,
    height: 1920,
    ratioLabel: "9:16",
  },
  {
    key: "square_post",
    label: "Square Post",
    width: 1080,
    height: 1080,
    ratioLabel: "1:1",
  },
  {
    key: "og_card",
    label: "Social OG Card",
    width: 1200,
    height: 630,
    ratioLabel: "1.91:1",
  },
];

const UNSPLASH_BACKGROUNDS = [
  {
    label: "Audio Console",
    url: "https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=1600&q=85",
  },
  {
    label: "Cinema Lens",
    url: "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=1600&q=85",
  },
  {
    label: "Circuit Board",
    url: "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1600&q=85",
  },
  {
    label: "Brutalist Concrete",
    url: "https://images.unsplash.com/photo-1535016120720-40c646be5580?auto=format&fit=crop&w=1600&q=85",
  },
];

const INITIAL_STATE: StudioProjectState = {
  presetKey: "youtube_thumb",
  backgroundColor: "#111111",
  backgroundImageUrl: UNSPLASH_BACKGROUNDS[0].url,
  brightness: 95,
  contrast: 112,
  saturation: 105,
  layers: [
    {
      id: "layer-badge",
      type: "badge",
      label: "Top Tag",
      x: 72,
      y: 72,
      width: 260,
      height: 54,
      text: "CHRISBUILDS LAB",
      fontSize: 24,
      color: "#111111",
      bgColor: "#C8FF00",
      borderColor: "#111111",
      visible: true,
    },
    {
      id: "layer-headline",
      type: "text",
      label: "Main Headline",
      x: 72,
      y: 440,
      width: 960,
      height: 180,
      text: "SHIP MEDIA FASTER",
      fontSize: 92,
      color: "#FFFFFF",
      bgColor: "#111111",
      borderColor: "#C8FF00",
      visible: true,
    },
  ],
};

export function CreativeStudio() {
  const { pushToast } = useToast();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);

  const [studioMode, setStudioMode] = useState<"video" | "graphic">("video");
  const [projectName, setProjectName] = useState("OMOGRAB Launch Cover");
  const [state, setState] = useState<StudioProjectState>(INITIAL_STATE);
  const [history, setHistory] = useState<StudioProjectState[]>([]);
  const [selectedLayerId, setSelectedLayerId] = useState<string>("layer-headline");
  const [savedProjects, setSavedProjects] = useState<StudioProject[]>([]);
  const [bgLoadedTick, setBgLoadedTick] = useState(0);
  const [saving, setSaving] = useState(false);

  const preset =
    STUDIO_PRESETS.find((p) => p.key === state.presetKey) ?? STUDIO_PRESETS[0];
  const selectedLayer =
    state.layers.find((l) => l.id === selectedLayerId) ?? state.layers[0] ?? null;

  // Check if user imported an image from Authorised Media Hub
  useEffect(() => {
    const raw = sessionStorage.getItem("omograb_studio_import");
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { imageUrl?: string; title?: string };
        if (parsed.imageUrl) {
          setStudioMode("graphic");
          setState((prev) => ({
            ...prev,
            backgroundImageUrl: parsed.imageUrl!,
          }));
          if (parsed.title) setProjectName(parsed.title.slice(0, 60));
        }
      } catch {
        // ignore invalid storage payload
      } finally {
        sessionStorage.removeItem("omograb_studio_import");
      }
    }

    fetchStudioProjects()
      .then((res) => setSavedProjects(res.projects))
      .catch(() => {});
  }, []);

  // Load background image with CORS anonymous so Canvas export stays clean
  useEffect(() => {
    if (!state.backgroundImageUrl) {
      bgImgRef.current = null;
      setBgLoadedTick((t) => t + 1);
      return;
    }

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      bgImgRef.current = img;
      setBgLoadedTick((t) => t + 1);
    };
    img.onerror = () => {
      bgImgRef.current = null;
      setBgLoadedTick((t) => t + 1);
    };
    img.src = state.backgroundImageUrl;
  }, [state.backgroundImageUrl]);

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = preset.width;
    canvas.height = preset.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // 1. Solid backdrop
    ctx.fillStyle = state.backgroundColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 2. Background photograph (cover fit + CSS filters)
    const img = bgImgRef.current;
    if (img && img.naturalWidth > 0) {
      ctx.save();
      ctx.filter = `brightness(${state.brightness}%) contrast(${state.contrast}%) saturate(${state.saturation}%)`;
      const scale = Math.max(
        canvas.width / img.naturalWidth,
        canvas.height / img.naturalHeight
      );
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      const dx = (canvas.width - drawW) / 2;
      const dy = (canvas.height - drawH) / 2;
      ctx.drawImage(img, dx, dy, drawW, drawH);
      ctx.restore();
    }

    // 3. Draw layers in order
    for (const layer of state.layers) {
      if (!layer.visible) continue;
      ctx.save();

      if (layer.type === "shape") {
        ctx.fillStyle = "#111111";
        ctx.fillRect(layer.x + 8, layer.y + 8, layer.width, layer.height);
        ctx.fillStyle = layer.bgColor || "#C8FF00";
        ctx.fillRect(layer.x, layer.y, layer.width, layer.height);
        ctx.lineWidth = 4;
        ctx.strokeStyle = layer.borderColor || "#111111";
        ctx.strokeRect(layer.x, layer.y, layer.width, layer.height);
      } else if (layer.type === "badge") {
        const fontSize = layer.fontSize || 24;
        ctx.font = `700 ${fontSize}px "Space Grotesk", sans-serif`;
        const textW = ctx.measureText(layer.text || "").width;
        const boxW = Math.max(layer.width, textW + 44);
        const boxH = Math.max(layer.height, fontSize + 28);

        ctx.fillStyle = "#111111";
        ctx.fillRect(layer.x + 6, layer.y + 6, boxW, boxH);
        ctx.fillStyle = layer.bgColor || "#C8FF00";
        ctx.fillRect(layer.x, layer.y, boxW, boxH);
        ctx.lineWidth = 4;
        ctx.strokeStyle = layer.borderColor || "#111111";
        ctx.strokeRect(layer.x, layer.y, boxW, boxH);

        ctx.fillStyle = layer.color;
        ctx.textBaseline = "middle";
        ctx.fillText(layer.text || "", layer.x + 22, layer.y + boxH / 2 + 1);
      } else if (layer.type === "text") {
        const fontSize = layer.fontSize || 80;
        ctx.font = `700 ${fontSize}px "Space Grotesk", sans-serif`;
        ctx.textBaseline = "top";

        // Neo-brutalist plate behind headline
        const metrics = ctx.measureText(layer.text || "");
        const padX = 28;
        const padY = 18;
        const plateW = Math.min(canvas.width - layer.x - 24, metrics.width + padX * 2);
        const plateH = fontSize + padY * 2;

        ctx.fillStyle = "#111111";
        ctx.fillRect(layer.x + 10, layer.y + 10, plateW, plateH);
        ctx.fillStyle = layer.bgColor || "#111111";
        ctx.fillRect(layer.x, layer.y, plateW, plateH);
        ctx.lineWidth = 4;
        ctx.strokeStyle = layer.borderColor || "#C8FF00";
        ctx.strokeRect(layer.x, layer.y, plateW, plateH);

        ctx.fillStyle = layer.color;
        ctx.fillText(layer.text || "", layer.x + padX, layer.y + padY);
      }

      ctx.restore();
    }
  }, [preset.width, preset.height, state, bgLoadedTick]);

  useEffect(() => {
    drawCanvas();
  }, [drawCanvas]);

  function commitState(updater: (prev: StudioProjectState) => StudioProjectState) {
    setState((prev) => {
      setHistory((h) => [...h.slice(-19), prev]);
      return updater(prev);
    });
  }

  function handleUndo() {
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setState(previous);
  }

  function updateSelectedLayer(patch: Partial<StudioLayer>) {
    if (!selectedLayer) return;
    commitState((prev) => ({
      ...prev,
      layers: prev.layers.map((l) =>
        l.id === selectedLayer.id ? { ...l, ...patch } : l
      ),
    }));
  }

  function addLayer(type: "text" | "badge" | "shape") {
    const id = `layer-${Date.now()}`;
    const next: StudioLayer =
      type === "text"
        ? {
            id,
            type: "text",
            label: "Headline Layer",
            x: 80,
            y: 220,
            width: 720,
            height: 120,
            text: "NEW HEADLINE",
            fontSize: 64,
            color: "#FFFFFF",
            bgColor: "#111111",
            borderColor: "#C8FF00",
            visible: true,
          }
        : type === "badge"
          ? {
              id,
              type: "badge",
              label: "Badge Stamp",
              x: 80,
              y: 150,
              width: 220,
              height: 50,
              text: "OMOGRAB",
              fontSize: 22,
              color: "#111111",
              bgColor: "#FFB800",
              borderColor: "#111111",
              visible: true,
            }
          : {
              id,
              type: "shape",
              label: "Accent Block",
              x: 900,
              y: 90,
              width: 220,
              height: 90,
              color: "#111111",
              bgColor: "#2554FF",
              borderColor: "#111111",
              visible: true,
            };

    commitState((prev) => ({ ...prev, layers: [...prev.layers, next] }));
    setSelectedLayerId(id);
  }

  function deleteSelectedLayer() {
    if (!selectedLayer) return;
    commitState((prev) => ({
      ...prev,
      layers: prev.layers.filter((l) => l.id !== selectedLayer.id),
    }));
  }

  function handleLocalBgUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        commitState((prev) => ({
          ...prev,
          backgroundImageUrl: reader.result as string,
        }));
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleExport(format: "image/png" | "image/webp") {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, format, 0.92)
    );
    if (!blob) {
      pushToast("Export failed. Try uploading a local background image.", "error");
      return;
    }

    const ext = format === "image/png" ? "png" : "webp";
    const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "studio";
    triggerBlobDownload(blob, `${slug}-${preset.key}.${ext}`);

    await recordJob({
      jobType: "studio_render",
      title: `Rendered ${projectName} (${preset.width}×${preset.height} ${ext.toUpperCase()})`,
      engine: "canvas_studio",
      status: "completed",
      progress: 100,
      inputParams: { presetKey: preset.key, layerCount: state.layers.length },
      outputResult: { sizeBytes: blob.size, format },
    });
    pushToast(`Exported ${slug}-${preset.key}.${ext}`, "success");
  }

  async function handleSaveProject() {
    setSaving(true);
    try {
      const res = await saveStudioProject({
        name: projectName.trim() || "Untitled Studio Project",
        presetKey: preset.key,
        canvasWidth: preset.width,
        canvasHeight: preset.height,
        stateJson: state,
      });
      setSavedProjects((prev) => [
        res.project,
        ...prev.filter((p) => p.id !== res.project.id),
      ]);
      pushToast(
        res.storage === "supabase"
          ? "Saved project to Supabase"
          : "Saved project to local workspace",
        "success"
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Failed to save project",
        "error"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b-2 border-[var(--border-color)]">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">
            Creative Studio
          </h1>
          <p className="text-sm sm:text-base text-[var(--ink-secondary)]">
            Edit multi-track videos with timed overlays or design thumbnails and covers with full-res export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={studioMode === "video" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setStudioMode("video")}
          >
            <FilmIcon size={15} />
            <span>Video Timeline</span>
          </Button>
          <Button
            variant={studioMode === "graphic" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setStudioMode("graphic")}
          >
            <LayersIcon size={15} />
            <span>Graphic Cover</span>
          </Button>
          {studioMode === "graphic" && (
            <>
              <Button
                variant="secondary"
                size="sm"
                disabled={history.length === 0}
                onClick={handleUndo}
              >
                <UndoIcon size={15} />
                <span>Undo</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={saving}
                onClick={handleSaveProject}
              >
                <span>{saving ? "Saving..." : "Save Project"}</span>
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => handleExport("image/png")}
              >
                <DownloadIcon size={15} />
                <span>Export PNG</span>
              </Button>
              <Button
                variant="ink"
                size="sm"
                onClick={() => handleExport("image/webp")}
              >
                <DownloadIcon size={15} />
                <span>WebP</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {studioMode === "video" ? (
        <VideoTimelineEditor />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Canvas Stage */}
        <div className="xl:col-span-8 brutal-panel p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input
              type="text"
              aria-label="Project Name"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="min-h-[40px] px-3 font-bold text-sm bg-[var(--bg-subtle)] border-2 border-[var(--border-color)] rounded-[4px] flex-1 max-w-sm"
            />
            <div className="flex flex-wrap gap-1.5">
              {STUDIO_PRESETS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() =>
                    commitState((prev) => ({ ...prev, presetKey: p.key }))
                  }
                  className={[
                    "px-2.5 py-1.5 text-xs font-bold border-2 border-[var(--border-color)] rounded-[3px] cursor-pointer tabular-nums-mono",
                    preset.key === p.key
                      ? "bg-[var(--accent-lime)]"
                      : "bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]",
                  ].join(" ")}
                >
                  {p.ratioLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="brutal-well p-3 sm:p-4 flex items-center justify-center overflow-hidden bg-[#1e1d1a]">
            <canvas
              ref={canvasRef}
              className="max-w-full max-h-[500px] w-auto h-auto border-2 border-[var(--border-color)] shadow-[4px_4px_0_#000000] block"
            />
          </div>

          {/* Background Selector Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[var(--ink-secondary)]">
                Unsplash Backdrop:
              </span>
              {UNSPLASH_BACKGROUNDS.map((bg) => (
                <button
                  key={bg.label}
                  type="button"
                  onClick={() =>
                    commitState((prev) => ({
                      ...prev,
                      backgroundImageUrl: bg.url,
                    }))
                  }
                  className="px-2.5 py-1 text-xs font-bold border-2 border-[var(--border-color)] bg-[var(--bg-surface)] hover:bg-[var(--accent-lime)] rounded-[3px] cursor-pointer"
                >
                  {bg.label}
                </button>
              ))}
            </div>

            <label className="brutal-btn bg-[var(--bg-surface)] text-xs min-h-[34px] px-3 py-1 cursor-pointer">
              <span>Upload BG</span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={handleLocalBgUpload}
              />
            </label>
          </div>
        </div>

        {/* Right Inspector: Layers & Filters */}
        <div className="xl:col-span-4 space-y-5">
          {/* Layer List & Add Controls */}
          <div className="brutal-panel p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b-2 border-[var(--border-color)]">
              <div className="flex items-center gap-2">
                <LayersIcon size={17} />
                <h2 className="text-base font-bold">Layers</h2>
              </div>
              <Badge tone="neutral">
                {preset.width}×{preset.height}
              </Badge>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <Button size="sm" variant="secondary" onClick={() => addLayer("text")}>
                <PlusIcon size={13} /> Text
              </Button>
              <Button size="sm" variant="secondary" onClick={() => addLayer("badge")}>
                <PlusIcon size={13} /> Tag
              </Button>
              <Button size="sm" variant="secondary" onClick={() => addLayer("shape")}>
                <PlusIcon size={13} /> Block
              </Button>
            </div>

            <div className="space-y-1.5">
              {state.layers.map((layer) => (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => setSelectedLayerId(layer.id)}
                  className={[
                    "w-full flex items-center justify-between px-3 py-2 text-xs font-bold border-2 border-[var(--border-color)] rounded-[3px] cursor-pointer",
                    selectedLayer?.id === layer.id
                      ? "bg-[var(--accent-lime)]"
                      : "bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]",
                  ].join(" ")}
                >
                  <span className="truncate">{layer.label}</span>
                  <span className="tabular-nums-mono uppercase opacity-75">
                    {layer.type}
                  </span>
                </button>
              ))}
            </div>

            {/* Selected Layer Inspector */}
            {selectedLayer && (
              <div className="pt-3 border-t-2 border-[var(--border-color)] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-[var(--ink-secondary)]">
                    Edit Selected Layer
                  </span>
                  <button
                    type="button"
                    onClick={deleteSelectedLayer}
                    aria-label="Delete selected layer"
                    className="p-1 border-2 border-[var(--border-color)] bg-[var(--accent-vermilion-tint)] text-[#a81810] cursor-pointer"
                  >
                    <TrashIcon size={14} />
                  </button>
                </div>

                {selectedLayer.type !== "shape" && (
                  <div>
                    <label
                      htmlFor="layer-text"
                      className="block text-xs font-bold mb-1"
                    >
                      Text Content
                    </label>
                    <input
                      id="layer-text"
                      type="text"
                      value={selectedLayer.text || ""}
                      onChange={(e) =>
                        updateSelectedLayer({ text: e.target.value })
                      }
                      className="w-full min-h-[38px] px-2.5 bg-[var(--bg-surface)] border-2 border-[var(--border-color)] rounded-[4px] text-xs font-bold"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-xs font-bold mb-1">
                      <label htmlFor="layer-x">Pos X</label>
                      <span className="tabular-nums-mono">{selectedLayer.x}</span>
                    </div>
                    <input
                      id="layer-x"
                      type="range"
                      min={0}
                      max={preset.width - 60}
                      value={selectedLayer.x}
                      onChange={(e) =>
                        updateSelectedLayer({ x: Number(e.target.value) })
                      }
                      className="brutal-range"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs font-bold mb-1">
                      <label htmlFor="layer-y">Pos Y</label>
                      <span className="tabular-nums-mono">{selectedLayer.y}</span>
                    </div>
                    <input
                      id="layer-y"
                      type="range"
                      min={0}
                      max={preset.height - 60}
                      value={selectedLayer.y}
                      onChange={(e) =>
                        updateSelectedLayer({ y: Number(e.target.value) })
                      }
                      className="brutal-range"
                    />
                  </div>
                </div>

                {selectedLayer.type !== "shape" && (
                  <div>
                    <div className="flex justify-between text-xs font-bold mb-1">
                      <label htmlFor="layer-fs">Font Size</label>
                      <span className="tabular-nums-mono">
                        {selectedLayer.fontSize || 48}px
                      </span>
                    </div>
                    <input
                      id="layer-fs"
                      type="range"
                      min={18}
                      max={140}
                      value={selectedLayer.fontSize || 48}
                      onChange={(e) =>
                        updateSelectedLayer({ fontSize: Number(e.target.value) })
                      }
                      className="brutal-range"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <label className="flex items-center justify-between text-xs font-bold brutal-well px-2.5 py-1.5">
                    <span>Fill</span>
                    <input
                      type="color"
                      value={selectedLayer.bgColor || "#C8FF00"}
                      onChange={(e) =>
                        updateSelectedLayer({ bgColor: e.target.value })
                      }
                      className="w-7 h-6 border border-black cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs font-bold brutal-well px-2.5 py-1.5">
                    <span>Text</span>
                    <input
                      type="color"
                      value={selectedLayer.color}
                      onChange={(e) =>
                        updateSelectedLayer({ color: e.target.value })
                      }
                      className="w-7 h-6 border border-black cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Image Filters */}
          <div className="brutal-panel p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold pb-2 border-b-2 border-[var(--border-color)]">
              Backdrop Grading
            </h3>
            <div className="space-y-2.5">
              <div>
                <div className="flex justify-between text-xs font-bold">
                  <label htmlFor="flt-br">Brightness</label>
                  <span className="tabular-nums-mono">{state.brightness}%</span>
                </div>
                <input
                  id="flt-br"
                  type="range"
                  min={50}
                  max={150}
                  value={state.brightness}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      brightness: Number(e.target.value),
                    }))
                  }
                  className="brutal-range"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs font-bold">
                  <label htmlFor="flt-ct">Contrast</label>
                  <span className="tabular-nums-mono">{state.contrast}%</span>
                </div>
                <input
                  id="flt-ct"
                  type="range"
                  min={50}
                  max={160}
                  value={state.contrast}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      contrast: Number(e.target.value),
                    }))
                  }
                  className="brutal-range"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs font-bold">
                  <label htmlFor="flt-sat">Saturation</label>
                  <span className="tabular-nums-mono">{state.saturation}%</span>
                </div>
                <input
                  id="flt-sat"
                  type="range"
                  min={0}
                  max={180}
                  value={state.saturation}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      saturation: Number(e.target.value),
                    }))
                  }
                  className="brutal-range"
                />
              </div>
            </div>
          </div>

          {/* Saved Projects List */}
          {savedProjects.length > 0 && (
            <div className="brutal-panel p-4 space-y-2.5">
              <h3 className="text-sm font-bold">Saved Studio Projects</h3>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {savedProjects.map((proj) => (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => {
                      setProjectName(proj.name);
                      setState(proj.stateJson);
                      pushToast(`Loaded "${proj.name}"`, "info");
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-bold border-2 border-[var(--border-color)] bg-[var(--bg-subtle)] hover:bg-[var(--accent-lime)] rounded-[3px] flex justify-between gap-2 cursor-pointer"
                  >
                    <span className="truncate">{proj.name}</span>
                    <span className="tabular-nums-mono shrink-0">
                      {proj.canvasWidth}×{proj.canvasHeight}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
