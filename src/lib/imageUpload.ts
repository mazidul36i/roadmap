import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { auth, storage } from "@lib/firebase";

/** Largest edge after resizing. Screenshots stay readable, files stay small. */
const MAX_DIMENSION = 1600;
/** Matches the size limit in storage.rules. */
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export class ImageUploadError extends Error {}

/**
 * Resize large images and re-encode them as WebP. GIFs (animation) and SVGs
 * (vector) are uploaded unchanged.
 */
async function compressImage(file: File): Promise<Blob> {
  if (file.type === "image/gif" || file.type === "image/svg+xml") return file;

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return file;
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", 0.85));
  // Keep the original if re-encoding didn't help (e.g. a tiny PNG icon).
  return blob && blob.size < file.size ? blob : file;
}

const EXTENSIONS: Record<string, string> = {
  "image/webp": "webp",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/svg+xml": "svg",
};

/**
 * Upload an image for a note to users/{uid}/note-images/{uuid}.{ext} and return
 * its download URL. Only the URL goes into the note, so notes stay small.
 */
export async function uploadNoteImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new ImageUploadError("Only image files can be added to notes.");
  }
  const user = auth.currentUser;
  if (!user) throw new ImageUploadError("Sign in again to upload images.");

  const blob = await compressImage(file);
  if (blob.size > MAX_UPLOAD_BYTES) {
    throw new ImageUploadError("Image is larger than 5 MB even after compression.");
  }

  const ext = EXTENSIONS[blob.type] ?? "img";
  const imageRef = ref(storage, `users/${user.uid}/note-images/${crypto.randomUUID()}.${ext}`);
  try {
    await uploadBytes(imageRef, blob, { contentType: blob.type, cacheControl: "public,max-age=31536000" });
    return await getDownloadURL(imageRef);
  } catch (error) {
    console.error("Forge: image upload failed", error);
    throw new ImageUploadError("Image upload failed. Check your connection and that the Storage rules are deployed.");
  }
}
