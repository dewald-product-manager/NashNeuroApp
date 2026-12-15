import { become } from './db.ts';
import type { Context } from './env.ts';
import { ApiError, bytes, json, readBytes } from './http.ts';
import { asPerson } from './sessions.ts';

const BUCKET = 'patient-files';
const NAME = /^[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*\.[a-z0-9]{1,5}$/;

const at = (b: Uint8Array, from: number, mark: string) => [...mark].every((ch, i) => b[from + i] === ch.charCodeAt(0));

/** Whether a file starts like the kind it says it is: a web page renamed to .pdf is refused. */
export function looksLike(b: Uint8Array, mimeType: string): boolean {
  switch (mimeType) {
    // A PDF may have a few bytes in front; readers look in the first 1024.
    case 'application/pdf': return Array.from({ length: 1020 }, (_, i) => i).some((i) => at(b, i, '%PDF-'));
    case 'image/jpeg': return at(b, 0, '\xff\xd8\xff');
    case 'image/png': return at(b, 0, '\x89PNG\r\n\x1a\n');
    case 'image/webp': return at(b, 0, 'RIFF') && at(b, 8, 'WEBP');
    case 'image/tiff': return ['II*\0', 'MM\0*', 'II+\0', 'MM\0+'].some((mark) => at(b, 0, mark));
    case 'image/heic':
    case 'image/heif': return at(b, 4, 'ftyp');
    case 'application/dicom': return at(b, 128, 'DICM');
    default: return false;
  }
}

async function upload(ctx: Context, req: Request, name: string): Promise<Response> {
  const mimeType = (req.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
  const refused = new ApiError(415, 'bad_file', 'Only PDFs and photos can be sent.');
  // Who is asking, and what is allowed, before taking in 20 MB.
  const bucket = await asPerson(ctx, req, async (tx) =>
    (await tx.query<{ file_size_limit: string; allowed_mime_types: string[] }>(
      'select file_size_limit, allowed_mime_types from storage.buckets where id = $1', [BUCKET])).rows[0]!);
  if (!bucket.allowed_mime_types.includes(mimeType)) throw refused;
  const body = await readBytes(req, Number(bucket.file_size_limit));
  if (!looksLike(body, mimeType)) throw refused;

  // The row first: the rules on it decide whether this person may put a file there, and a name is used only once.
  await asPerson(ctx, req, (tx) =>
    tx.query('insert into storage.objects (bucket_id, name, metadata) values ($1, $2, ($3::text)::jsonb)',
      [BUCKET, name, JSON.stringify({ size: body.length, mimetype: mimeType })]),
  ).catch((error: { code?: string }) => {
    if (error.code === '42501') throw new ApiError(403, '42501', 'permission denied');
    if (error.code === '23505' || error.code === '23514') throw new ApiError(409, 'bad_file', 'That file could not be saved.');
    throw error;
  });
  try {
    await ctx.blobs.put(name, body, mimeType);
  } catch (error) {
    await ctx.db.transaction(async (tx) => {
      await become(tx, 'service_role');
      await tx.query('delete from storage.objects where bucket_id = $1 and name = $2', [BUCKET, name]);
    });
    throw error;
  }
  return json(200, { data: { path: name } });
}

async function download(ctx: Context, req: Request, name: string): Promise<Response> {
  const found = await asPerson(ctx, req, async (tx) =>
    (await tx.query<{ mimetype: string }>(
      `select metadata ->> 'mimetype' as mimetype from storage.objects where bucket_id = $1 and name = $2`, [BUCKET, name])).rows[0]);
  const body = found ? await ctx.blobs.get(name) : null;
  // The same answer for "not yours" and "not there".
  if (!found || !body) throw new ApiError(404, 'not_found', 'This file cannot be opened.');
  return bytes(body, { 'Content-Type': found.mimetype, 'Content-Disposition': `attachment; filename="${name.split('/').pop()}"` });
}

export async function files(ctx: Context, req: Request, name: string): Promise<Response> {
  if (!NAME.test(name) || name.length > 300) throw new ApiError(404, 'not_found', 'This file cannot be opened.');
  if (req.method === 'GET') return download(ctx, req, name);
  if (req.method === 'POST') return upload(ctx, req, name);
  throw new ApiError(405, 'bad_request', 'Use GET or POST.');
}
