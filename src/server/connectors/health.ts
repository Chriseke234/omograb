import type { IntegrationConnector } from "@/lib/types";
import { isServerSupabaseConfigured } from "@/server/supabase/server";

export function getConnectorHealthMatrix(): IntegrationConnector[] {
  const supabaseOk = isServerSupabaseConfigured();
  const unsplashOk = Boolean(process.env.UNSPLASH_ACCESS_KEY);
  const youtubeKeyOk = Boolean(process.env.YOUTUBE_API_KEY);
  const geminiOk = Boolean(process.env.GEMINI_API_KEY);
  const openaiOk = Boolean(process.env.OPENAI_API_KEY);

  return [
    {
      id: "supabase",
      name: "Supabase Platform",
      category: "backend",
      status: supabaseOk ? "connected" : "requires_key",
      envVars: [
        "NEXT_PUBLIC_SUPABASE_URL",
        "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      ],
      description:
        "PostgreSQL database with Row Level Security, Auth, Storage buckets, and Realtime job history.",
      complianceNote:
        "Local-first browser tools remain fully operational even before Supabase credentials are configured.",
    },
    {
      id: "unsplash",
      name: "Unsplash Media API",
      category: "media",
      status: unsplashOk ? "connected" : "public_ready",
      envVars: ["UNSPLASH_ACCESS_KEY"],
      description:
        "Attribution-compliant high-resolution photography search and direct Creative Studio / Quick Tools import.",
      complianceNote:
        unsplashOk
          ? "Live Unsplash Search API active."
          : "Curated real Unsplash collection active; add UNSPLASH_ACCESS_KEY for full live catalog search.",
    },
    {
      id: "youtube",
      name: "YouTube oEmbed & Data API v3",
      category: "media",
      status: youtubeKeyOk ? "connected" : "public_ready",
      envVars: ["YOUTUBE_API_KEY"],
      description:
        "Authorised metadata, thumbnail, channel attribution, and embed resolution via official oEmbed and Data API v3.",
      complianceNote:
        "Strictly adheres to platform Terms of Service: metadata & authorised assets only (no unauthorised stream ripping).",
    },
    {
      id: "gemini",
      name: "Google Gemini AI Engine",
      category: "ai",
      status: geminiOk ? "connected" : "requires_key",
      envVars: ["GEMINI_API_KEY"],
      description:
        "Semantic hook scoring, clip title generation, and caption refinement for the AI Clipping Lab.",
      complianceNote:
        "Falls back transparently to the local Web Audio RMS acoustic highlight engine when unconfigured.",
    },
    {
      id: "openai",
      name: "OpenAI Semantic Engine",
      category: "ai",
      status: openaiOk ? "connected" : "requires_key",
      envVars: ["OPENAI_API_KEY"],
      description:
        "Alternative semantic clip scoring and caption generation provider when Gemini is not configured.",
      complianceNote: "Optional provider; see CREDENTIALS.md.",
    },
    {
      id: "cloud_drive",
      name: "Cloud Storage (Supabase Bucket)",
      category: "storage",
      status: supabaseOk ? "connected" : "requires_key",
      envVars: ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"],
      description:
        "Private per-user media bucket (`omograb-media`) for persistent uploads and rendered Creative Studio exports.",
      complianceNote: "Protected by Supabase Storage RLS policies.",
    },
  ];
}
