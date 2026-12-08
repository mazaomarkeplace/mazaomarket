import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";

const { loadEnvConfig } = nextEnv;
const certificateBuckets = ["product-certificates", "private-offer-certificates"];
const pageSize = 1000;
const removalBatchSize = 100;

async function listObjectPaths(storage, bucket, prefix = "") {
  const paths = [];
  let offset = 0;

  while (true) {
    const { data, error } = await storage.from(bucket).list(prefix, {
      limit: pageSize,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (error) throw new Error(`Could not list objects in ${bucket}: ${error.message}`);

    for (const entry of data ?? []) {
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.id === null) {
        paths.push(...await listObjectPaths(storage, bucket, path));
      } else {
        paths.push(path);
      }
    }

    if ((data ?? []).length < pageSize) break;
    offset += pageSize;
  }

  return paths;
}

async function main() {
  if (!process.argv.includes("--confirm-delete")) {
    throw new Error("Pass --confirm-delete to permanently remove product-certificate files and empty buckets.");
  }

  loadEnvConfig(process.cwd());
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before running this cleanup.");
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: buckets, error: bucketError } = await supabase.storage.listBuckets();
  if (bucketError) throw new Error(`Could not list storage buckets: ${bucketError.message}`);

  const availableBuckets = new Set((buckets ?? []).map((bucket) => bucket.id));
  for (const bucket of certificateBuckets) {
    if (!availableBuckets.has(bucket)) {
      console.log(`${bucket}: not present; nothing to delete.`);
      continue;
    }

    const paths = await listObjectPaths(supabase.storage, bucket);
    for (let index = 0; index < paths.length; index += removalBatchSize) {
      const { error } = await supabase.storage.from(bucket).remove(paths.slice(index, index + removalBatchSize));
      if (error) throw new Error(`Could not delete objects from ${bucket}: ${error.message}`);
    }

    const remainingPaths = await listObjectPaths(supabase.storage, bucket);
    if (remainingPaths.length > 0) {
      throw new Error(`${bucket} still contains ${remainingPaths.length} object(s) after cleanup.`);
    }
    const { error: deleteBucketError } = await supabase.storage.deleteBucket(bucket);
    if (deleteBucketError) throw new Error(`Could not delete empty bucket ${bucket}: ${deleteBucketError.message}`);
    console.log(`${bucket}: deleted ${paths.length} object(s) and removed the bucket.`);
  }
}

await main();
