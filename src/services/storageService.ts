import type { SupabaseClient } from '@supabase/supabase-js';
import type { StoredImageAsset } from '../types/crm';
import { getSupabaseClient } from './supabaseClient';

/**
 * Media storage contract.
 * Phase 3 uploads pasted/dropped/toolbar images to the Supabase Storage
 * 'doc-images' bucket and stores clean permanent URLs in the document.
 * Falls back to local IndexedDB/memory storage only in tests or non-Supabase contexts.
 */
export interface StorageService {
  uploadImage(file: File): Promise<StoredImageAsset>;
  resolveImageUrl(assetId: string): Promise<string | null>;
  deleteImage(assetId: string): Promise<void>;
}

interface StoredImageRecord {
  assetId: string;
  fileName: string;
  mimeType: string;
  size: number;
  createdAt: string;
  blob: Blob;
}

export const SUPABASE_IMAGE_BUCKET = 'doc-images';

const DB_NAME = 'folio_media_store_v1';
const DB_VERSION = 1;
const STORE_NAME = 'images';
const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB

const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

function createAssetId(): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return `img_${globalThis.crypto.randomUUID()}`;
  }
  return `img_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function validateImageFile(file: File): string {
  const mime = (file.type || '').toLowerCase();
  if (!mime || !mime.startsWith('image/')) {
    throw new Error('Only image files can be inserted into a document.');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('Image exceeds the 15 MB upload limit.');
  }
  const ext = MIME_TO_EXT[mime];
  if (!ext) {
    throw new Error(
      'Supported image formats are PNG, JPEG, WebP, GIF, and AVIF.',
    );
  }
  return ext;
}

export function createSupabaseStorageService(
  supabase: SupabaseClient,
): StorageService {
  return {
    async uploadImage(file: File): Promise<StoredImageAsset> {
      const ext = validateImageFile(file);
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData.session?.user?.id;
      if (!userId) {
        throw new Error('Sign in to upload document images.');
      }

      const objectPath = `${userId}/${createAssetId()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from(SUPABASE_IMAGE_BUCKET)
        .upload(objectPath, file, {
          contentType: file.type,
          cacheControl: '31536000',
          upsert: false,
        });

      if (uploadError) {
        throw new Error(uploadError.message);
      }

      const { data: publicUrlData } = supabase.storage
        .from(SUPABASE_IMAGE_BUCKET)
        .getPublicUrl(objectPath);

      return {
        assetId: objectPath,
        url: publicUrlData.publicUrl,
        fileName: file.name || `image.${ext}`,
        mimeType: file.type,
        size: file.size,
        createdAt: new Date().toISOString(),
      };
    },

    async resolveImageUrl(assetId: string): Promise<string | null> {
      if (!assetId) return null;
      const { data } = supabase.storage
        .from(SUPABASE_IMAGE_BUCKET)
        .getPublicUrl(assetId);
      return data.publicUrl || null;
    },

    async deleteImage(assetId: string): Promise<void> {
      if (!assetId) return;
      await supabase.storage.from(SUPABASE_IMAGE_BUCKET).remove([assetId]);
    },
  };
}

function openMediaDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'assetId' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Unable to open local media storage.'));
  });
}

function createIndexedDbStorageService(): StorageService {
  const objectUrlCache = new Map<string, string>();
  let dbPromise: Promise<IDBDatabase> | null = null;

  const getDb = () => {
    if (!dbPromise) {
      dbPromise = openMediaDatabase();
    }
    return dbPromise;
  };

  return {
    async uploadImage(file: File): Promise<StoredImageAsset> {
      validateImageFile(file);

      const assetId = createAssetId();
      const createdAt = new Date().toISOString();
      const record: StoredImageRecord = {
        assetId,
        fileName: file.name || `image-${Date.now()}.png`,
        mimeType: file.type,
        size: file.size,
        createdAt,
        blob: file,
      };

      const db = await getDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () =>
          reject(tx.error ?? new Error('Failed to store image locally.'));
      });

      const url = URL.createObjectURL(file);
      objectUrlCache.set(assetId, url);

      return {
        assetId,
        url,
        fileName: record.fileName,
        mimeType: record.mimeType,
        size: record.size,
        createdAt,
      };
    },

    async resolveImageUrl(assetId: string): Promise<string | null> {
      const cached = objectUrlCache.get(assetId);
      if (cached) {
        return cached;
      }

      const db = await getDb();
      const record = await new Promise<StoredImageRecord | undefined>(
        (resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const req = tx.objectStore(STORE_NAME).get(assetId);
          req.onsuccess = () => resolve(req.result as StoredImageRecord | undefined);
          req.onerror = () =>
            reject(req.error ?? new Error('Failed to read image from storage.'));
        },
      );

      if (!record?.blob) {
        return null;
      }

      const url = URL.createObjectURL(record.blob);
      objectUrlCache.set(assetId, url);
      return url;
    },

    async deleteImage(assetId: string): Promise<void> {
      const cached = objectUrlCache.get(assetId);
      if (cached) {
        URL.revokeObjectURL(cached);
        objectUrlCache.delete(assetId);
      }

      const db = await getDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(assetId);
        tx.oncomplete = () => resolve();
        tx.onerror = () =>
          reject(tx.error ?? new Error('Failed to remove image from storage.'));
      });
    },
  };
}

export function createMemoryStorageService(): StorageService {
  const store = new Map<string, string>();

  return {
    async uploadImage(file: File): Promise<StoredImageAsset> {
      validateImageFile(file);
      const assetId = createAssetId();
      const createdAt = new Date().toISOString();
      const url =
        typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(file)
          : `memory://${assetId}`;
      store.set(assetId, url);
      return {
        assetId,
        url,
        fileName: file.name || `image-${Date.now()}.png`,
        mimeType: file.type,
        size: file.size,
        createdAt,
      };
    },

    async resolveImageUrl(assetId: string): Promise<string | null> {
      return store.get(assetId) ?? null;
    },

    async deleteImage(assetId: string): Promise<void> {
      store.delete(assetId);
    },
  };
}

function createDefaultStorageService(): StorageService {
  const supabase = getSupabaseClient();
  if (supabase) {
    return createSupabaseStorageService(supabase);
  }
  if (typeof globalThis.indexedDB !== 'undefined') {
    return createIndexedDbStorageService();
  }
  return createMemoryStorageService();
}

export const storageService: StorageService = createDefaultStorageService();

/**
 * Extracts all persisted data-asset-id references embedded in document HTML.
 */
export function extractAssetIdsFromHtml(html: string): string[] {
  if (!html) return [];
  const matches = new Set<string>();
  const regex = /data-asset-id=["']([^"']+)["']/gi;
  let match: RegExpExecArray | null = regex.exec(html);
  while (match !== null) {
    if (match[1]) {
      matches.add(match[1]);
    }
    match = regex.exec(html);
  }
  return Array.from(matches);
}

const HYDRATING_IMAGE_PLACEHOLDER =
  'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%221%22 height=%221%22%3E%3C/svg%3E';

/**
 * Replaces stale `blob:` URLs on persisted `img[data-asset-id]` elements with
 * a harmless inline placeholder prior to async resolution so the browser never
 * requests an expired session blob URL on reload. Clean https:// Supabase URLs
 * are left untouched for instant rendering.
 */
export function prepareDocumentHtmlForMount(html: string): string {
  if (!html || !html.includes('data-asset-id')) {
    return html;
  }

  return html.replace(/<img\b[^>]*>/gi, (imgTag) => {
    if (!/data-asset-id=/i.test(imgTag)) {
      return imgTag;
    }
    if (!/src=["']blob:/i.test(imgTag)) {
      return imgTag;
    }
    return imgTag.replace(
      /src=["']blob:[^"']*["']/i,
      `src="${HYDRATING_IMAGE_PLACEHOLDER}"`,
    );
  });
}

/**
 * Rehydrates any legacy local blob image references while keeping permanent
 * Supabase Storage https:// URLs untouched.
 */
export async function hydrateDocumentHtmlImages(
  html: string,
  service: StorageService = storageService,
): Promise<string> {
  if (!html || typeof DOMParser === 'undefined') {
    return html;
  }

  const assetIds = extractAssetIdsFromHtml(html);
  if (assetIds.length === 0) {
    return html;
  }

  const doc = new DOMParser().parseFromString(html, 'text/html');
  const images = Array.from(doc.querySelectorAll('img[data-asset-id]'));
  const needsResolution = images.filter((img) => {
    const src = img.getAttribute('src') ?? '';
    return !src.startsWith('https://') && !src.startsWith('http://');
  });

  if (needsResolution.length === 0) {
    return html;
  }

  const resolvedMap = new Map<string, string>();
  await Promise.all(
    needsResolution.map(async (img) => {
      const assetId = img.getAttribute('data-asset-id');
      if (!assetId || resolvedMap.has(assetId)) return;
      try {
        const url = await service.resolveImageUrl(assetId);
        if (url) {
          resolvedMap.set(assetId, url);
        }
      } catch {
        // Leave existing src untouched if resolution fails
      }
    }),
  );

  if (resolvedMap.size === 0) {
    return html;
  }

  needsResolution.forEach((img) => {
    const assetId = img.getAttribute('data-asset-id');
    if (assetId && resolvedMap.has(assetId)) {
      img.setAttribute('src', resolvedMap.get(assetId)!);
    }
  });

  return doc.body.innerHTML;
}
