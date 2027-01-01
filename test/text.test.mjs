import test from 'node:test';
import assert from 'node:assert/strict';
import { audioFields, collect, fromBlocks, fromMarkdown, spokenFields } from '../admin/src/text.ts';

test('markdown reads like prose', () => {
  const source = '# Hello *there*\n\nSee [our **guide**](https://x.com) and ![pic](a.png).\n\n```js\nlet x = 1\n```\n\n- One\n- Two!\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n<p>Fish &amp; chips</p>';
  assert.equal(fromMarkdown(source), 'Hello there.\n\nSee our guide and .\n\nOne.\n\nTwo!\n\nA, B.\n\n1, 2.\n\nFish & chips.');
});
test('snake_case and maths survive', () => assert.equal(fromMarkdown('Use my_long_name when 2 * 3 * 4 > 5'), 'Use my_long_name when 2 * 3 * 4 > 5.'));
test('blocks keep lists, drop code and images', () => {
  const t = (text) => ({ type: 'text', text });
  assert.equal(
    fromBlocks([
      { type: 'heading', children: [t('Title')] },
      { type: 'paragraph', children: [t('A '), { type: 'link', children: [t('link')] }, t('.')] },
      { type: 'code', children: [t('x()')] },
      { type: 'image', children: [t('')] },
      { type: 'list', children: [{ type: 'list-item', children: [t('One')] }, { type: 'list', children: [{ type: 'list-item', children: [t('Nested')] }] }] },
    ]),
    'Title.\n\nA link.\n\nOne.\n\nNested.'
  );
});
test('fields are chosen by type', () => {
  const a = { title: { type: 'string' }, slug: { type: 'string' }, body: { type: 'richtext' }, cover: { type: 'media', allowedTypes: ['images'] }, audio: { type: 'media', allowedTypes: ['audios'] }, any: { type: 'media' }, n: { type: 'integer' } };
  assert.deepEqual(spokenFields(a), ['title', 'body']);
  assert.deepEqual(audioFields(a), ['audio', 'any']);
  assert.equal(collect({ title: 'Hi', body: '', n: 3 }, a, ['title', 'body']), 'Hi.');
});
