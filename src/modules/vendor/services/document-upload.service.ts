import { randomUUID } from "node:crypto";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { s3Client } from "../../../shared/storage/s3.client.js";
import { env } from "../../../config/env.js";
import sharp from "sharp";
import { fileTypeFromBuffer } from "file-type";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"]);

export async function validateDocumentBuffer(
    buffer: Buffer
): Promise<{ mime: string }> {
    if (buffer.byteLength > MAX_FILE_SIZE_BYTES) {
        throw new Error("Document exceeds the 5 MB size limit");
    }

    const detected = await fileTypeFromBuffer(buffer);

    if (!detected || !ALLOWED_MIME_TYPES.has(detected.mime)) {
        throw new Error("Unsupported or unrecognized file type");
    }

    return { mime: detected.mime };
}

export async function stripImageMetadata(buffer: Buffer, mime: string): Promise<Buffer> {
    if (mime === "image/jpeg") {
        return sharp(buffer).jpeg().toBuffer();
    }
    if (mime === "image/png") {
        return sharp(buffer).png().toBuffer();
    }
    return buffer;
}

const MIME_TO_EXTENSION: Record<string, string> = {
    "application/pdf": "pdf",
    "image/jpeg": "jpg",
    "image/png": "png",
};

export async function uploadVendorDocument(
    buffer: Buffer
): Promise<{ key: string; mime: string; sizeBytes: number }> {
    const { mime } = await validateDocumentBuffer(buffer);
    const finalBuffer = await stripImageMetadata(buffer, mime);

    const key = `vendor-documents/${randomUUID()}.${MIME_TO_EXTENSION[mime]}`;

    await s3Client.send(
        new PutObjectCommand({
            Bucket: env.AWS_S3_BUCKET,
            Key: key,
            Body: finalBuffer,
            ContentType: mime,
        })
    );

    return { key, mime, sizeBytes: finalBuffer.byteLength };
}

export async function getSignedDocumentUrl(key: string): Promise<string> {
    const command = new GetObjectCommand({
        Bucket: env.AWS_S3_BUCKET,
        Key: key,
    });

    return getSignedUrl(s3Client, command, { expiresIn: 600 });
}