import { TeamBuff, LIMITED_PLUS, hexenCount } from '../teambuffs.js'
import { teamDetail, withStdTeam, bounded, sumHits, getTianmeiDmg } from '../util.js'
import { Config } from '#lolomi'

const mainCharName = '法尔伽'

const team = ['温迪', '杜林', '尼可']
const artifact_normal = ['宗室', '美赐']

const team_B = ['珐露珊', '杜林', '尼可']
const artifact_B = ['千岩', '宗室', '美赐']

const config = Config.getConfig('user', 'config')
const teamParams = { pyro_two: true, varka_anemo_pair: true, varka_hexerei: true, liyue_count: 0,
  tianmei_owner: '尼可', tianmei_coloring_element: '火' }
const applyStandardTeam = withStdTeam(mainCharName, team, artifact_normal, config, { ...teamParams, varka_total: true })
const hasTeammate = (p, name) => ['low', 'mid', 'best'].some(t => p[`${name}_${t}`])

// 参考来源
// https://keqingmains.com/q/varka-quickguide/ 、https://meropide.com/chs/characters/法尔伽/
// https://github.com/genshinsim/gcsim/tree/main/internal/characters/varka
// 风火双刀逐帧结算；C2属于无类型风伤，不吃普攻、重击、战技加成
const normalFrames = [[23, [19]], [29, [18, 28]], [55, [27, 43]], [40, [19, 24]], [73, [44, 45]]]
const attackParts = ({ talent, cons }, kind, index = 0) => {
  const make = (pct, slot, color, frame) => ({ kind, pct, slot, color, frame, enhanced: ['normal', 'skill', 'charge'].includes(kind) })
  if (kind === 'normal') {
    const key = ['一', '二', '三', '四', '五'][index]
    const values = index ? talent.e[`狂飙突进·${key}段伤害2`] : [talent.e['狂飙突进·一段伤害']]
    return values.map((pct, i) => make(pct, 'a', (i + (index === 1 || index === 2 ? 1 : 0)) % 2 === 0, normalFrames[index][1][i]))
  }
  if (kind === 'opening') return [make(talent.e['技能伤害'], 'e', false, 40)]
  if (kind === 'burst') return [make(talent.q['技能第一段伤害'], 'q', true, 112), make(talent.q['技能第二段伤害'], 'q', false, 131)]
  if (kind === 'c2') return cons >= 2 ? [make(800, false, false, 0)] : []
  const values = kind === 'charge' ? talent.e['苍噬伤害2'] : talent.e['四风将起伤害2']
  const hits = kind === 'charge'
    ? [make(values[0], 'a2', true, 40), make(values[2], 'a2', false, 40), make(values[0], 'a2', true, 60), make(values[2], 'a2', false, 60)]
    : [make(values[0], 'e', true, 34), make(values[1], 'e', false, 43)]
  if (cons >= 2) hits.push({ kind: 'c2', pct: 800, slot: false, color: false, frame: hits.at(-1).frame, enhanced: false })
  return hits
}

const createHitCalc = (ds, dmg) => {
  const { attr, calc, cons, params: p, artis = {} } = ds
  const has = name => hasTeammate(p, name), set = name => artis[name] >= 4
  const weapon = ds.weapon?.name || attr.weapon?.name, r = bounded(ds.refine, 0, 0, 4), f = 1 + r / 4
  const sources = Object.fromEntries(['Nicole', 'Durin'].map(name => {
    const rule = LIMITED_PLUS[name], limit = typeof rule.limit === 'function' ? rule.limit(ds) : rule.limit
    return [name, { plus: rule.plus(ds), left: Math.floor(bounded(p[`${name.toLowerCase()}_charges`], limit, 0, limit)) }]
  }))
  const nicAtk = has('Nicole') ? p.Nicole_best ? 1308 : p.Nicole_mid ? 1200 : 900 : 0
  let faruzanAt = -Infinity
  return hit => {
    const s = hit.state, t = s.time, slot = hit.slot, color = hit.color
    const active = (key, fallback) => s.full || t < bounded(p[key], fallback, 0, 60)
    const nicole = active('nicole_remaining', 18), durin = active('durin_remaining', 18), faruzan = active('faruzan_remaining', p.Faruzan_low ? 12 : 18)
    const shield = p.varka_shield ?? (has('Nicole') && active('nicole_shield_remaining', bounded(p.nicole_remaining, 18, 0, 60)))
    let atkPct = attr.atk.pct, atkPlus = attr.atk.plus - (nicole ? 0 : nicAtk)
    let bonus = 0, crit = 0, cdmg = cons >= 6 ? s.oath * 20 : 0, slotBonus = hit.enhanced ? s.oath * 7.5 : 0
    let kx = attr.kx, fykx = attr.fykx, ignore = attr.enemy.ignore, enemyDef = attr.enemy.def
    if ((p.Nicole_mid || p.Nicole_best) && (!nicole || color && p.nicole_pyro_shred === false)) kx -= 25
    if (p.Nicole_best && !nicole) ignore -= 40
    if (!active('nicole_weapon_remaining', 18)) bonus -= p.Nicole_best ? 58 : p.Nicole_mid ? 26 : 0
    if (has('Durin')) {
      const oldHex = hexenCount(p) >= 2, hex = p.varka_hexerei !== false
      kx += (durin ? hex ? 35 : 20 : 0) - (oldHex ? 35 : 20)
      atkPct += (p.Durin_best ? 32 : p.Durin_mid ? 16 : 0) * ((durin ? hex ? 1.75 : 1 : 0) - (oldHex ? 1.75 : 1))
      if (!durin) { bonus -= p.Durin_best || p.Durin_mid ? 50 : 0; enemyDef -= p.Durin_best ? 30 : 0 }
    }
    if (has('Venti')) {
      bonus += (s.venti && p.varka_hexerei !== false ? 50 : 0) - (hexenCount(p) >= 2 ? 50 : 0)
        + (p.Venti_best ? (!color && active('venti_c4_remaining', 8) ? 25 : 0) - 25 : 0)
      const windShred = (active('venti_c2_remaining', 8) && (p.Venti_mid || p.Venti_best) ? 24 : 0)
        + (p.Venti_best && active('venti_c6_remaining', 8) ? 20 : 0)
      kx += (color ? p.Venti_best && p.venti_pyro !== false && active('venti_c6_remaining', 8) ? 20 : 0 : windShred) - (p.Venti_best ? 44 : p.Venti_mid ? 24 : 0)
    }
    if (has('Faruzan')) {
      bonus += (!color && faruzan ? p.Faruzan_best ? 38.25 : 32.4 : 0) - 38.3
      cdmg += (!color && faruzan && p.Faruzan_best ? 40 : 0) - 40
      if (color || !faruzan) kx -= 30
    }
    const oldGift = getTianmeiDmg(ds, { element: color ? p.tianmei_coloring_element ?? null : ds.element })
    bonus += getTianmeiDmg(ds, { element: color ? '火' : ds.element,
      self: set('天之美赐') && s.gift, team: p.tianmei && active('tianmei_remaining', 18),
      hexerei: p.varka_hexerei === false ? false : undefined }) - oldGift
    for (const [name, key, live] of [['千岩牢固', 'qianyan', s.tenacity], ['昔日宗室之仪', 'zongshi', s.noblesse]]) {
      const ally = p[key] && active(`${key}_remaining`, key === 'qianyan' ? p.Faruzan_best ? 18 : 2 : 9)
      if ((set(name) || p[key]) && !(ally || set(name) && live)) atkPct -= 20
    }
    if (p.fengtao && !set('翠绿之影')) {
      if (!color || !active('fengtao_remaining', 8)) kx -= 40
    }
    if (set('翠绿之影') && !s.swirled && !(p.fengtao && active('fengtao_remaining', 8))) fykx -= 40
    if (set('风起之日') && !s.rising) { atkPct -= 25; if (p.Hexenzirkel) crit -= 20 }
    if (set('逐影猎人')) crit += bounded(p.varka_hunter_stacks, 0, 0, 3) * 12 - 36
    if (set('沙上楼阁史话') && ['a', 'a2'].includes(slot) && !s.charged) slotBonus -= 40
    if (set('追忆之注连') && ['a', 'a2'].includes(slot) && !s.shimenawa) slotBonus -= 50
    if (set('黄金剧团') && slot === 'e') slotBonus += 25 * ((s.full || t < 2 ? 1 : 0) - (p.off_field === false ? 0 : 1))
    if (set('逆飞的流星') && ['a', 'a2'].includes(slot) && !shield) slotBonus -= 40
    if (weapon === '狼的武功歌') {
      const value = 7.5 + 2 * r
      bonus += (s.wolf - 4) * value
      cdmg += (p.varka_hexerei !== false ? s.wolf : 0) * value - (p.Hexenzirkel ? 4 * value : 0)
    }
    if (weapon === '松籁响起之时') {
      const ally = p.Venti_best || p.Faruzan_best ? 40 : p.Venti_mid || p.Faruzan_mid ? 20 : 0
      atkPct += Math.max(s.pines ? 20 * f : 0, active('elegy_remaining', 12) ? ally : 0) - 20 * f - (ally > 20 * f ? ally : 0)
    } else if (!active('elegy_remaining', 12)) atkPct -= p.Venti_best || p.Faruzan_best ? 40 : p.Venti_mid || p.Faruzan_mid ? 20 : 0
    if (weapon === '无工之剑') atkPct += (s.unforged * (shield ? 2 : 1) - 10) * 4 * f
    if (weapon === '苇海信标') atkPct += ((s.beacon ? 20 : 0) + (p.varka_beacon_hurt === true && !p.noBeaconHurt ? 20 : 0) - (p.noBeaconHurt ? 20 : 40)) * f
    if (weapon === '焚曜千阳' && !s.suns) { atkPct -= 28 * f; cdmg -= 20 * f }
    if (weapon === '螭骨剑') bonus += (bounded(p.varka_serpent_stacks, 5, 0, 5) - 5) * (6 + r)
    if (weapon === '黑岩斩刀') atkPct += (bounded(p.varka_kills, 0, 0, 3) - 3) * 12 * f
    if (weapon === '浪影阔剑' && p.varka_healed !== true) atkPct -= 24 * f
    if (weapon === '聊聊棒') { if (p.varka_self_pyro !== true) atkPct -= 16 * f; if (p.varka_self_aura !== true) bonus -= 12 * f }
    if (weapon === '千岩古剑') {
      const old = Math.max(1, Math.floor(bounded(p.liyue_count, 3, 0, 4))), count = Math.floor(bounded(p.liyue_count, 0, 0, 4))
      atkPct += (count - old) * (7 + r); crit += (count - old) * (3 + r)
    }
    if (weapon === '裁断' && slot === 'e') slotBonus -= 36 * f
    if (weapon === '山王长牙' && ['e', 'q'].includes(slot)) slotBonus += (s.fang - Math.floor(bounded(p.fang_stacks, 6, 0, 6))) * 10 * f
    if (weapon === '撼地者' && slot === 'e' && s.reaction) slotBonus += 16 * f
    if (weapon === '钟剑' && !shield) bonus -= 12 * f
    bonus += Math.min(calc({ ...attr.atk, pct: atkPct, plus: atkPlus }) * 0.01, 25) - Math.min(calc(attr.atk) * 0.01, 25)
    if (cons >= 4 && s.c4) bonus += 20
    const patch = { atk: { pct: atkPct, plus: atkPlus }, dmg: { plus: attr.dmg.plus + bonus },
      cpct: { plus: attr.cpct.plus + crit }, cdmg: { plus: attr.cdmg.plus + cdmg }, kx, fykx, enemy: { ignore, def: enemyDef } }
    if (slot) {
      let plus = attr[slot].plus
      for (const [name, source] of Object.entries(sources)) {
        if (!(name === 'Nicole' ? nicole : durin) || source.left <= 0) plus -= source.plus
        else if (source.plus) source.left--
      }
      if (has('Faruzan')) {
        plus -= 258
        if (!color && faruzan && t >= faruzanAt + 0.8 - 1e-8) { plus += 258; faruzanAt = t }
      }
      patch[slot] = { plus, dmg: attr[slot].dmg + slotBonus }
    }
    const pairCount = Number(p.varka_anemo_pair !== false) + Number(p.pyro_two !== false)
    const multiplier = hit.enhanced ? [1, 1.4, 2.2][pairCount] * (hit.first && cons >= 1 ? 2 : 1) : 1
    return dmg.withAttr(patch)(hit.pct * multiplier, slot, color ? 'coloringDmg' : false)
  }
}

// 默认木桩持续挂火，只借附着间隔判断自身扩散触发，不计算扩散伤害
// 双风减CD5%，强化战技优先，余下时间普攻，默认不放Q
const buildTimeline = ds => {
  const { params: p, cons, artis = {} } = ds, hits = [], eps = 1e-8
  const has = name => hasTeammate(p, name), set = name => artis[name] >= 4
  const weapon = ds.weapon?.name || ds.attr.weapon?.name
  const start = 39 / 60, end = start + bounded(p.varka_window, 12, 0, 12), stop = bounded(p.varka_switch, 60, 0, 60)
  const delay = bounded(p.varka_action_delay, 0, 0, 1), cd = 11 * (p.varka_anemo_pair !== false ? 0.95 : 1)
  const cooldown = cons >= 1 ? [start, start + cd] : [start + cd, start + cd * 2]
  const limit = Math.floor(bounded(p.varka_special_limit, cons >= 1 ? 3 : 2, 0, cons >= 1 ? 3 : 2))
  let time = 0, paid = 0, reductions = 0, normal = 0, actionId = 0, first = cons >= 1, free = null, previous = null
  let pines = 0, pinesAt = -Infinity, pinesEnd = 0, pinesReady = 0
  let oath = Math.floor(bounded(p.varka_oath_stacks, has('Venti') ? 2 : has('Faruzan') ? 1 : 0, 0, 4)), oathEnd = 6
  let c4End = 0, swirlEnd = 0, ventiEnd = 0, wolf = 0, wolfEnd = 0, wolfAt = -Infinity
  let risingEnd = 0, chargedEnd = 0, giftEnd = 0, tenacityEnd = 0, nobleEnd = 0, shimeEnd = 0
  let unforged = 0, unforgedEnd = 0, fang = [], unforgedAt = -Infinity, fangAt = -Infinity, beaconEnd = 0, sunsEnd = 6, sunsAt = -Infinity
  const lastOath = Object.create(null), icd = { a: { count: 0, end: 0 }, a2: { count: 0, end: 0 } }
  const ventiBurst = bounded(p.venti_burst_remaining, 6, 0, 12)
  const defaultEvents = has('Venti') ? Array.from({ length: 8 }, (_, i) => ({ time: 0.3 + i * 1.5, source: 'Venti' })).filter(e => e.time < ventiBurst)
    : p.Faruzan_best ? Array.from({ length: 5 }, (_, i) => ({ time: 0.7 + i * 3, source: 'Faruzan' })) : []
  const events = (Array.isArray(p.varka_ally_swirls) ? p.varka_ally_swirls : defaultEvents)
    .filter(e => e && Number.isFinite(e.time) && e.time >= 0 && typeof e.source === 'string' && e.source !== 'self').slice().sort((a, b) => a.time - b.time)
  let cursor = 0
  const addOath = (at, source) => {
    if (at < (lastOath[source] ?? -Infinity) + 1 - eps) return
    oath = Math.min(4, (at < oathEnd ? oath : 0) + 1); oathEnd = at + 8; lastOath[source] = at
  }
  const addWolf = (at, n) => {
    if (at < wolfAt + 0.01 - eps) return
    wolf = Math.min(4, (at < wolfEnd ? wolf : 0) + n); wolfEnd = at + 4; wolfAt = at
  }
  const emit = hit => {
    const at = hit.time
    if (at >= stop - eps) return
    while (cursor < events.length && events[cursor].time <= at) { const e = events[cursor++]; addOath(e.time, e.source) }
    fang = fang.filter(t => t > at + eps)
    hit.state = { time: at, full: false, oath: at < oathEnd ? oath : 0, c4: at < c4End, swirled: at < swirlEnd,
      venti: at < ventiEnd, wolf: at < wolfEnd ? wolf : 0, rising: at < risingEnd, charged: at < chargedEnd,
      gift: at < giftEnd, tenacity: at < tenacityEnd, noblesse: at < nobleEnd, shimenawa: at < shimeEnd,
      unforged: at < unforgedEnd ? unforged : 0, fang: fang.length, beacon: at < beaconEnd, suns: at < sunsEnd, reaction: at < swirlEnd - 2,
      pines: at < pinesEnd }
    hits.push(hit)
    if (hit.slot) risingEnd = at + 6
    if (hit.slot === 'a') {
      addWolf(at, 1)
      if (at >= sunsAt + 0.1 - eps && at < sunsEnd) { sunsEnd = Math.min(12, sunsEnd + 2); sunsAt = at }
      if (reductions < 15) {
        const index = cooldown.findIndex(t => t > at + eps)
        if (index >= 0) {
          const amount = Math.min(cooldown[index] - at, p.varka_hexerei !== false ? 1 : 0.5)
          for (let i = index; i < cooldown.length; i++) cooldown[i] -= amount
        }
        reductions++
      }
    }
    if (weapon === '松籁响起之时' && ['a', 'a2'].includes(hit.slot) && at >= pinesReady && at >= pinesAt + 0.3 - eps) {
      pinesAt = at
      if (++pines === 4) { pines = 0; pinesEnd = at + 12; pinesReady = at + 20 }
    }
    if (hit.slot === 'a2') chargedEnd = at + 15
    if (hit.slot === 'e') {
      tenacityEnd = at + 3; beaconEnd = at + 8
      if (at >= fangAt + 0.5 - eps) { fang.push(at + 6); fang = fang.slice(-6); fangAt = at }
    }
    if (at >= unforgedAt + 0.3 - eps) { unforged = Math.min(5, (at < unforgedEnd ? unforged : 0) + 1); unforgedEnd = at + 8; unforgedAt = at }
    if (!hit.color && p.varka_swirl !== false && (hit.kind !== 'c2' || p.varka_c2_swirl === true)) {
      const group = icd[hit.slot]
      if (group && at >= group.end - eps) { group.count = 0; group.end = at + 2.5 }
      const reacts = !group || group.count++ % 3 === 0
      hit.swirl = reacts
      if (reacts) {
        addOath(at, 'self'); c4End = at + 10; swirlEnd = at + 10
        if (has('Venti') && at < ventiBurst) ventiEnd = at + 4
      }
    }
  }
  const nextTime = kind => {
    if (!previous) return 0
    const { kind: prev, index, at, speed, windup } = previous
    const frames = prev === 'normal' ? kind === 'normal' ? normalFrames[index][0] : kind === 'charge' ? [22, 30, 48, 28, 48][index] : normalFrames[index][1].at(-1)
      : ({ opening: { normal: 49, skill: 44, charge: 49, burst: 44 }, skill: { normal: 55, skill: 56, charge: 64, burst: 55 },
          charge: { normal: 64, skill: 66, charge: 74, burst: 65 } }[prev]?.[kind] ?? 136)
    return at + (frames + windup) / 60 / speed + delay
  }
  const cast = (kind, index = 0, isFree = false) => {
    const at = nextTime(kind)
    const gearSpeed = (weapon === '狼的武功歌' ? 10 : weapon === '松籁响起之时' && at < pinesEnd ? 12 + 3 * bounded(ds.refine, 0, 0, 4) : 0)
      + (set('沙上楼阁史话') && at < chargedEnd ? 10 : 0)
    const speed = kind === 'normal' ? 1 + bounded(p.varka_attack_speed, gearSpeed, 0, 60) / 100 : 1
    const windup = kind === 'charge' && !['normal', 'charge'].includes(previous?.kind) ? 14 : 0
    const parts = attackParts(ds, kind, index), last = (parts.at(-1)?.frame + windup) / 60 / speed
    if (kind !== 'opening' && kind !== 'burst' && at + last >= end - eps) return false
    if (at >= stop - eps) return false
    time = at
    if (['opening', 'skill', 'charge'].includes(kind)) addWolf(time, 2)
    if (kind === 'opening' || kind === 'skill') {
      giftEnd = time + 20
      if (time >= shimeEnd && p.varka_shimenawa !== false) shimeEnd = time + 10
    }
    if (kind === 'burst') nobleEnd = time + 12
    const special = kind === 'skill' || kind === 'charge', c1 = special && first
    if (special) first = false
    const readyAt = cooldown[0]
    if (special && !isFree) {
      cooldown.shift(); cooldown.push(Math.max(time + (kind === 'skill' ? 39 / 60 : 0), ...cooldown) + cd); paid++
    }
    for (const part of parts) emit({ ...part, time: time + (part.frame + windup) / 60 / speed, castTime: time,
      actionId, free: isFree, first: c1 && part.kind !== 'c2', readyAt, reductions })
    previous = { kind, index, at: time, speed, windup }
    actionId++
    return true
  }
  cast('opening')
  for (let i = 0; i < 80; i++) {
    if (free) { const kind = free; free = null; if (cast(kind, 0, true)) { normal = 0; continue } }
    const kind = p.varka_special === 'charge' ? 'charge' : 'skill'
    if (paid < limit && cooldown[0] <= nextTime(kind) + eps) {
      if (cast(kind)) { normal = 0; if (cons >= 6) free = kind === 'skill' ? 'charge' : 'skill'; continue }
    }
    if (!cast('normal', normal)) break
    normal = (normal + 1) % 5
  }
  if (p.varka_burst === true) cast('burst')
  return hits
}

const rotationDmg = (ds, dmg) => sumHits(buildTimeline(ds).map(createHitCalc(ds, dmg)))
const singleDamage = kind => (ds, dmg) => {
  let time = 0
  const parts = kind === 'normal' ? normalFrames.flatMap(([duration], i) => {
    const hits = attackParts(ds, kind, i).map(h => ({ ...h, time: time + h.frame / 60 }))
    time += duration / 60
    return hits
  }) : attackParts(ds, kind).map(h => ({ ...h, time: h.frame / 60 }))
  return sumHits(parts.map(h => ({ ...h, first: ds.cons >= 1 && ds.params.sifeng !== false && ['skill', 'charge'].includes(h.kind),
    state: { time: h.time, full: true, oath: Math.floor(bounded(ds.params.varka_oath_stacks, 4, 0, 4)), c4: ds.params.varka_swirl !== false,
      swirled: ds.params.varka_swirl !== false, venti: ds.params.varka_swirl !== false, wolf: 4, rising: true, charged: true, gift: true, tenacity: true, noblesse: true,
      shimenawa: ds.params.varka_shimenawa !== false, unforged: 5, fang: bounded(ds.params.fang_stacks, 1, 0, 6), beacon: true, suns: true, reaction: true, pines: true }
  })).map(createHitCalc(ds, dmg)))
}

export const details = applyStandardTeam([
  {
    title: '触发特效后攻击力',
    dmg: ({ attr, calc }) => ({ avg: calc(attr.atk) })
  }, {
    title: '「烈风终坠」释放伤害',
    dmg: singleDamage('opening')
  }, {
    title: '「狂飙突进」普攻五段总伤',
    dmg: singleDamage('normal')
  }, {
    title: '「四风将起」总伤',
    params: { sifeng: true },
    dmg: singleDamage('skill')
  }, {
    title: '特殊重击「苍噬」总伤',
    params: { sifeng: true },
    dmg: singleDamage('charge')
  }, {
    title: '二命额外风伤',
    check: ({ cons }) => cons >= 2,
    dmg: singleDamage('c2')
  }, {
    title: '「我即朔风」总伤',
    dmg: singleDamage('burst')
  }, {
    title: '伪单人一轮站场总伤',
    params: { ...teamParams, varka_total: true },
    dmg: rotationDmg
  },
  teamDetail(mainCharName, team_B, artifact_B, '「四风将起」伤害', singleDamage('skill'), teamParams),
  teamDetail(mainCharName, team_B, artifact_B, '一轮站场总伤', rotationDmg, { ...teamParams, varka_total: true }),
  teamDetail(mainCharName, team, artifact_normal, '「四风将起」伤害', singleDamage('skill'), teamParams),
  teamDetail(mainCharName, team, artifact_normal, '一轮站场总伤', rotationDmg, { ...teamParams, varka_total: true }),
  { title: '当前圣遗物套装', dmg: ({ artis }) => ({ avg: artis, type: 'text' }) }
])

// 单人条目也默认以双火双风队伍共鸣计算
export const defParams = { ...teamParams, Hexenzirkel: true }
export const defDmgIdx = 3
export const consDmgKey = '伪单人一轮站场总伤'
export const mainAttr = 'atk,cpct,cdmg'

export const buffs = [
  ...TeamBuff,
  {
    title: '天赋「晓风的行军」：默认火元素队友，基于法尔伽攻击力获得风伤与火伤加成[dmg]%',
    sort: 9,
    data: { dmg: ({ attr, calc }) => Math.min(calc(attr.atk) / 1000 * 10, 25) }
  }, {
    title: '天赋「晓风的行军」：双风双火使狂飙突进状态下的攻击造成原本220%的伤害'
  }, {
    title: '天赋「风帜的先引」：每层苍牙之誓使普攻、重击、特殊战技增伤7.5%，最多4层'
  }, {
    title: '法尔伽1命：首次特殊战技造成原本200%的伤害',
    cons: 1
  }, {
    title: '法尔伽2命：每次特殊战技造成额外一次800%攻击力的协同风伤',
    cons: 2
  }, {
    title: '法尔伽4命：扩散后风伤与对应元素伤害提升20%',
    cons: 4
  }, {
    title: '法尔伽6命：每层苍牙之誓提升20%暴伤，四风将起与苍噬可互相派生使用一次',
    cons: 6
  }
]