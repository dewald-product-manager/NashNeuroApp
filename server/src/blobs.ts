import { Buffer } from 'node:buffer';
import { createHmac } from 'node:crypto';

/** Where the bytes of patients' files are. Only the server can reach it. */
export interface BlobStore {
  put(name: string, body: Uint8Array<ArrayBuffer>, mimeType: string): Promise<void>;
  get(name: string): Promise<ReadableStream<Uint8Array> | Uint8Array<ArrayBuffer> | null>;
}

const VERSION = '2025-11-05';

/**
 * A private container in Azure Blob Storage, in South Africa.
 * Signing: https://learn.microsoft.com/en-us/rest/api/storageservices/authorize-with-shared-key
 */
export function azureBlobs(account: string, container: string, key: string, send: typeof fetch, now = () => new Date()): BlobStore {
  async function request(method: 'GET' | 'PUT', name: string, body?: Uint8Array<ArrayBuffer>, type = '') {
    // Names are letters, digits, "-", "_", "/" and one ".", checked by files.ts and the database: nothing to escape.
    const path = `/${container}/${name}`;
    const headers: Record<string, string> = { 'x-ms-date': now().toUTCString(), 'x-ms-version': VERSION };
    if (body) headers['x-ms-blob-type'] = 'BlockBlob';
    const canonical = Object.keys(headers).sort().map((h) => `${h}:${headers[h]}\n`).join('');
    const length = body?.byteLength ? String(body.byteLength) : '';
    // Verb, encoding, language, length, MD5, type, date and five conditions; then our own headers and the address.
    const toSign = [method, '', '', length, '', type, '', '', '', '', '', '', `${canonical}/${account}${path}`].join('\n');
    const signature = createHmac('sha256', Buffer.from(key, 'base64')).update(toSign).digest('base64');
    return send(`https://${account}.blob.core.windows.net${path}`, {
      method, body, redirect: 'manual',
      headers: { ...headers, ...(type ? { 'Content-Type': type } : {}), Authorization: `SharedKey ${account}:${signature}` },
    });
  }

  return {
    async put(name, body, mimeType) {
      const answer = await request('PUT', name, body, mimeType);
      if (!answer.ok) throw new Error(`file storage refused a file: ${answer.status}`);
    },
    async get(name) {
      const answer = await request('GET', name);
      if (answer.status === 404) return null;
      if (!answer.ok) throw new Error(`file storage refused to give a file: ${answer.status}`);
      return answer.body;
    },
  };
}
