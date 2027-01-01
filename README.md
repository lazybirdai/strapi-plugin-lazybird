# Lazybird Narration for Strapi

Turn any Strapi entry into narrated audio. Choose which fields to read out, pick a voice, and the MP3 is saved to your Media Library and attached to the entry.

Use it for a "listen to this article" player, podcast versions of posts, course lessons, or readers who prefer to listen. Voices come from [Lazybird](https://www.lazybird.app), an AI voice generator and video studio, in 80 languages.

![The Narration panel next to an article in the Strapi content manager](https://raw.githubusercontent.com/lazybirdai/strapi-plugin-lazybird/main/docs/panel.png)

## What it does

- **Works on every content type.** No schema changes needed: the Narration panel appears beside your entries.
- **Reads what people should hear.** Markdown, HTML and Blocks become clean text. Code, images and link addresses are left out.
- **Your voices and ours.** Search the whole library by name or language, hear a sample first, or use a [voice you cloned](https://www.lazybird.app/ai-voice-cloning).
- **Keeps your API key on the server.** It is stored encrypted and never sent to the browser.
- **Roles and permissions.** Decide who can create narration and who can change the settings.

## Requirements

- Strapi 5
- Node.js 20 or newer
- A Lazybird account. The free plan includes an API key and every feature of this plugin.

## Install

```bash
npm install strapi-plugin-lazybird
npm run build
npm run develop
```

If Strapi doesn't pick it up, enable it in `config/plugins.ts`:

```ts
export default () => ({
  lazybird: { enabled: true },
});
```

## Connect your account

1. Create an API key in your [Lazybird developer settings](https://www.lazybird.app/studio/settings/developer).
2. In Strapi, open **Settings → Lazybird → Narration**, paste the key and click **Connect**.
3. Pick a default voice if you like.

To keep the key out of the database, set it on the server instead. It then takes priority:

```bash
LAZYBIRD_API_KEY=your-key
```

## Create a narration

1. Open an entry. The **Narration** panel is on the right.
2. Tick the fields to read out and choose a voice.
3. Choose the media field for the audio, or **Media Library only**.
4. Click **Create narration**, listen, then save the entry.

To attach audio to an entry, its content type needs a media field that accepts audio files. Your API then returns it like any other file, so a player is one line:

```jsx
<audio controls src={article.audio.url} />
```

One character costs one voice credit, and the panel shows the count before you record. Accounts on the free plan are for personal use; see [Lazybird's plans](https://www.lazybird.app/pricing) for commercial use.

## Permissions

Under **Settings → Roles → Plugins → Lazybird**:

| Permission | Allows |
| --- | --- |
| Create narration | The panel, the voice list and generating audio |
| Change settings | The API key and the default voice |

## What is sent to Lazybird

When someone clicks **Create narration**, the text of the ticked fields and the chosen voice go from your server to `api.lazybird.app` to make the audio. Nothing else from your content is sent, and the plugin has no tracking. See the [privacy policy](https://www.lazybird.app/privacy).

## Help

Found a bug or want something added? [Open an issue](https://github.com/lazybirdai/strapi-plugin-lazybird/issues). For your account or voices, [contact Lazybird](https://www.lazybird.app/contact-us). Developers can also use the [text to speech API](https://www.lazybird.app/text-to-speech-api) directly.

## License

MIT
