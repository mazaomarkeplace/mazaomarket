import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

function isAuthorized(request: Request) {
  const configuredSecret = process.env.CRON_SECRET;
  const suppliedSecret = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!configuredSecret || !suppliedSecret) return false;
  const expected = Buffer.from(configuredSecret);
  const received = Buffer.from(suppliedSecret);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized." }, {
      status: 401,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const { data, error } = await createSupabaseAdminClient().rpc("get_marketplace_order_scheduler_health");
  if (error) {
    console.error("Could not read marketplace scheduler health.", error);
    return NextResponse.json({ error: "Marketplace scheduler health is unavailable." }, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const health = data as {
    last_completed_at?: unknown;
    last_failed_at?: unknown;
    last_status?: unknown;
  } | null;
  const completedAt = typeof health?.last_completed_at === "string"
    ? Date.parse(health.last_completed_at)
    : Number.NaN;
  const failedAt = typeof health?.last_failed_at === "string"
    ? Date.parse(health.last_failed_at)
    : Number.NaN;
  const recentSuccess = Number.isFinite(completedAt) && Date.now() - completedAt < 5 * 60 * 1000;
  const failedAfterSuccess = Number.isFinite(failedAt) && (!Number.isFinite(completedAt) || failedAt > completedAt);
  if (!recentSuccess || failedAfterSuccess) {
    return NextResponse.json({
      ok: false,
      lastCompletedAt: health?.last_completed_at ?? null,
      latestStatus: health?.last_status ?? null,
    }, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }

  return NextResponse.json({ ok: true, lastCompletedAt: health?.last_completed_at }, {
    headers: { "Cache-Control": "no-store" },
  });
}
