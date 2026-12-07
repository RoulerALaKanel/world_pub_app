// Uploads a picked photo or video to the public `avatars` bucket and returns its
// URL. A device path (file://, blob:, data:) must never be saved in the database:
// nobody else can read it.
import { supabase } from './supabase';

import { tr } from '../i18n/tr';
const BUCKET = 'avatars';
const MAX_BYTES = 50 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
  'video/mp4': 'mp4', 'video/quicktime': 'mov',
};

export type MediaKind = 'avatar' | 'cover' | 'annonce' | 'highlight';

const typeFromPath = (uri: string) => {
  const ext = uri.split('?')[0].split('.').pop()?.toLowerCase();
  if (ext === 'jpeg') return 'image/jpeg';
  return Object.keys(EXTENSIONS).find((t) => EXTENSIONS[t] === ext);
};

/** Returns `uri` unchanged if it is already online. Throws an Error with a displayable message. */
export async function uploadMedia(userId: string, uri: string, kind: MediaKind, mimeType?: string): Promise<string> {
  if (/^https?:\/\//.test(uri)) return uri;

  const response = await fetch(uri);
  const body = await response.arrayBuffer();
  const contentType = [mimeType, response.headers.get('content-type'), typeFromPath(uri)]
    .find((t): t is string => !!t && t in EXTENSIONS);
  if (!contentType) throw new Error(tr('Format de fichier non pris en charge.'));
  if (body.byteLength > MAX_BYTES) throw new Error(tr('Fichier trop volumineux (50 Mo maximum).'));

  // One folder per user: required by the storage policies and by account deletion
  const path = `${userId}/${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${EXTENSIONS[contentType]}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType });
  if (error) throw new Error(tr('Envoi du fichier impossible. Réessayez.'));
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Deletes a file uploaded by `uploadMedia` (own folder only). Other addresses are ignored. */
export async function removeMedia(url: string): Promise<void> {
  const path = url.split(`/storage/v1/object/public/${BUCKET}/`)[1];
  if (!path) return;
  const { error } = await supabase.storage.from(BUCKET).remove([decodeURIComponent(path)]);
  if (error) throw error;
}
