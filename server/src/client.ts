/** Small client for the Lazybird API. Docs: https://www.lazybird.app/docs/api-reference */
const BASE = 'https://api.lazybird.app/v2';

export class LazybirdError extends Error {
  constructor(message: string, readonly status: number, readonly upgradeUrl?: string) {
    super(message);
    this.name = 'LazybirdError';
  }
}

export interface Voice {
  id: string;
  displayName: string;
  description?: string;
  language?: string;
  gender?: string;
  previewUrl?: string;
}

export interface Account {
  email?: string;
  plan?: { name?: string };
  credits?: { remaining?: number };
}

const request = async (key: string, path: string, init: RequestInit = {}, timeoutMs = 20_000) => {
  let response: Response;
  try {
    response = await fetch(BASE + path, {
      ...init,
      headers: { 'X-API-Key': key, 'User-Agent': 'strapi-plugin-lazybird', ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'TimeoutError';
    throw new LazybirdError(timedOut ? 'Lazybird took too long to answer. Try again.' : "Couldn't reach Lazybird. Check your server's internet connection.", 502);
  }
  if (response.ok) return response;
  const body = (await response.json().catch(() => ({}))) as { error?: string; upgradeUrl?: string };
  if (response.status === 401) throw new LazybirdError("Lazybird didn't accept the API key. Check it in Settings → Lazybird.", 401);
  throw new LazybirdError(body.error || `Lazybird answered with an error (${response.status}).`, response.status, body.upgradeUrl);
};

export const getAccount = async (key: string): Promise<Account> => (await request(key, '/me')).json() as Promise<Account>;

/** Your own voices first, then the whole public library. */
export const listVoices = async (key: string): Promise<{ mine: Voice[]; library: Voice[] }> => {
  const section = async (name: 'myVoices' | 'library') => {
    const voices: Voice[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 20; page += 1) {
      const query = new URLSearchParams({ section: name, limit: '100', ...(cursor ? { cursor } : {}) });
      const data = (await (await request(key, `/voices?${query}`)).json()) as { myVoices: Voice[]; library: Voice[]; nextCursor?: string };
      voices.push(...(data[name] ?? []));
      cursor = data.nextCursor;
      if (!cursor) break;
    }
    return voices.map(({ id, displayName, description, language, gender, previewUrl }) => ({ id, displayName, description, language, gender, previewUrl }));
  };
  const [mine, library] = await Promise.all([section('myVoices'), section('library')]);
  const own = new Set(mine.map((voice) => voice.id));
  return { mine, library: library.filter((voice) => !own.has(voice.id)) };
};

export const generateSpeech = async (key: string, input: { voiceId: string; text: string; speed?: number }): Promise<Buffer> => {
  const response = await request(
    key,
    '/generate-speech',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify({ voiceId: input.voiceId, text: input.text, ...(input.speed && input.speed !== 1 ? { settings: { speed: input.speed } } : {}) }),
    },
    300_000
  );
  const audio = Buffer.from(await response.arrayBuffer());
  if (!audio.length) throw new LazybirdError('Lazybird sent back an empty file. Try again.', 502);
  return audio;
};
