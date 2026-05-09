import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import { getSignedUrl as getS3SignedUrl } from "@aws-sdk/s3-request-presigner";
import { v4 as uuidv4 } from "uuid";
import logger from "./logger.js";

let s3Client = null;

function getS3() {
  if (s3Client) return s3Client;

  s3Client = new S3Client({
    region: process.env.AWS_REGION || "us-east-1",
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID || "",
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || ""
    },
    endpoint: process.env.S3_ENDPOINT || undefined,
    forcePathStyle: !!process.env.S3_ENDPOINT
  });

  return s3Client;
}

export async function uploadRecording(audioBuffer, callId, options = {}) {
  const bucket = process.env.RECORDINGS_BUCKET || "bangla-voice-recordings";
  const key = `recordings/${callId}/${uuidv4()}.${options.format || "wav"}`;

  try {
    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: audioBuffer,
      ContentType: options.contentType || "audio/wav",
      Metadata: {
        callId,
        duration: String(options.duration || 0)
      }
    });

    await getS3().send(command);

    return { key, url: `https://${bucket}.s3.amazonaws.com/${key}` };
  } catch (err) {
    logger.error(`[s3] Upload error: ${err.message}`);
    throw err;
  }
}

export async function uploadKnowledgeFile(fileBuffer, kbId, filename) {
  const bucket = process.env.KNOWLEDGE_BUCKET || "bangla-voice-knowledge";
  const key = `knowledge/${kbId}/${uuidv4()}-${filename}`;

  try {
    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: fileBuffer,
      Metadata: { kbId, originalFilename: filename }
    });

    await getS3().send(command);

    return { key, url: `https://${bucket}.s3.amazonaws.com/${key}` };
  } catch (err) {
    logger.error(`[s3] Knowledge file upload error: ${err.message}`);
    throw err;
  }
}

export async function getSignedUrl(key, expiresIn = 3600) {
  const bucket = process.env.RECORDINGS_BUCKET || "bangla-voice-recordings";

  try {
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: key
    });

    const url = await getS3SignedUrl(getS3(), command, { expiresIn });

    return url;
  } catch (err) {
    logger.error(`[s3] Signed URL error: ${err.message}`);
    throw err;
  }
}

export async function deleteRecording(key) {
  const bucket = process.env.RECORDINGS_BUCKET || "bangla-voice-recordings";

  try {
    const command = new DeleteObjectCommand({
      Bucket: bucket,
      Key: key
    });

    await getS3().send(command);
  } catch (err) {
    logger.error(`[s3] Delete error: ${err.message}`);
    throw err;
  }
}

export async function listRecordings(callId) {
  const bucket = process.env.RECORDINGS_BUCKET || "bangla-voice-recordings";
  const prefix = `recordings/${callId}/`;

  try {
    const command = new ListObjectsV2Command({
      Bucket: bucket,
      Prefix: prefix
    });

    const result = await getS3().send(command);

    return (result.Contents || []).map(obj => ({
      key: obj.Key,
      size: obj.Size,
      lastModified: obj.LastModified
    }));
  } catch (err) {
    logger.error(`[s3] List error: ${err.message}`);
    throw err;
  }
}
