import { NextResponse } from "next/server";
import { getConnectorHealthMatrix } from "@/server/connectors/health";

export async function GET() {
  const connectors = getConnectorHealthMatrix();
  return NextResponse.json({
    ok: true,
    platform: "OMOGRAB",
    ecosystem: "ChrisBuilds",
    timestamp: new Date().toISOString(),
    connectors,
  });
}
