// «Новости Hypixel» (src/hypixel-news): разбор страниц Changelog вики, запрос черновика, сверка чисел, правка текстом.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectPosts, parsePost, cleanWikitext, changelogPages, tabPages, datedTitle, writeDraft, draftRequest, checkDraft, cleanBody, fixLinks,
  bodyToText, textToBody, publicPosts, DRAFT_SCHEMA, sourceUrl, postSource } from '../src/hypixel-news/index.js';

const WIKI = `{{Update Link|post=123456|title=[December 4] Pet Growth Alpha Testing #2|ahn=true
|description=Various changes related to the [[Pet Luck]] Revamp.}}

Hello! Today we are back with a few changes.<ref>note</ref>
[[File:Banner.png|center]]
=== ➥ Changes ===
* Increased {{Item|Cretan Urn}} from +22.5 -> +30 Pet Growth
* {{Green|'''UNCOMMON'''}} boosts sell for 10,000 Coins
** Squid Pet now drops at a 0.5% chance from the [[Sea Creatures|Inkling]]
{|class="wikitable"
! Source!!Amount
|-
| Hephaestus Urn||+60
|}
{{Toc}}`;

test('адрес страницы → дата; оглавление дня → подстраницы', () => {
  assert.deepEqual(datedTitle('Changelog/2026/December 1/0'), { date: '2026-12-01', sub: '0' });
  assert.deepEqual(datedTitle('Changelog/2026/July 22'), { date: '2026-07-22', sub: null });
  assert.equal(datedTitle('Changelog'), null);
  assert.deepEqual(tabPages('{{Tabview|\n|-|Changelog/2026/December 1/0|RC\n|-|Changelog/2026/December 1/1|Mining\n}}'), ['Changelog/2026/December 1/0', 'Changelog/2026/December 1/1']);
  assert.deepEqual(tabPages(WIKI), []);
  const pages = changelogPages({ query: { allpages: [{ title: 'Changelog/2026/April 7' }, { title: 'Changelog/2026/December 4' }, { title: 'Changelog/2026/December 1/1' }] } });
  assert.deepEqual(pages.map(p => p.date), ['2026-12-04', '2026-12-01', '2026-04-07']);
});

test('пост: номер, заголовок без даты, метка Alpha, чистый текст без разметки вики', () => {
  const p = parsePost(WIKI);
  assert.equal(p.post, 123456);
  assert.equal(p.title, 'Pet Growth Alpha Testing #2');
  assert.equal(p.alpha, true);
  assert.equal(p.announcement, false);
  assert.equal(p.description, 'Various changes related to the Pet Luck Revamp.');
  assert.match(p.text, /\* Increased Cretan Urn from \+22\.5 -> \+30 Pet Growth/);
  assert.match(p.text, /\* UNCOMMON boosts sell for 10,000 Coins/);
  assert.match(p.text, /from the Inkling/);
  assert.match(p.text, /Hephaestus Urn \| \+60/);
  assert.ok(!/\{\{|\[\[|<ref|File:|'''/.test(p.text), p.text);
  assert.equal(parsePost('просто страница'), null);
  assert.equal(cleanWikitext('{{Stier|5}} {{MobSprite|Sven Packmaster}}'), 'Tier 5 Sven Packmaster');
});

test('сбор: только свежие и неизвестные посты, оглавление дня пропускается', async () => {
  const pages = { 'Changelog/2026/December 4': WIKI, 'Changelog/2026/December 1/0': WIKI.replace('123456', '111'), 'Changelog/2026/December 1': '{{Tabview|\n|-|Changelog/2026/December 1/0|RC\n}}', 'Changelog/2026/April 7': WIKI.replace('123456', '7') };
  const asked = [];
  const fetchJson = async url => {
    const u = new URL(url);
    if (u.searchParams.get('list') === 'allpages') return { query: { allpages: Object.keys(pages).map(title => ({ title })) } };
    asked.push(u.searchParams.get('page'));
    return { parse: { wikitext: { '*': pages[u.searchParams.get('page')] } } };
  };
  const now = Date.UTC(2026, 11, 6);
  const got = await collectPosts({ fetchJson, now });
  assert.deepEqual(got.map(p => p.id), ['2026-12-04-123456', '2026-12-01-111']);
  assert.equal(got[0].source, 'https://hypixel.net/threads/123456/');
  assert.deepEqual(asked.sort(), ['Changelog/2026/December 1/0', 'Changelog/2026/December 4']);
  const again = await collectPosts({ fetchJson, now, known: id => id === '2026-12-04-123456' });
  assert.deepEqual(again.map(p => p.id), ['2026-12-01-111']);
});

const post = { id: '2026-12-04-123456', date: '2026-12-04', srcTitle: 'Pet Growth Alpha Testing #2', alpha: true, ...parsePost(WIKI), source: 'https://hypixel.net/threads/123456/' };
const body = over => cleanBody({ title: 'Pet Growth: быстрее', lead: 'Правки теста.', top: ['Cretan Urn: +30 вместо +22,5.', 'Squid Pet падает с Inkling с шансом 0,5%.'], sections: [{ title: 'Цены', items: ['Uncommon продаётся за 10,000 Coins.'] }], ...over });

test('сверка: числа пересказа должны быть в оригинале (0,5 = 0.5, 10,000 = 10000)', () => {
  assert.deepEqual(checkDraft({ ru: body(), en: body() }, post), []);
  const bad = checkDraft({ ru: body({ top: ['Cretan Urn: +35 вместо +22,5.', 'Squid Pet падает с Inkling.'] }), en: body() }, post);
  assert.equal(bad.length, 1);
  assert.match(bad[0], /русский текст: числа «35» нет в оригинале/);
  assert.match(checkDraft({ ru: body({ lead: 'Теперь ты качаешь быстрее.' }), en: body() }, post).join('\n'), /на «ты»/);
  assert.match(checkDraft({ ru: body(), en: body({ top: ['One.'] }) }, post).join('\n'), /разное число главных пунктов/);
});

test('ссылки: чужой раздел становится простым текстом', () => {
  const b = fixLinks(body({ lead: 'См. [гайд Taming](guides/taming) и [это](guides/nope).' }), ['guides/taming']);
  assert.equal(b.lead, 'См. [гайд Taming](guides/taming) и это.');
});

test('черновик: запрос со схемой и оригиналом, ответ модели → пост с замечаниями', async () => {
  const req = draftRequest(post, { pages: [{ path: 'guides/taming', title: 'гайд Taming' }] });
  assert.equal(req.output_config.format.schema, DRAFT_SCHEMA);
  assert.match(req.messages[0].content, /Cretan Urn from \+22\.5/);
  assert.match(req.system[1].text, /guides\/taming — гайд Taming/);
  const client = { messages: { create: async () => ({ stop_reason: 'end_turn', model: 'm', usage: { input_tokens: 10, output_tokens: 5 },
    content: [{ type: 'text', text: JSON.stringify({ skyblock: true, stage: 'alpha', ru: body({ lead: 'См. [гайд](guides/x).' }), en: body({ top: ['Cretan Urn: +30, was +22.5.', 'Squid Pet: 99% chance.'] }) }) }] }) } };
  const d = await writeDraft(client, post, { pages: [{ path: 'guides/taming', title: 'гайд Taming' }] });
  assert.equal(d.stage, 'alpha');
  assert.equal(d.ru.lead, 'См. гайд.');
  assert.deepEqual(d.usage, { in: 10, out: 5 });
  assert.equal(d.warnings.length, 1);
  assert.match(d.warnings[0], /английский текст: числа «99» нет/);
  await assert.rejects(writeDraft({ messages: { create: async () => ({ stop_reason: 'refusal', content: [] }) } }, post), /отказалась/);
});

test('правка текстом: туда и обратно без потерь; на сайт идут только опубликованные', () => {
  const b = body();
  assert.deepEqual(textToBody(bodyToText(b)), b);
  assert.equal(bodyToText(b).split('\n')[0], '# Pet Growth: быстрее');
  const list = [{ ...post, status: 'published', stage: 'alpha', ru: b, en: body({ title: 'Pet Growth: faster' }) }, { ...post, id: 'x', status: 'draft', ru: b }];
  const pub = publicPosts(list, 'en');
  assert.equal(pub.length, 1);
  assert.equal(pub[0].title, 'Pet Growth: faster');
  assert.deepEqual(Object.keys(pub[0]).sort(), ['date', 'id', 'lead', 'sections', 'source', 'stage', 'title', 'top']);
  assert.equal(publicPosts(list, 'ru')[0].title, 'Pet Growth: быстрее');
});

test('ссылка «оригинал» ведёт на тему форума: /threads/N, старые /posts/N/ из хранилища исправляются', () => {
  assert.equal(sourceUrl(6177317), 'https://hypixel.net/threads/6177317/');
  const old = { id: '2026-12-01-6177317', source: 'https://hypixel.net/posts/6177317/' };
  assert.equal(postSource(old), 'https://hypixel.net/threads/6177317/');
  assert.equal(postSource({ id: '2026-12-01-6177317' }), 'https://hypixel.net/threads/6177317/');
  assert.equal(postSource({ id: 'x-1', source: 'https://hypixel.net/threads/5/' }), 'https://hypixel.net/threads/5/');
  assert.equal(publicPosts([{ ...post, source: 'https://hypixel.net/posts/123456/', status: 'published', ru: { title: 'T', lead: '', top: [], sections: [] } }])[0].source, 'https://hypixel.net/threads/123456/');
});

test('postStage: тесты, анонсы, магазин и релизы по оригиналу, выбор владельца сохраняется', async () => {
  const { postStage } = await import('../src/hypixel-news/index.js');
  for (const [srcTitle, expected] of [['Mining Remastered: Alpha Testing #3', 'alpha'],
    ['SkyBlock v0.28', 'live'], ['SkyBlock Patch Notes', 'live'], ['Holiday Sale', 'shop'], ['Upcoming Changes', 'info']]) {
    assert.equal(postStage({ srcTitle, text: 'Previously on Alpha' }), expected);
  }
  assert.equal(postStage({ announcement: true }), 'info');
  assert.equal(postStage({ announcement: true }, 'shop'), 'shop');
  assert.equal(postStage({ alpha: true, srcTitle: 'SkyBlock Patch Notes' }, 'live'), 'alpha');
  assert.equal(postStage({ srcTitle: 'Some post' }, 'nonsense'), 'info');
  assert.equal(postStage({ alpha: true, stage: 'live', stageEdited: true }), 'live');
});
