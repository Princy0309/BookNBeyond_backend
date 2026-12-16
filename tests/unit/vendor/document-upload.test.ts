import { describe, expect, it } from "vitest";
import {
    validateDocumentBuffer,
    stripImageMetadata,
} from "../../../src/modules/vendor/services/document-upload.service.js";
import sharp from "sharp";

const TINY_PNG = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64"
);

describe("validateDocumentBuffer", () => {
    it("accepts a real PNG", async () => {
        const result = await validateDocumentBuffer(TINY_PNG);
        expect(result.mime).toBe("image/png");
    });

    it("rejects a file exceeding the 5 MB size limit", async () => {
        const oversized = Buffer.alloc(6 * 1024 * 1024);
        await expect(validateDocumentBuffer(oversized)).rejects.toThrow(
            "exceeds the 5 MB size limit"
        );
    });

    it("rejects a disguised file (plain text renamed as if it were a document)", async () => {
        const fakeFile = Buffer.from("just plain text, not a real file");
        await expect(validateDocumentBuffer(fakeFile)).rejects.toThrow(
            "Unsupported or unrecognized file type"
        );
    });
});

describe("stripImageMetadata", () => {
    it("removes EXIF metadata from a JPEG", async () => {
        const withExif = await sharp({
            create: { width: 10, height: 10, channels: 3, background: { r: 255, g: 0, b: 0 } },
        })
            .jpeg()
            .withExif({ IFD0: { Make: "TestPhoneBrand" } })
            .toBuffer();

        const stripped = await stripImageMetadata(withExif, "image/jpeg");
        const metadata = await sharp(stripped).metadata();

        expect(metadata.exif).toBeUndefined();
    });

    it("returns the buffer unchanged for non-image types like PDF", async () => {
        const pdfBuffer = Buffer.from("not a real pdf body");
        const result = await stripImageMetadata(pdfBuffer, "application/pdf");
        expect(result).toBe(pdfBuffer);
    });
});