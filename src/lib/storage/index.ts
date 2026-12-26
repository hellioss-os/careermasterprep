import "server-only";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { UserError } from "@/lib/errors";
import { env } from "@/lib/env";

function config() {
  const e = env();
  if (!e.STORAGE_ENDPOINT || !e.STORAGE_REGION || !e.STORAGE_BUCKET || !e.STORAGE_ACCESS_KEY_ID || !e.STORAGE_SECRET_ACCESS_KEY) return null;
  return {
    bucket: e.STORAGE_BUCKET,
    client: { endpoint: e.STORAGE_ENDPOINT, region: e.STORAGE_REGION, accessKeyId: e.STORAGE_ACCESS_KEY_ID, secretAccessKey: e.STORAGE_SECRET_ACCESS_KEY },
  };
}

export const storageConfigured = () => config() !== null;

let client: S3Client | undefined;
function connect() {
  const c = config();
  if (!c) throw new UserError("File storage is not configured, so files cannot be uploaded or downloaded yet.");
  const { endpoint, region, ...credentials } = c.client;
  client ??= new S3Client({ endpoint, region, credentials, forcePathStyle: true });
  return { client, bucket: c.bucket };
}

/** Keys start with the owner's id. Callers must still check ownership in the database first. */
export const documentKey = (userId: string, documentId: string) => `users/${userId}/${documentId}`;

export async function putObject(key: string, body: Uint8Array, contentType: string) {
  const s3 = connect();
  await s3.client.send(new PutObjectCommand({ Bucket: s3.bucket, Key: key, Body: body, ContentType: contentType }));
}

export async function getObject(key: string): Promise<Uint8Array> {
  const s3 = connect();
  const { Body } = await s3.client.send(new GetObjectCommand({ Bucket: s3.bucket, Key: key }));
  if (!Body) throw new Error("Empty object");
  return Body.transformToByteArray();
}

export async function deleteObject(key: string) {
  const s3 = connect();
  await s3.client.send(new DeleteObjectCommand({ Bucket: s3.bucket, Key: key }));
}
