import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { Zip, ZipDeflate, ZipPassThrough } from "fflate";

import { getAdminClient } from "@/lib/admin-auth";

export const runtime = "nodejs";

const PAGE_SIZE = 500;
const CLEANUP_TABLE = "marketplace_trading_data_reset_cleanup_files";
const PAYMENT_PROOFS_BUCKET = "marketplace-payment-proofs";
const PAYOUT_RECEIPTS_BUCKET = "marketplace-seller-payout-receipts";
const CONFIRMATION_PHRASE = "CLEAR MARKETPLACE TRADING DATA";

type DatabaseRow = Record<string, unknown>;
type StorageObject = { bucket: string; path: string };
type TradingSnapshot = {
  orders: DatabaseRow[];
  items: DatabaseRow[];
  pendingFiles: DatabaseRow[];
};

async function loadTableRows(
  admin: Awaited<ReturnType<typeof getAdminClient>> & {},
  table: string,
  orderColumns: readonly string[],
): Promise<DatabaseRow[]> {
  const rows: DatabaseRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    let query = admin.from(table).select("*");
    for (const column of orderColumns) query = query.order(column, { ascending: true });
    const { data, error } = await query.range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as DatabaseRow[]));
    if (!data || data.length < PAGE_SIZE) break;
  }
  return rows;
}

async function loadSnapshot(admin: Awaited<ReturnType<typeof getAdminClient>> & {}): Promise<TradingSnapshot> {
  const [orders, items, pendingFiles] = await Promise.all([
    loadTableRows(admin, "marketplace_orders", ["id"]),
    loadTableRows(admin, "marketplace_order_items", ["id"]),
    loadTableRows(admin, CLEANUP_TABLE, ["bucket_name", "object_path"]),
  ]);
  return { orders, items, pendingFiles };
}

async function loadFingerprint(admin: Awaited<ReturnType<typeof getAdminClient>> & {}) {
  const { data, error } = await admin.rpc("admin_marketplace_trading_data_reset_fingerprint");
  if (error) throw error;
  if (typeof data !== "string" || !/^[a-f0-9]{32}$/.test(data)) {
    throw new Error("Marketplace data fingerprint is invalid.");
  }
  return data;
}

function storageObjects(snapshot: TradingSnapshot): StorageObject[] {
  const objects = new Map<string, StorageObject>();
  const add = (bucket: string, value: unknown) => {
    if (typeof value !== "string" || !value.trim()) return;
    const path = value.trim();
    objects.set(`${bucket}\u0000${path}`, { bucket, path });
  };
  for (const order of snapshot.orders) add(PAYMENT_PROOFS_BUCKET, order.payment_proof_path);
  for (const item of snapshot.items) add(PAYOUT_RECEIPTS_BUCKET, item.payout_receipt_path);
  for (const pendingFile of snapshot.pendingFiles) {
    if (typeof pendingFile.bucket_name === "string") add(pendingFile.bucket_name, pendingFile.object_path);
  }
  return [...objects.values()];
}

function archiveFilename(object: StorageObject) {
  const basename = object.path.split("/").pop()?.replace(/[^A-Za-z0-9._-]/g, "_") || "file";
  const key = createHash("sha256").update(`${object.bucket}\u0000${object.path}`).digest("hex").slice(0, 20);
  return `files/${object.bucket}/${key}-${basename}`;
}

function jsonBytes(value: unknown) {
  return new TextEncoder().encode(JSON.stringify(value, null, 2));
}

function createBackupStream(
  admin: Awaited<ReturnType<typeof getAdminClient>> & {},
  snapshot: TradingSnapshot,
  objects: StorageObject[],
  createdAt: string,
) {
  const pendingFileKeys = new Set(snapshot.pendingFiles.map((file) => `${file.bucket_name}\u0000${file.object_path}`));
  const manifest = {
    createdAt,
    contents: {
      orders: snapshot.orders.length,
      orderItems: snapshot.items.length,
      pendingFileCleanupEntries: snapshot.pendingFiles.length,
      privateFileReferences: objects.map((object) => ({
        bucket: object.bucket,
        path: object.path,
        archiveFile: archiveFilename(object),
        pendingCleanup: pendingFileKeys.has(`${object.bucket}\u0000${object.path}`),
      })),
    },
    note: "Admin-downloaded backup of marketplace trading records. Existing proof and receipt files are included. A file already queued for cleanup may have been partially removed during an earlier reset attempt. Subscription, listing, cart, account, and settings data are not included.",
  };

  return new ReadableStream<Uint8Array>({
    start(controller) {
      const archive = new Zip((error, chunk, final) => {
        if (error) {
          controller.error(error);
          return;
        }
        if (chunk?.length) controller.enqueue(chunk);
        if (final) controller.close();
      });

      const addFile = (name: string, contents: Uint8Array, compressed: boolean) => {
        const file = compressed ? new ZipDeflate(name, { level: 6 }) : new ZipPassThrough(name);
        archive.add(file);
        file.push(contents, true);
      };

      void (async () => {
        try {
          addFile("marketplace_orders.json", jsonBytes(snapshot.orders), true);
          addFile("marketplace_order_items.json", jsonBytes(snapshot.items), true);
          addFile("pending_file_cleanup.json", jsonBytes(snapshot.pendingFiles), true);
          addFile("backup_manifest.json", jsonBytes(manifest), true);

          for (const object of objects) {
            const { data, error } = await admin.storage.from(object.bucket).download(object.path);
            if (error || !data) {
              if (pendingFileKeys.has(`${object.bucket}\u0000${object.path}`)) continue;
              if (error) throw new Error(`Could not include a stored marketplace receipt or payment proof in the backup: ${error.message}`);
              throw new Error("A stored marketplace receipt or payment proof was missing from the backup.");
            }
            addFile(archiveFilename(object), new Uint8Array(await data.arrayBuffer()), false);
          }

          archive.end();
        } catch (error) {
          archive.terminate();
          controller.error(error instanceof Error ? error : new Error("Could not create the marketplace trading backup."));
        }
      })();
    },
  });
}

async function removeQueuedFiles(admin: Awaited<ReturnType<typeof getAdminClient>> & {}) {
  const { data: files, error } = await admin.from(CLEANUP_TABLE)
    .select("bucket_name, object_path")
    .order("bucket_name", { ascending: true })
    .order("object_path", { ascending: true });
  if (error) throw error;

  const failures: string[] = [];
  const rows = (files ?? []) as { bucket_name: string; object_path: string }[];
  const grouped = new Map<string, string[]>();
  for (const file of rows) {
    const paths = grouped.get(file.bucket_name) ?? [];
    paths.push(file.object_path);
    grouped.set(file.bucket_name, paths);
  }

  for (const [bucket, paths] of grouped) {
    for (let offset = 0; offset < paths.length; offset += 100) {
      const batch = paths.slice(offset, offset + 100);
      const { error: removeError } = await admin.storage.from(bucket).remove(batch);
      if (removeError) {
        failures.push(`${bucket}: ${removeError.message}`);
        continue;
      }
      const { error: deleteError } = await admin.from(CLEANUP_TABLE)
        .delete()
        .eq("bucket_name", bucket)
        .in("object_path", batch);
      if (deleteError) failures.push(`${bucket}: could not clear completed file-cleanup records.`);
    }
  }

  const { count, error: countError } = await admin.from(CLEANUP_TABLE)
    .select("object_path", { count: "exact", head: true });
  if (countError) throw countError;
  return { pendingCount: count ?? 0, failures };
}

function previewResponse(value: unknown) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Marketplace reset preview data is invalid.");
  }
  return value as Record<string, unknown>;
}

export async function GET(request: Request) {
  const admin = await getAdminClient(request);
  if (!admin) return NextResponse.json({ error: "Administrator access required." }, { status: 403 });

  try {
    const search = new URL(request.url).searchParams;
    if (search.get("export") === "1") {
      const before = await loadFingerprint(admin);
      const snapshot = await loadSnapshot(admin);
      const fingerprint = await loadFingerprint(admin);
      if (before !== fingerprint) {
        return NextResponse.json({
          error: "Marketplace data changed while preparing the backup. Retry the download before clearing it.",
        }, { status: 409 });
      }
      const objects = storageObjects(snapshot);
      const createdAt = new Date().toISOString();
      const safeTimestamp = createdAt.replace(/[:.]/g, "-");
      return new Response(createBackupStream(admin, snapshot, objects, createdAt), {
        headers: {
          "Cache-Control": "no-store",
          "Content-Disposition": `attachment; filename="marketplace-trading-data-${safeTimestamp}.zip"`,
          "Content-Type": "application/zip",
          "X-Marketplace-Backup-Fingerprint": fingerprint,
        },
      });
    }

    const { data, error } = await admin.rpc("admin_marketplace_trading_data_reset_preview");
    if (error) throw error;
    return NextResponse.json(previewResponse(data), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Admin could not prepare marketplace trading data reset.", error);
    return NextResponse.json({
      error: "Could not access marketplace reset data. Apply supabase/marketplace-trading-data-reset.sql and try again.",
    }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const admin = await getAdminClient(request);
  if (!admin) return NextResponse.json({ error: "Administrator access required." }, { status: 403 });

  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Confirm the marketplace data reset using the requested phrase." }, { status: 400 });
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return NextResponse.json({ error: "Confirm the marketplace data reset using the requested phrase." }, { status: 400 });
    }
    const values = body as Record<string, unknown>;
    if (values.confirmation !== CONFIRMATION_PHRASE) {
      return NextResponse.json({ error: `Type "${CONFIRMATION_PHRASE}" to confirm this deletion.` }, { status: 400 });
    }
    if (typeof values.backupFingerprint !== "string" || !/^[a-f0-9]{32}$/.test(values.backupFingerprint)) {
      return NextResponse.json({ error: "Download a fresh backup before clearing marketplace trading data." }, { status: 400 });
    }

    const { data, error } = await admin.rpc("admin_reset_marketplace_trading_data", {
      p_expected_fingerprint: values.backupFingerprint,
    });
    if (error) {
      if (error.code === "40001") {
        return NextResponse.json({ error: error.message }, { status: 409 });
      }
      if (error.code === "55000") {
        return NextResponse.json({ error: error.message }, { status: 409 });
      }
      console.error("Admin could not clear marketplace trading data.", error);
      return NextResponse.json({
        error: "Could not clear marketplace trading data. Apply supabase/marketplace-trading-data-reset.sql and try again.",
      }, { status: 503 });
    }

    let cleanup: { pendingCount: number; failures: string[] };
    try {
      cleanup = await removeQueuedFiles(admin);
    } catch (error) {
      console.error("Marketplace order records were cleared, but stored file cleanup could not be completed.", error);
      return NextResponse.json({
        deletedOrders: Number(data?.deletedOrders ?? 0),
        deletedItems: Number(data?.deletedItems ?? 0),
        pendingFileCleanupCount: Number(data?.pendingFileCleanupCount ?? 0),
        warning: "Trading records were cleared, but stored payment proofs or payout receipts still need cleanup. Retry the reset after reviewing the pending file cleanup.",
      }, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({
      deletedOrders: Number(data?.deletedOrders ?? 0),
      deletedItems: Number(data?.deletedItems ?? 0),
      pendingFileCleanupCount: cleanup.pendingCount,
      warning: cleanup.pendingCount
        ? "Trading records were cleared, but some stored payment proofs or payout receipts could not be removed yet. Retry the reset after reviewing the pending file cleanup."
        : undefined,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Admin could not complete marketplace trading data reset.", error);
    return NextResponse.json({ error: "Could not clear marketplace trading data." }, { status: 503 });
  }
}
