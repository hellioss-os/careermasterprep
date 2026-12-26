import { test as teardown } from "@playwright/test";
import { neon } from "@neondatabase/serverless";
import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";
import dotenv from "dotenv";

/** Removes every account these tests made, with its files. Matches only the addresses made by newEmail(). */
teardown("remove test accounts", async () => {
  dotenv.config({ path: ".env.local", quiet: true });
  const { DATABASE_URL, STORAGE_ENDPOINT, STORAGE_REGION, STORAGE_BUCKET, STORAGE_ACCESS_KEY_ID, STORAGE_SECRET_ACCESS_KEY } = process.env;
  if (!DATABASE_URL) return;
  const sql = neon(DATABASE_URL);
  const users = await sql`select id from neon_auth."user" where email like 'e2e-%@example.com'`;
  const ids = users.map((u) => u.id as string);
  if (!ids.length) return;
  const files = await sql`select storage_key from documents where user_id = any(${ids}::uuid[])`;
  if (files.length && STORAGE_ENDPOINT && STORAGE_ACCESS_KEY_ID && STORAGE_SECRET_ACCESS_KEY) {
    const s3 = new S3Client({
      endpoint: STORAGE_ENDPOINT,
      region: STORAGE_REGION,
      forcePathStyle: true,
      credentials: { accessKeyId: STORAGE_ACCESS_KEY_ID, secretAccessKey: STORAGE_SECRET_ACCESS_KEY },
    });
    await Promise.all(files.map((f) => s3.send(new DeleteObjectCommand({ Bucket: STORAGE_BUCKET, Key: f.storage_key as string }))));
  }
  await sql`delete from profiles where user_id = any(${ids}::uuid[])`;
  await sql`delete from neon_auth."user" where id = any(${ids}::uuid[])`;
});
