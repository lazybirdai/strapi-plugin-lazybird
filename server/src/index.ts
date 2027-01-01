import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Core } from '@strapi/strapi';
import { LazybirdError, generateSpeech, getAccount, listVoices, type Voice } from './client';

const UID = 'plugin::lazybird';
const SETTINGS = `${UID}.settings`;
const GENERATE = `${UID}.generate`;
const MAX_CHARACTERS = 100_000;
const VOICE_CACHE_MS = 10 * 60_000;

interface Stored {
  encryptedKey?: string;
  defaultVoiceId?: string;
}

const store = (strapi: Core.Strapi) => strapi.store({ type: 'plugin', name: 'lazybird', key: 'settings' });
const read = async (strapi: Core.Strapi) => ((await store(strapi).get({})) as Stored | null) ?? {};
const envKey = (strapi: Core.Strapi) => String(strapi.config.get(`${UID}.apiKey`) || process.env.LAZYBIRD_API_KEY || '').trim();
const encryption = (strapi: Core.Strapi) => strapi.service('admin::encryption') as { encrypt(v: string): string | null; decrypt(v: string): string | null } | undefined;

const getKey = async (strapi: Core.Strapi) => {
  const fromEnv = envKey(strapi);
  if (fromEnv) return fromEnv;
  const { encryptedKey } = await read(strapi);
  const key = encryptedKey ? encryption(strapi)?.decrypt(encryptedKey) : null;
  if (!key) throw new LazybirdError('Add your Lazybird API key in Settings → Lazybird first.', 400);
  return key;
};

let voiceCache: { key: string; at: number; voices: { mine: Voice[]; library: Voice[] } } | undefined;

const controller = ({ strapi }: { strapi: Core.Strapi }) => {
  /** Lazybird's errors become readable messages in the admin; a bad key must not sign the editor out of Strapi (401). */
  const handle = (run: (ctx: any) => Promise<unknown>) => async (ctx: any) => {
    try {
      ctx.body = { data: await run(ctx) };
    } catch (error) {
      if (!(error instanceof LazybirdError)) throw error;
      ctx.status = error.status >= 500 ? 502 : 400;
      ctx.body = { data: null, error: { status: ctx.status, name: 'LazybirdError', message: error.message, details: { upgradeUrl: error.upgradeUrl } } };
    }
  };

  const describe = async () => {
    const { encryptedKey, defaultVoiceId } = await read(strapi);
    const fromEnv = Boolean(envKey(strapi));
    return { connected: fromEnv || Boolean(encryptedKey), fromEnv, defaultVoiceId: defaultVoiceId ?? null };
  };

  return {
    status: handle(describe),

    account: handle(async () => {
      const { email, plan, credits } = await getAccount(await getKey(strapi));
      return { email, plan: plan?.name, creditsLeft: credits?.remaining };
    }),

    save: handle(async (ctx) => {
      const { apiKey, defaultVoiceId } = (ctx.request.body ?? {}) as { apiKey?: unknown; defaultVoiceId?: unknown };
      const next = await read(strapi);
      if (typeof apiKey === 'string') {
        const key = apiKey.trim();
        if (!key) delete next.encryptedKey;
        else {
          await getAccount(key);
          const encrypted = encryption(strapi)?.encrypt(key);
          if (!encrypted) throw new LazybirdError('Strapi has no encryption key, so the API key was not saved. Set ENCRYPTION_KEY for Strapi, or put the key in LAZYBIRD_API_KEY.', 400);
          next.encryptedKey = encrypted;
        }
        voiceCache = undefined;
      }
      if (typeof defaultVoiceId === 'string') next.defaultVoiceId = defaultVoiceId || undefined;
      await store(strapi).set({ value: next });
      return describe();
    }),

    voices: handle(async () => {
      const key = await getKey(strapi);
      if (!voiceCache || voiceCache.key !== key || Date.now() - voiceCache.at > VOICE_CACHE_MS) {
        voiceCache = { key, at: Date.now(), voices: await listVoices(key) };
      }
      return voiceCache.voices;
    }),

    generate: handle(async (ctx) => {
      const body = (ctx.request.body ?? {}) as { text?: unknown; voiceId?: unknown; speed?: unknown; title?: unknown };
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      const voiceId = typeof body.voiceId === 'string' ? body.voiceId : '';
      const speed = typeof body.speed === 'number' && body.speed >= 0.5 && body.speed <= 2 ? body.speed : undefined;
      if (!text) throw new LazybirdError('There is no text to read in the fields you chose.', 400);
      if (!voiceId) throw new LazybirdError('Choose a voice first.', 400);
      if (text.length > MAX_CHARACTERS) throw new LazybirdError(`That is ${text.length.toLocaleString('en')} characters. Choose fewer fields to stay under ${MAX_CHARACTERS.toLocaleString('en')}.`, 400);

      const audio = await generateSpeech(await getKey(strapi), { voiceId, text, speed });
      const title = (typeof body.title === 'string' ? body.title : '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Entry';
      const name = `${title} (narration).mp3`;
      const folder = await mkdtemp(join(tmpdir(), 'lazybird-'));
      try {
        const filepath = join(folder, 'narration.mp3');
        await writeFile(filepath, audio);
        const [file] = await strapi
          .plugin('upload')
          .service('upload')
          .upload(
            { data: { fileInfo: { name, caption: '', alternativeText: '' } }, files: { filepath, originalFilename: name, mimetype: 'audio/mpeg', size: audio.length } },
            { user: ctx.state.user }
          );
        return file;
      } finally {
        await rm(folder, { recursive: true, force: true });
      }
    }),
  };
};

const route = (method: string, path: string, handler: string, actions: string[]) => ({
  method,
  path,
  handler: `admin.${handler}`,
  config: { policies: ['admin::isAuthenticatedAdmin', { name: 'admin::hasPermissions', config: { actions } }] },
});

export default {
  config: { default: { apiKey: '' }, validator() {} },

  async register() {},

  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    await strapi.service('admin::permission').actionProvider.registerMany([
      { section: 'plugins', displayName: 'Create narration', uid: 'generate', pluginName: 'lazybird' },
      { section: 'plugins', displayName: 'Change settings', uid: 'settings', pluginName: 'lazybird' },
    ]);
  },

  destroy() {
    voiceCache = undefined;
  },

  controllers: { admin: controller },

  routes: {
    admin: {
      type: 'admin',
      routes: [
        route('GET', '/status', 'status', [GENERATE]),
        route('GET', '/voices', 'voices', [GENERATE]),
        route('POST', '/generate', 'generate', [GENERATE]),
        route('GET', '/settings', 'status', [SETTINGS]),
        route('GET', '/account', 'account', [SETTINGS]),
        route('PUT', '/settings', 'save', [SETTINGS]),
      ],
    },
  },
};
