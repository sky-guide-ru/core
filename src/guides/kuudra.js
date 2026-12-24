// Гайд по Kuudra: тиры, репутация фракции, броня Kuudra, ключи и лут — по профилю игрока.
import { petLadderSection } from './pets.js';
import { equipSection, equipNextStep } from './equipment.js';
import { CLASSES } from '../../i18n/ru.js';
import { KUUDRA_TIERS, KUUDRA_SETS, KUUDRA_LOOT } from './combat/data.js';
import { fmtCoins, plural, num, methodText, sortNext, pieces, nice, priceOfDrop } from './combat/util.js';
import { tx } from '../../i18n/msg.js';
import { kuudraIndex, kuudraArmor, kuudraStatsView, tiersView, phasesView, mobsView, perksView, keysView, armorView, upgradesView, kuudraStages, kuudraUsesView, kuudraMoneyView } from './kuudra-view.js';
import { petsView } from './slayer-view.js';
import { linesView } from './dungeon-view.js';
import { powerBase } from '../calc/power.js';

export function build(m, ctx) {
  const c = m.crimson || {};
  const rep = Math.max(c.barbarianRep || 0, c.mageRep || 0);
  const k = c.kuudra || {};
  const total = KUUDRA_TIERS.reduce((s, t) => s + (k[t.key] || 0), 0);
  const combat = m.skills?.combat?.level || 0;
  const cls = m.dungeons?.selectedClass;
  const faction = c.faction === 'mages' ? 'Mages' : c.faction === 'barbarians' ? 'Barbarians' : null;
  const done = t => (k[t.key] || 0) > 0;
  const prevDone = i => i === 0 || done(KUUDRA_TIERS[i - 1]) || KUUDRA_TIERS.slice(i).some(done);
  const open = i => rep >= KUUDRA_TIERS[i].rep && prevDone(i);
  const highest = [...KUUDRA_TIERS.keys()].reverse().find(i => done(KUUDRA_TIERS[i]));
  const nextTierI = KUUDRA_TIERS.findIndex((t, i) => !done(t) && i > (highest ?? -1));
  const nextTier = KUUDRA_TIERS[nextTierI];
  const armor = kuudraArmor(ctx);
  // «Свой» сет — тот, что уже есть (старший тир, больше частей); если брони Kuudra нет — по классу Dungeons
  const ownedBase = Object.keys(armor).sort((a, b) => armor[b].top - armor[a].top || armor[b].pieces - armor[a].pieces)[0];
  const mySet = KUUDRA_SETS.find(s => s.base === ownedBase) || KUUDRA_SETS.find(s => s.for.includes(cls)) || KUUDRA_SETS[0];
  const myArmor = armor[mySet.base];
  const next = [];

  if (!faction) {
    next.push({ priority: 90, title: 'Открой Crimson Isle и выбери фракцию', why: 'Без фракции нет квестов репутации, а без репутации не открыть тиры выше Basic.' });
  }
  if (nextTier) {
    if (rep < nextTier.rep) {
      next.push({ priority: 82, title: tx`Репутация ${num(rep)} → ${num(nextTier.rep)}: откроет Kuudra ${nextTier.name}`,
        why: tx`Не хватает ${num(nextTier.rep - rep)}. Быстрее всего — ежедневные квесты фракции на доске в городе ${faction || 'фракции'}, плюс мини-боссы Crimson Isle и Dojo.` });
    } else if (open(nextTierI)) {
      next.push({ priority: 86, title: tx`Пройди Kuudra ${nextTier.name}: репутации уже хватает`,
        why: tx`Нужен ${ctx.name(nextTier.keyId) || 'ключ'} для платного сундука. Победа откроет броню тира ${nextTier.name} (нужен Combat ${nextTier.combat}, у тебя ${combat}).` });
    }
  }
  if (highest != null && total < 20) {
    next.push({ priority: 64, title: tx`Набери стабильность на ${KUUDRA_TIERS[highest].name}: всего ${total} ${plural(total, 'заход', 'захода', 'заходов')}`,
      why: 'Essence Crimson и Kuudra Teeth копятся с каждого захода; на высоких тирах ошибки команды стоят дорого.' });
  }
  if (!myArmor) {
    next.push({ priority: 60, title: tx`Купи сет ${mySet.base[0] + mySet.base.slice(1).toLowerCase()} (${mySet.role}) под свой класс`,
      why: tx`Броня Kuudra растёт вместе с тирами: ${KUUDRA_TIERS.map(t => t.name).join(' → ')}. Для класса «${CLASSES[cls] || cls || '—'}» подходит бонус сета ${mySet.bonus}.`,
      // цена — 4 части базового тира на рынке (для поправки «по карману»)
      ...(m.mode?.market === false ? {} : { cost: ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].reduce((s, pc) => s + (ctx.price(`${mySet.base}_${pc}`) || 0), 0) }) });
  } else {
    const t = KUUDRA_TIERS[myArmor.tier];
    const nt = KUUDRA_TIERS[myArmor.tier + 1];
    const minStars = Math.min(...myArmor.stars);
    if (myArmor.pieces < 4) next.push({ priority: 62, title: tx`Собери полный сет ${t.name} ${mySet.base}: ${myArmor.pieces}/4`, why: 'Бонус сета работает только от нескольких частей.' });
    if (nt && minStars < 10) next.push({ priority: 50, title: tx`Улучшай звёзды ${t.name} ${mySet.base} (минимум сейчас ${minStars}/10)`, why: 'Звёзды стоят эссенцию Crimson; с 8-й звезды ещё и Heavy Pearl. На 10 звёздах часть переводится на следующий тир.' });
    if (nt && minStars >= 10) {
      next.push(done(nt)
        ? { priority: 58, title: tx`Переведи броню на тир ${nt.name}`, why: tx`Kuudra ${nt.name} уже пройдена. Нужен Combat ${nt.combat} (у тебя ${combat}).` }
        : { priority: 45, title: tx`${t.name} ${mySet.base} уже на 10★: следующий тир брони — после Kuudra ${nt.name}`, why: tx`Перевести броню на ${nt.name} можно только после победы на этом тире${combat < nt.combat ? tx` и с Combat ${nt.combat} (у тебя ${combat})` : ''}.` });
    }
  }

  const tierRows = KUUDRA_TIERS.map((t, i) => {
    const d = k[t.key] || 0;
    const st = d ? { text: tx`пройден ${d} ${plural(d, 'раз', 'раза', 'раз')}`, tone: 'good' }
      : open(i) ? { text: 'открыт', tone: 'warn' }
      : rep < t.rep ? { text: tx`нужно ещё ${num(t.rep - rep)} реп.`, tone: 'bad' }
      : { text: tx`сначала ${KUUDRA_TIERS[i - 1].name}`, tone: 'muted' };
    const w = c.kuudraWaves?.[t.key];
    return [{ text: t.name, item: t.keyId }, num(t.rep), `${t.combat}`, st, w ? `${w}` : '—'];
  });

  const armorRows = KUUDRA_SETS.map(s => {
    const a = armor[s.base];
    const own = a ? tx`${KUUDRA_TIERS[a.tier].name}, ${a.pieces}/4, звёзды ${a.stars.join('/')}` : 'нет';
    const tierForMe = KUUDRA_TIERS[Math.max(0, highest ?? 0)];
    const buyId = tx`${tierForMe.prefix}${s.base}_CHESTPLATE`;
    const p = ctx.price(buyId);
    return [{ text: s.base[0] + s.base.slice(1).toLowerCase(), item: tx`${s.base}_CHESTPLATE` }, s.bonus, s.role, a ? { text: own, tone: 'good' } : { text: own, tone: 'muted' }, p ? tx`${fmtCoins(p)} (${tierForMe.name})` : '—'];
  });

  const loot = KUUDRA_LOOT.map(id => ({ id, p: priceOfDrop(ctx, id) })).sort((a, b) => b.p - a.p);
  const income = (ctx.analysis?.methods || []).filter(x => /^kuudra/.test(x.id)).map(methodText).filter(Boolean);

  const eqStep = equipNextStep(ctx, 'kuudra', 46);
  if (eqStep) next.push(eqStep);

  // Шаблон v1: карточки и данные справочника (kuudra-view.js). rows/text остаются для SEO и старых клиентов
  const v1 = !!kuudraIndex(ctx.catalog);
  const guest = !!m.guest;
  const myTier = highest != null ? KUUDRA_TIERS[highest].key : null;
  // «ты здесь»: Basic и Hot — середина игры, Burning и Fiery — поздняя, Infernal — Endgame
  const here = guest || highest == null ? null : highest >= 4 ? 'endgame' : highest >= 2 ? 'late' : 'mid';
  const V = v1 ? {
    stats: kuudraStatsView({ rep, faction, k, highest, nextTier: KUUDRA_TIERS.find(t => rep < t.rep) || null }),
    tiers: tiersView(ctx, { k, waves: c.kuudraWaves || {}, rep, combat, faction: c.faction, isOpen: open, nextTierI }),
    keys: keysView(ctx, { faction: c.faction }),
    armor: armorView(ctx, { armor, mySet: guest ? null : mySet, S: ctx.adv?.power ? powerBase(ctx.adv.power) : null }),
    upgrades: upgradesView(ctx, { armor, mySet, combat, done: i => done(KUUDRA_TIERS[i]) }),
    stages: kuudraStages(ctx, { here, hereLabel: here ? tx`лучший тир: ${KUUDRA_TIERS[highest].name}` : '' }),
    uses: kuudraUsesView(ctx),
    money: kuudraMoneyView(ctx, { faction: c.faction, myTier }),
  } : {};
  const petSec = petLadderSection(ctx, 'crimson', { title: 'Питомцы для Kuudra и Crimson Isle' });
  const view = (sec, v) => (v ? { ...sec, view: v } : sec);
  const tileRows = v => (v?.items || []).map(t => [t.name, (t.facts || []).map(f => tx`${f[0]}: ${f[1]}`).join('; ') || t.text || '']);
  const entryText = [
    'Первый заход на Basic — в конце сюжета фракции: Elle ведёт к Kuudra из Forgotten Skull. После победы тир выбирают у Crag в Forgotten Skull или Dungeon Hub либо в Party Finder, команда до 4 игроков.',
    'После победы стоят два сундука: бесплатный с Crimson Essence и платный, который открывается ключом своего тира. Лут платного видно до оплаты: трать ключ, только если лут дороже. Неоткрытый сундук 72 часа хранит Vesuvius в Forgotten Skull.',
    'Каждая победа идёт в Kuudra Collection: Basic даёт 1 очко, Infernal — 5. Коллекция открывает питомца Kuudra и улучшения Kuudra Chunk.',
  ];

  return {
    summary: tx`${faction ? tx`Фракция ${faction}, ` : 'Фракция не выбрана, '}репутация ${num(rep)}. Пройдено заходов: ${total}${highest != null ? tx`, лучший тир ${KUUDRA_TIERS[highest].name}` : ''}.`,
    status: k.infernal ? 'done' : total ? 'progress' : faction ? 'start' : 'locked',
    level: { label: 'Репутация фракции', value: rep, max: 12000 },
    next: sortNext(next),
    sections: [
      ...(v1 ? [{ kind: 'table', title: 'Kuudra в цифрах', columns: ['', ''], rows: V.stats.tiles.map(t => [t.label, String(t.text ?? t.value)]), view: V.stats }] : []),
      view({ kind: 'table', news: 'tiers', title: 'Тиры Kuudra', note: 'Репутация засчитывается любой фракции (Mages или Barbarians). Каждый тир требует победы на предыдущем; Hot — ещё и основной квест Crimson Isle.', columns: ['Тир', 'Репутация', 'Combat для брони', 'Статус', 'Лучшая волна'], rows: tierRows, current: nextTierI >= 0 ? nextTierI : undefined },
        V.tiers && { ...V.tiers, note: 'Вход, лут и Crimson Essence — из справочника. Шансы — оценка вики, официально не подтверждены. Нажми «Лут платного сундука», чтобы увидеть шансы и цены.' }),
      view({ kind: 'text', news: 'entry', title: 'Как попасть и что в конце', text: entryText }, v1 && linesView(entryText, ['Вход', 'Сундуки', 'Kuudra Collection'])),
      ...(v1 ? [
        { kind: 'table', news: 'fight', title: 'Как проходит бой', columns: ['Фаза', 'Что делать'], rows: tileRows(phasesView()), view: { ...phasesView(), note: 'Basic и Hot — три фазы. С Burning добавляется желудок Kuudra, на Infernal — пятая фаза в логове.' } },
        { kind: 'table', news: 'perks', title: 'Perk Shop: четыре маршрута', columns: ['Маршрут', 'Зачем'], rows: perksView().items.map(t => [t.name, tx`${t.text} ${t.list.join('; ')}`]), view: { ...perksView(), note: 'Перки покупаются за Tokens прямо в бою, Tokens дают за убитых мобов. Команде нужны разные маршруты: договорись до старта.' } },
        { kind: 'table', news: 'mobs', title: 'Мобы волн', columns: ['Моб', 'Чем опасен'], rows: mobsView(ctx).items.map(t => [t.name, tx`${t.sub}. ${t.text}`]), view: { ...mobsView(ctx), note: 'Волна приходит по таймеру тира: от 35 секунд на Basic до 15 на Infernal. Если живых мобов слишком много, новые не появляются.' } },
      ] : []),
      ...(V.keys ? [{ kind: 'table', news: 'keys', title: 'Ключи Kuudra', columns: ['Ключ', 'Где взять'], rows: tileRows(V.keys), view: { ...V.keys, note: tx`Ключ привязан к профилю, на аукционе его нет. Цены — у ${c.faction === 'mages' ? 'Mage Emissary' : c.faction === 'barbarians' ? 'Barbarian Emissary' : 'Emissary своей фракции'}; за репутацию монеты дешевеют до 20%. Nether Star падает с Vanquisher.` } }] : []),
      view({ kind: 'table', news: 'armor', title: 'Броня Kuudra', note: ownedBase ? tx`У тебя ${mySet.base[0] + mySet.base.slice(1).toLowerCase()} (${mySet.bonus}): сет под роль «${mySet.role}». Цена — нагрудник тира, который ты уже проходишь.` : tx`Под твой класс подходит ${mySet.base[0] + mySet.base.slice(1).toLowerCase()} (${mySet.bonus}). Цена — нагрудник тира, который ты уже проходишь.`, columns: ['Сет', 'Бонус сета', 'Кому', 'У тебя', 'Цена нагрудника'], rows: armorRows },
        V.armor && { ...V.armor, note: 'Части падают из платного сундука тиром Basic, выше их поднимают через prestige. Носить тир можно после победы на нём и с нужным Combat. Бонус сета считается по семейству: части разных тиров складываются. В самом бою по Kuudra стреляют в Terror Armor, а мобов чистят в Aurora Armor.' }),
      ...(V.upgrades ? [{ kind: 'table', news: 'stars', title: 'Звёзды и prestige', columns: ['Тир', 'Сколько нужно'], rows: tileRows(V.upgrades), view: { ...V.upgrades, note: tx`Цены на одну часть сета ${mySet.base[0] + mySet.base.slice(1).toLowerCase()}, у остальных комплектов они такие же. Prestige делают у Malik, Igor, Alwin или в The Hex на 10 звёздах; звёзды после него сбрасываются.` } }] : [
        { kind: 'steps', title: 'Как растёт броня', items: [
          { title: 'Звёзды 1–10 за эссенцию Crimson', text: 'С 8-й звезды нужен ещё и Heavy Pearl.', items: ['ESSENCE_CRIMSON', 'HEAVY_PEARL'] },
          { title: 'Переход на следующий тир', text: tx`Basic → Hot → Burning → Fiery → Infernal. Носить тир можно только после победы на нём; Combat: ${KUUDRA_TIERS.map(t => tx`${t.name} ${t.combat}`).join(', ')}.`, done: !!(myArmor && myArmor.tier >= (highest ?? 0)) },
          { title: 'Infernal: звёзды 11–15', text: 'У Infernal-брони есть звёзды 11–15: к эссенции и Heavy Pearl добавляются Kuudra Teeth.', items: ['KUUDRA_TEETH'] },
        ] }]),
      equipSection(ctx, 'kuudra'),
      view(petSec, v1 && petsView(petSec)),
      ...(V.stages ? [{ kind: 'table', news: 'kuudra-path', title: 'Путь по этапам', columns: ['Этап', 'Вещи'], rows: V.stages.stages.filter(x => x.count).map(x => [x.key, x.items.map(i => i.name).join(', ')]), view: { ...V.stages, note: 'Снаряжение из сундуков Kuudra, броня тиров и то, что делают из лута. ✓ — уже есть у тебя.' } }] : []),
      ...(V.uses ? [{ kind: 'table', news: 'uses', title: 'Куда идёт лут', columns: ['Материал', 'Что из него делают'], rows: tileRows(V.uses), view: { ...V.uses, note: 'На каждый материал — на что он тратится. Нажми на плитку, чтобы открыть карточку.' } }] : [
        { kind: 'table', title: 'Ценный лут', note: 'Текущие цены.', columns: ['Предмет', 'Цена'], rows: loot.map(l => [{ text: nice(ctx, l.id), item: l.id }, l.p ? fmtCoins(l.p) : '—']) }]),
      ...(income.length || V.money ? [{ kind: 'text', news: 'money', title: 'Заработок на Kuudra', text: income.length ? income : ['Доход считается по платному сундуку тира.'], ...(V.money ? { view: { ...V.money, note: 'Сколько в среднем приносит один заход: Crimson Essence из бесплатного сундука и лут платного минус ключ, если лут дороже ключа. Цены живые.' } } : {}) }] : []),
    ],
  };
}

export default { id: 'kuudra', title: 'Kuudra', icon: 'KUUDRA_TEETH', group: 'combat', build };
