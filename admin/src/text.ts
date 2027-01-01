/** Turns Strapi field values into text that sounds right when read aloud. */
type Attribute = { type: string; allowedTypes?: string[]; multiple?: boolean; customField?: string };
export type Attributes = Record<string, Attribute>;

const SPOKEN = new Set(['string', 'text', 'richtext', 'blocks']);
/** Fields that hold text but shouldn't be read out. */
const SKIP = /^(slug|locale|url|link|email|password|id|documentId|canonical.*|meta.*|seo.*)$/i;

export const spokenFields = (attributes: Attributes) =>
  Object.keys(attributes).filter((name) => SPOKEN.has(attributes[name].type) && !SKIP.test(name));

/** Media fields that can hold an MP3. */
export const audioFields = (attributes: Attributes) =>
  Object.keys(attributes).filter((name) => {
    const { type, allowedTypes } = attributes[name];
    return type === 'media' && (!allowedTypes || allowedTypes.includes('audios'));
  });

const sentence = (line: string) => (/[.!?:;,…。！？।]["')\]]?$/.test(line) ? line : `${line}.`);

export const fromMarkdown = (source: string) =>
  source
    .replace(/\r/g, '')
    .replace(/^(```|~~~)[\s\S]*?^\1[^\n]*$/gm, '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/?(p|div|h[1-6]|li|ul|ol|br|blockquote|tr)\b[^>]*>/gi, '\n')
    .replace(/<[a-z/][^>]*>/gi, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^[ \t]*\|?[ \t:|-]*-{3,}[ \t:|-]*$/gm, '')
    .replace(/^[ \t]*(#{1,6}|>|[-*+]|\d+[.)])[ \t]+/gm, '')
    .replace(/(\*\*|__|~~|`)/g, '')
    .replace(/(^|[^\w*])[*_](?!\s)([^*_\n]+?)(?<!\s)[*_](?![\w*])/g, '$1$2')
    .replace(/^[ \t]*\|(.*)\|[ \t]*$/gm, (_, row: string) => row.split('|').map((cell) => cell.trim()).filter(Boolean).join(', '))
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map(sentence)
    .join('\n\n');

interface Node {
  type?: string;
  text?: string;
  children?: Node[];
}

const nodeText = (node: Node): string => node.text ?? (node.children ?? []).map(nodeText).join('');

export const fromBlocks = (blocks: Node[]): string =>
  blocks
    .flatMap((block): string[] => {
      if (block.type === 'code' || block.type === 'image') return [];
      if (block.type === 'list') return (block.children ?? []).map((item) => (item.type === 'list' ? fromBlocks([item]) : nodeText(item)));
      return [nodeText(block)];
    })
    .map((line) => line.trim())
    .filter(Boolean)
    .map(sentence)
    .join('\n\n');

export const toSpeech = (value: unknown, type: string): string => {
  if (Array.isArray(value)) return type === 'blocks' ? fromBlocks(value as Node[]) : '';
  if (typeof value !== 'string' || !value.trim()) return '';
  return type === 'string' ? sentence(value.trim()) : fromMarkdown(value);
};

export const collect = (values: Record<string, unknown>, attributes: Attributes, fields: string[]) =>
  fields.map((name) => toSpeech(values[name], attributes[name]?.type)).filter(Boolean).join('\n\n');
