import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { createReadStream } from 'node:fs';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { fileTypeFromBuffer } from 'file-type';
import env from '../config/env.js';
import { BadRequestError } from './errors.js';

const ALLOWED_BINARY_MIME = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const ALLOWED_TEXT_EXT = new Set(['.csv', '.txt']);

let s3Client = null;
function getS3Client() {
  if (!s3Client) {
    s3Client = new S3Client({
      region: env.S3_REGION,
      endpoint: env.S3_ENDPOINT || undefined,
      credentials:
        env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY
          ? {
              accessKeyId: env.S3_ACCESS_KEY_ID,
              secretAccessKey: env.S3_SECRET_ACCESS_KEY,
            }
          : undefined,
      forcePathStyle: Boolean(env.S3_ENDPOINT),
    });
  }
  return s3Client;
}

export function isS3Configured() {
  return (
    env.STORAGE_PROVIDER === 's3' &&
    Boolean(env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY)
  );
}

/**
 * Validates actual file magic bytes (for binary files) or safe UTF-8 text (for .csv/.txt).
 * Prevents executable uploads, disguised scripts, or SVG/HTML XSS payloads.
 */
export async function detectAndValidateFileType(buffer, originalName = '') {
  if (!buffer || buffer.length === 0) {
    throw new BadRequestError('Uploaded file is empty');
  }

  const detected = await fileTypeFromBuffer(buffer);
  if (detected) {
    if (!ALLOWED_BINARY_MIME.has(detected.mime)) {
      throw new BadRequestError(`File type ${detected.mime} is not permitted`);
    }
    return { mimeType: detected.mime, ext: `.${detected.ext}` };
  }

  const ext = path.extname(originalName).toLowerCase();
  if (ALLOWED_TEXT_EXT.has(ext)) {
    // Reject binary null bytes or HTML/script payloads
    if (buffer.includes(0)) {
      throw new BadRequestError('Invalid text file content');
    }
    const sample = buffer.subarray(0, 2048).toString('utf8').toLowerCase();
    if (sample.includes('<script') || sample.includes('<html') || sample.includes('<svg')) {
      throw new BadRequestError('Potentially unsafe markup content is not allowed');
    }
    return { mimeType: ext === '.csv' ? 'text/csv' : 'text/plain', ext };
  }

  throw new BadRequestError('Unsupported or unrecognized file format. Allowed: PDF, PNG, JPEG, WEBP, CSV, TXT');
}

export async function storeFileBuffer({ buffer, organizationId, ext }) {
  const safeKey = `${String(organizationId)}/${crypto.randomUUID()}${ext}`;

  if (isS3Configured()) {
    await getS3Client().send(
      new PutObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: safeKey,
        Body: buffer,
      })
    );
    return { storageProvider: 's3', storageKey: safeKey };
  }

  const baseDir = path.resolve(env.LOCAL_UPLOAD_DIR);
  const fullPath = path.resolve(baseDir, safeKey);
  if (!fullPath.startsWith(baseDir + path.sep)) {
    throw new BadRequestError('Invalid storage path');
  }
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, buffer);
  return { storageProvider: 'local', storageKey: safeKey };
}

export async function getFileStream({ storageProvider, storageKey }) {
  if (storageProvider === 's3') {
    const response = await getS3Client().send(
      new GetObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: storageKey,
      })
    );
    return response.Body;
  }

  const baseDir = path.resolve(env.LOCAL_UPLOAD_DIR);
  const fullPath = path.resolve(baseDir, storageKey);
  if (!fullPath.startsWith(baseDir + path.sep)) {
    throw new BadRequestError('Invalid storage path');
  }
  await fs.access(fullPath);
  return createReadStream(fullPath);
}

export async function deleteStoredFile({ storageProvider, storageKey }) {
  try {
    if (storageProvider === 's3') {
      await getS3Client().send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: storageKey }));
      return;
    }
    const baseDir = path.resolve(env.LOCAL_UPLOAD_DIR);
    const fullPath = path.resolve(baseDir, storageKey);
    if (fullPath.startsWith(baseDir + path.sep)) {
      await fs.unlink(fullPath);
    }
  } catch {
    // Best-effort cleanup
  }
}
