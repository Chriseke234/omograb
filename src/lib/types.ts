export type MediaKind = "image" | "video" | "audio";

export type MediaSourceType =
  | "upload"
  | "unsplash"
  | "youtube_oembed"
  | "cloud_drive"
  | "studio_export";

export type JobType =
  | "image_convert"
  | "video_trim"
  | "frame_extract"
  | "audio_extract"
  | "ai_clip_analyze"
  | "studio_render"
  | "media_import";

export type JobStatus = "queued" | "processing" | "completed" | "failed";

export interface MediaAsset {
  id: string;
  title: string;
  sourceType: MediaSourceType;
  mediaKind: MediaKind;
  mimeType: string;
  fileSizeBytes: number;
  width?: number;
  height?: number;
  durationSeconds?: number;
  externalUrl?: string;
  attributionText?: string;
  createdAt: string;
}

export interface ProcessingJob {
  id: string;
  jobType: JobType;
  status: JobStatus;
  progress: number;
  engine: string;
  title: string;
  inputParams: Record<string, unknown>;
  outputResult?: Record<string, unknown>;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClipSegment {
  id: string;
  title: string;
  startSeconds: number;
  endSeconds: number;
  energyScore: number;
  captionText: string;
  focalX: number;
  engineSource: "acoustic_local" | "deepseek" | "gemini_ai" | "openai_ai";
}

export interface StudioLayer {
  id: string;
  type: "text" | "badge" | "shape" | "image";
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  fontSize?: number;
  color: string;
  bgColor?: string;
  borderColor?: string;
  imageUrl?: string;
  visible: boolean;
}

export interface StudioPreset {
  key: string;
  label: string;
  width: number;
  height: number;
  ratioLabel: string;
}

export interface StudioProjectState {
  presetKey: string;
  backgroundColor: string;
  backgroundImageUrl: string;
  brightness: number;
  contrast: number;
  saturation: number;
  layers: StudioLayer[];
}

export interface StudioProject {
  id: string;
  name: string;
  presetKey: string;
  canvasWidth: number;
  canvasHeight: number;
  stateJson: StudioProjectState;
  updatedAt: string;
}

export interface IntegrationConnector {
  id: "supabase" | "unsplash" | "youtube" | "gemini" | "openai" | "cloud_drive";
  name: string;
  category: "backend" | "media" | "ai" | "storage";
  status: "connected" | "public_ready" | "requires_key";
  envVars: string[];
  description: string;
  complianceNote: string;
}
