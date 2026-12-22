import { TeamBuff, LIMITED_PLUS } from '../teambuffs.js'
import { teamDetail, withStdTeam, bounded, sumHits } from '../util.js'
import { Config } from '#lolomi'

const mainCharName = '菲林斯'

const team = ['伊涅芙', '哥伦比娅', '尼可']
const artifact_normal = ['夜歌', '天美']

const team_B = ['伊涅芙', '哥伦比娅', '希诺宁']
const artifact_B = ['夜歌', '烬城']

const config = Config.getConfig('user', 'config')
const mainParams = { flins_elements: 3, mArtisDiffCount: 2 }
const sideParams = { flins_elements: 3, mArtisDiffCount: 2 }
const applyStandardTeam = withStdTeam(mainCharName, team, artifact_normal, config, { ...mainParams, flins_total: true })

// https://keqingmains.com/q/flins-quickguide/  https://meropide.com/chs/characters/菲林斯/
// https://github.com/genshinsim/gcsim/tree/main/internal/characters/flins
const normalFrames = [[14, [11]], [16, [11]], [23, [16]], [40, [20, 29]], [68, [29]]]
const hasTeammate = (p, name) => ['low', 'mid', 'best'].some(t => p[`${name}_${t}`])
const normalPart = (ds, index) => ({ kind: 'normal', slot: 'a', pct: index === 3
  ? ds.talent.e['四段伤害2'][0] : ds.talent.e[`${'一二三四五'[index]}段伤害`] })
const lunarPart = (ds, key, kind) => ({ kind, lunar: true, pct: ds.talent.q[key] })
const nicoleAtk = p => hasTeammate(p, 'Nicole') ? p.Nicole_best ? 1308 : p.Nicole_mid ? 1200 : 900 : 0
const nicoleSharedAtk = p => hasTeammate(p, 'Nicole') ? p.Nicole_best ? 708 : 600 : 0
const columbinaAtk = p => (p.Columbina_best || p.Columbina_mid) && p.Moonsign >= 2 ? 600 : 0
const convertedTeamAtk = p => nicoleSharedAtk(p) + columbinaAtk(p)
const nicoleAscendAt = p => bounded(p.nicole_ascend_at,
  p.Nicole_best ? 0 : Math.max(0, 3 - bounded(p.flins_entry_age, 0, 0, 20)), 0, 20)
const supportState = (p, time, full = false) => {
  const active = (key, fallback, max = 20) => full || time < bounded(p[key], fallback, 0, max)
  return {
    ineffa: active('ineffa_remaining', 17), ineffaWeapon: active('ineffa_weapon_remaining', 17),
    nilou: active('nilou_key_remaining', 15), xilonen: active('xilonen_remaining', 14.2, 15),
    xilonenWeapon: active('xilonen_weapon_remaining', 18.2), xilonenPlus: active('xilonen_plus_remaining', 13.2, 15),
    nicole: active('nicole_remaining', 18), nicoleWeapon: active('nicole_weapon_remaining', 18),
    night: active('night_remaining', 18, 30),
    scroll: (active('scroll_remaining', 13.2, 15) ? 12 : 0) + (active('scroll_nightsoul_remaining', 18.2) ? 28 : 0),
    columbinaQ: p.columbina_q !== false && active('columbina_q_remaining', 18),
    columbinaE: active('columbina_e_remaining', 23, 25)
  }
}

const createHitCalc = (ds, dmg) => {
  const { attr, calc, cons, params: p, artis = {} } = ds
  const weapon = ds.weapon?.name || attr.weapon?.name, r = bounded(ds.refine, 0, 0, 4), f = 1 + r / 4
  const has = name => hasTeammate(p, name), set = name => artis[name] >= 4
  const qiong = set('穹境示现之夜'), night = set('纺月的夜歌'), dawn = set('晨星与月的晓歌')
  const moonEm = Math.min((p.Moonsign || 0) * 60, 120), moonCrit = Math.min((p.Moonsign || 0) * 15, 30)
  const baseMoon = (qiong || night ? (p['月辉明光'] || 1) * 10 : 0) + (p.yege && !night ? 10 : 0)
  const ineffaEm = p.Ineffa_best ? 180 : p.Ineffa_mid ? 150 : p.Ineffa_low ? 120 : 0
  const nilouEm = p.Nilou_best ? 320 : p.Nilou_mid ? 130 : 0
  const colAtk = columbinaAtk(p), nicAtk = nicoleAtk(p), nicShared = nicoleSharedAtk(p)
  const fullAtk = calc(attr.atk), fullEm = calc(attr.mastery), rate = cons >= 4 ? 0.1 : 0.08, cap = cons >= 4 ? 220 : 160
  const scarlet = weapon === '赤沙之杖' ? 1.36 * f : 0
  const homa = weapon === '护摩之杖' ? calc(attr.hp) * (0.008 + 0.002 * r) : 0
  const engulf = er => Math.min(Math.max(0, er - 100) * (28 + 7 * r) / 100, 80 + 10 * r)
  const baseEngulf = weapon === '薙草之稻光' ? attr.atk.base * engulf(calc(attr.recharge)) / 100 : 0
  const oldA4 = Math.min(cap, Math.max(0, (fullAtk - homa - baseEngulf - convertedTeamAtk(p) - scarlet * (fullEm - ineffaEm - nilouEm)) * rate / (1 - scarlet * rate)))
  const oldScarlet = scarlet * (fullEm - oldA4 - ineffaEm - nilouEm)
  const snapshots = new Map(), cache = new Map()
  return (hit, state) => {
    const s = supportState(p, state.time, state.full), front = state.front
    const nightOn = night && state.night || p.yege && s.night
    const colOn = colAtk && state.columbinaC2 && front
    const ascended = s.nicole && (state.full || state.time >= nicoleAscendAt(p)) && (front || p.Nicole_best)
    const removeNicole = s.nicole ? nicAtk && !ascended ? 300 : 0 : nicAtk
    const removePlus = hit.nicole ? 0 : LIMITED_PLUS.Nicole.plus(ds)
    let em = fullEm - oldA4 - (!front || !s.ineffa ? ineffaEm : 0) - (!s.nilou ? nilouEm : 0)
      - (night ? (nightOn ? 0 : moonEm) : p.yege ? 120 - (nightOn ? moonEm : 0) : 0)
    let atkPct = attr.atk.pct, atkPlus = attr.atk.plus - oldScarlet - (colOn ? 0 : colAtk) - removeNicole
    let recharge = calc(attr.recharge), dmgDelta = 0, phyDelta = 0, critDelta = 0
    if (weapon === '圣祭者的辉杖') {
      atkPct += (state.staff - 3) * 8 * f
      recharge += (state.staff - 3) * 6 * f
    }
    if (weapon === '和璞鸢') {
      atkPct += (state.jade - 7) * (3.2 + 0.7 * r)
      if (state.jade < 7) { dmgDelta -= 12 * f; phyDelta -= 12 * f }
    }
    if (weapon === '贯虹之槊') atkPct += (state.vortex * (has('Ineffa') && s.ineffa || has('Nicole') && s.nicole ? 2 : 1) - 10) * 4 * f
    if (weapon === '且住亭御咄' && !state.skill) atkPct -= 20 * f
    if (weapon === '风信之锋' && !state.wind) { atkPct -= 12 * f; em -= 48 * f }
    if (weapon === '息灾') atkPct += (state.calamity * (front ? 1 : 2) - 6 * (p.off_field === true ? 2 : 1)) * 3.2 * f
    if (weapon === '薙草之稻光') {
      if (!state.burst) recharge -= 30 + 5 * r
      atkPct += engulf(recharge) - engulf(calc(attr.recharge))
    }
    if (set('饰金之梦') && !state.gilded) {
      em -= (p.mArtisDiffCount || 3) * 50
      atkPct -= (3 - (p.mArtisDiffCount || 3)) * 14
    }
    if (set('昔日宗室之仪') && !p.zongshi && !state.burst) atkPct -= 20
    if (set('逐影猎人')) critDelta += bounded(p.flins_hunter_stacks, 0, 0, 3) * 12 - 36
    const ownScroll = set('烬城勇者绘卷'), oldScroll = ownScroll ? p.Nightsoul === true ? 40 : 12 : p.jincheng ? 40 : 0
    const allyScroll = p.jincheng && has('Xilonen') && p.flins_scroll_electro !== false ? s.scroll : 0
    const selfScroll = ownScroll && (state.full || state.scroll) ? 12 : 0
    dmgDelta += Math.max(allyScroll, selfScroll) - oldScroll
    const ordinaryAtk = attr.atk.base * (1 + atkPct / 100) + atkPlus - homa - (colOn ? colAtk : 0) - (s.nicole ? nicShared : 0)
      - (weapon === '薙草之稻光' ? attr.atk.base * engulf(recharge) / 100 : 0)
    if (scarlet) atkPlus += Math.max(0, em - (front && s.ineffa ? ineffaEm : 0) - (s.nilou ? nilouEm : 0)) * (0.52 + 0.28 * state.scarlet) * f
    em += Math.min(cap, Math.max(0, ordinaryAtk) * rate)
    const atk = attr.atk.base * (1 + atkPct / 100) + atkPlus
    if (hit.capture) snapshots.set(hit.capture, atk)
    const baseAtk = hit.snapshot && p.flins_q_snapshot !== false ? snapshots.get(hit.snapshot) ?? atk : atk
    const lunarDelta = (qiong && state.qiong ? 10 : 0) + (nightOn ? 10 : 0) - baseMoon
      - (dawn && !state.dawn ? (p.Moonsign >= 2 ? 60 : 20) : 0)
      - (has('Columbina') && !s.columbinaQ ? (p.Columbina_best ? 49 : 40) : 0)
      - ((p.Ineffa_mid || p.Ineffa_best) && !s.ineffa ? 50 : 0)
      - (!s.ineffaWeapon ? (p.Ineffa_best ? 80 : p.Ineffa_mid ? 40 : 0) : 0)
      - (weapon === '血染荒城' && !state.signature ? 36 + 12 * r : 0)
    const patch = {
      atk: { pct: atkPct, plus: atkPlus }, mastery: { plus: attr.mastery.plus + em - fullEm },
      recharge: { plus: attr.recharge.plus + recharge - calc(attr.recharge) },
      cpct: { plus: attr.cpct.plus + critDelta - (qiong && !state.qiong ? moonCrit : 0) },
      cdmg: { plus: attr.cdmg.plus - (weapon === '血染荒城' && !state.signatureCrit ? 28 + 7 * r : 0)
        - (p.Columbina_best && !state.columbinaC6 ? 80 : 0) },
      kx: attr.kx - (cons >= 2 && p.Moonsign >= 2 && !state.shred ? 25 : 0)
        - (!s.xilonen ? (p.Xilonen_best ? 45 : p.Xilonen_mid || p.Xilonen_low ? 36 : 0) : 0)
        - (!ascended && (p.Nicole_mid || p.Nicole_best) ? 25 : 0),
      enemy: { ignore: attr.enemy.ignore - (p.Nicole_best && !ascended ? 40 : 0) },
      dmg: { plus: attr.dmg.plus + dmgDelta - (!s.xilonenWeapon ? (p.Xilonen_best ? 51.2 : p.Xilonen_mid ? 25.6 : 0) : 0)
        - (!s.nicoleWeapon || !front ? (p.Nicole_best ? 58 : p.Nicole_mid ? 26 : 0) : 0) },
      phy: { plus: attr.phy.plus + phyDelta },
      a: { plus: attr.a.plus - (hit.flower ? 0 : LIMITED_PLUS.Xilonen.plus(ds)) - removePlus },
      e: { plus: attr.e.plus - removePlus,
        dmg: attr.e.dmg + (set('黄金剧团') ? 25 * ((state.troupe ? 1 : 0) - (p.off_field === false ? 0 : 1)) : 0) },
      q: { plus: attr.q.plus - removePlus,
        dmg: attr.q.dmg + (set('绝缘之旗印') ? Math.min(75, recharge * 0.25) - Math.min(75, calc(attr.recharge) * 0.25) : 0) },
      fypct: attr.fypct + Math.min(atk * 0.007, 14) - Math.min(fullAtk * 0.007, 14),
      lunarCharged: attr.lunarCharged + lunarDelta
    }
    const key = JSON.stringify(patch)
    if (!cache.has(key)) cache.set(key, dmg.withAttr(patch))
    const fn = cache.get(key)
    if (hit.kind === 'reaction') return fn.reaction('lunarCharged')
    if (!(hit.pct > 0)) return { dmg: 0, avg: 0 }
    return hit.lunar ? fn.basic(baseAtk * hit.pct / 100, '', 'lunarCharged') : fn(hit.pct, hit.slot)
  }
}

const buildTimeline = (ds, mode = 'rotation') => {
  const { cons, params: p } = ds, queue = [], hits = [], eps = 1e-8
  const rotation = mode === 'rotation', stanceEnd = 10 + 19 / 60
  const switchAt = rotation ? bounded(p.flins_switch, Infinity, 0, 15) : bounded(p.flins_switch, 94 / 60, 91 / 60, 15)
  const delay = bounded(p.flins_action_delay, 0, 0, 0.5), horizon = 15
  const push = (time, kind, extra = {}, priority = 3) => {
    if (Number.isFinite(time) && time >= 0 && time < horizon) queue.push({ time, kind, priority, ...extra })
  }
  let cursor = 19 / 60, nextSpear = 0, qCount = 0, lastSpear = -Infinity
  const normals = (count, dash = false) => {
    for (let i = 0; i < count; i++) {
      const [frames, marks] = normalFrames[i]
      for (const mark of marks) {
        const t = cursor + mark / 60
        if (t < stanceEnd && t < switchAt) push(t, 'hit', { hit: normalPart(ds, i) })
      }
      cursor += (i === count - 1 ? marks.at(-1) : frames) / 60 + delay
    }
    if (dash) cursor += 19 / 60 + delay
  }
  const spear = () => {
    cursor = Math.max(cursor, nextSpear)
    if (cursor >= Math.min(stanceEnd, switchAt)) return
    push(cursor, 'spearCast', {}, 0)
    push(cursor + 23 / 60, 'hit', { hit: { kind: 'spear', slot: 'e', pct: ds.talent.e['北国枪阵伤害'] } })
    lastSpear = cursor; nextSpear = cursor + (cons >= 1 ? 4 : 6); cursor += 28 / 60 + delay
  }
  const short = () => {
    if (cursor >= Math.min(stanceEnd, switchAt) || cursor >= lastSpear + 6 || qCount >= bounded(p.flins_short_q_limit, cons ? 3 : 2, 0, 3)) return
    push(cursor, 'shortCast', { id: `short${qCount++}` }, 0)
    lastSpear = -Infinity; cursor += 53 / 60 + delay
  }
  if (rotation) {
    push(0, 'skillCast', {}, 0); push(19 / 60, 'touch')
    normals(cons >= 1 ? 2 : 1); spear(); short(); normals(4, true)
    if (cons < 1) normals(4, true)
    normals(cons >= 1 ? 3 : 2); spear(); short(); normals(4, true)
    if (cons >= 1) { normals(2); spear(); short(); normals(4) } else normals(5)
  } else push(0, 'burstCast', { id: 'burst' }, 0)

  const custom = Array.isArray(p.lunar_events), has = name => hasTeammate(p, name)
  const seen = new Set()
  const defaultReactions = p.flins_hydro !== false ? Array.from({ length: 7 }, (_, i) => ({ time: 0.3 + i * 2 }))
    .filter(({ time }) => has('Ineffa') && supportState(p, time).ineffa || has('Columbina') && supportState(p, time).columbinaE) : []
  for (const raw of custom ? p.lunar_events : defaultReactions) {
    const event = typeof raw === 'number' ? { time: raw } : raw
    if (event && typeof event.time === 'number' && !seen.has(event.time)) {
      seen.add(event.time); push(event.time, 'reaction', { own: event.own === true }, 4)
    }
  }
  const defaultLunarDamage = has('Ineffa') && p.flins_hydro !== false
    ? [2.3, 4.3, 6.3, 8.3, 10.3, 12.3].filter(time => supportState(p, time).ineffa) : []
  for (const t of Array.isArray(p.lunar_damage_events) ? p.lunar_damage_events : defaultLunarDamage) push(t, 'lunarDamage')
  // 雷云：菲林斯站场轴内默认 5 次雷云反应月感电
  if (rotation && p.flins_hydro !== false) {
    const cloudHits = Math.floor(bounded(p.flins_cloud_hits, 5, 0, 8))
    for (let i = 0; i < cloudHits; i++) if (0.3 + i * 2 < switchAt) push(0.3 + i * 2, 'cloud')
  }
  let now = 0, shredUntil = 0, c2Until = 0, qiongUntil = 0, nightUntil = 0, scrollUntil = 0
  let signatureUntil = 0, signatureCritUntil = 0, burstUntil = 0, skillUntil = 0, windUntil = 0, gildedUntil = 0
  let scarlet = 0, scarletUntil = 0, staff = 0, staffUntil = 0, jade = 0, jadeUntil = 0, jadeReady = 0
  let vortex = 0, vortexUntil = 0, vortexReady = 0, calamityStart = -Infinity, calamityUntil = 0
  let colUntil = has('Columbina') ? bounded(p.columbina_c2_remaining, 6, 0, 8) : 0
  let colC6Until = has('Columbina') ? bounded(p.columbina_c6_remaining, p.columbina_q !== false ? 6 : 0, 0, 8) : 0
  let gravity = 0, gravityUntil = 0, flowers = Math.floor(bounded(p.xilonen_hits, 6, 0, 6))
  const nicoleLimit = typeof LIMITED_PLUS.Nicole.limit === 'function' ? LIMITED_PLUS.Nicole.limit(ds) : LIMITED_PLUS.Nicole.limit
  let nicoleHits = Math.floor(bounded(p.nicole_hits, nicoleLimit, 0, nicoleLimit))
  const nicolePlusStart = nicoleAscendAt(p)
  const nicolePlusEnd = bounded(p.nicole_plus_remaining, nicolePlusStart + 20, 0, 40)
  let aojiLeft = Math.floor(bounded(p.nicole_q_hits, 4, 0, 4))
  let aojiReady = bounded(p.nicole_q_ready, 0, 0, 3), heyiReady = bounded(p.nicole_c1_ready, 0, 0, 6)
  const onAttack = () => {
    if (!front() || !has('Nicole') || p.nicole_aoji === false) return
    const at = now + bounded(p.nicole_aoji_delay, 0, 0, 1)
    if (p.nicole_q !== false && now < bounded(p.nicole_q_remaining, 18, 0, 20) && aojiLeft > 0 && now + eps >= aojiReady) {
      push(at, 'hit', { hit: { kind: 'aoji', pct: p.Nicole_best ? 212.4 : 180, coordinated: true } })
      aojiLeft--; aojiReady = now + 3
    }
    if ((p.Nicole_mid || p.Nicole_best) && now + eps >= heyiReady) {
      push(at, 'hit', { hit: { kind: 'heyi', pct: 600, coordinated: true } })
      heyiReady = now + 6
    }
  }
  let normalIcd = -Infinity, normalCount = 0
  let cloudUntil = p.flins_cloud !== false && p.flins_hydro !== false ? 5.5 : 0
  const front = () => now < switchAt
  const activateGravity = () => {
    if (has('Columbina') && supportState(p, now).columbinaE) gravityUntil = Math.min(now + 2, bounded(p.columbina_e_remaining, 23, 0, 25))
  }
  const reaction = own => {
    cloudUntil = now + 5.5; activateGravity()
    if (front()) qiongUntil = now + 4
    if (own) { signatureCritUntil = now + 6; windUntil = now + 10; scrollUntil = now + 15; if (now >= gildedUntil) gildedUntil = now + 8 }
    if (has('Columbina') && supportState(p, now).columbinaQ) colC6Until = now + 8
  }
  const state = () => ({ time: now, front: front(), qiong: now < qiongUntil, night: now < nightUntil, scroll: now < scrollUntil,
    dawn: !front() || now + bounded(p.flins_entry_age, 0, 0, 20) < 3,
    troupe: !front() || now + bounded(p.flins_entry_age, 0, 0, 20) < 2,
    shred: now < shredUntil, signature: now < signatureUntil, signatureCrit: now < signatureCritUntil,
    burst: now < burstUntil, skill: now < skillUntil, wind: now < windUntil, gilded: now < gildedUntil,
    scarlet: now < scarletUntil ? scarlet : 0, staff: now + eps < staffUntil ? staff : 0,
    jade: now < jadeUntil ? jade : 0, vortex: now < vortexUntil ? vortex : 0,
    calamity: now < calamityUntil ? Math.min(6, Math.max(0, Math.floor(now - calamityStart + eps))) : 0,
    columbinaC2: now < colUntil, columbinaC6: now < colC6Until })
  const onHit = () => {
    nightUntil = now + 8
    if (front() && now + eps >= jadeReady) { jade = Math.min(7, (now < jadeUntil ? jade : 0) + 1); jadeUntil = now + 6; jadeReady = now + 0.3 }
    if (front() && now + eps >= vortexReady) { vortex = Math.min(5, (now < vortexUntil ? vortex : 0) + 1); vortexUntil = now + 8; vortexReady = now + 0.3 }
  }
  while (queue.length) {
    queue.sort((a, b) => a.time - b.time || a.priority - b.priority)
    const due = now + Math.max(0, 60 - gravity) / (10 * (p.Columbina_mid || p.Columbina_best ? 1.34 : 1))
    const interference = has('Columbina') && due <= gravityUntil + eps && due < queue[0].time
    const event = interference ? { time: due, kind: 'interference' } : queue.shift()
    gravity += Math.max(0, Math.min(event.time, gravityUntil) - now) * (10 * (p.Columbina_mid || p.Columbina_best ? 1.34 : 1))
    now = event.time
    if (event.kind === 'interference') { gravity = 0; colUntil = now + 8 }
    else if (event.kind === 'reaction') reaction(event.own)
    else if (event.kind === 'lunarDamage') activateGravity()
    else if (event.kind === 'cloud') hits.push({ kind: 'reaction', state: state() })
    else if (event.kind === 'skillCast' || event.kind === 'spearCast') {
      skillUntil = now + 10
      if (now >= calamityUntil || p.flins_calamity_reset === true) calamityStart = now
      calamityUntil = now + 20
      if (event.kind === 'spearCast' && cons >= 2) c2Until = now + 6
    } else if (event.kind === 'shortCast' || event.kind === 'burstCast') {
      signatureUntil = now + 3.5; burstUntil = now + 12
      const extra = p.Moonsign >= 2 && p.flins_cloud !== false && p.flins_hydro !== false && now < cloudUntil
      if (event.kind === 'shortCast') {
        push(now + 44 / 60, 'hit', { hit: { ...lunarPart(ds, '雷霆交响伤害', 'short'), capture: event.id } })
        if (extra) push(now + 62 / 60, 'hit', { hit: { ...lunarPart(ds, '雷霆交响额外伤害', 'shortExtra'), snapshot: event.id } })
      } else {
        push(now + 93 / 60, 'hit', { hit: { kind: 'burstInitial', slot: 'q', pct: ds.talent.q['技能初始伤害'], capture: event.id } })
        for (let i = 0; i < (extra ? 4 : 2); i++) push(now + (110 + i * 9) / 60, 'hit', { hit: { ...lunarPart(ds, '中间段月感电伤害', 'burstMid'), snapshot: event.id } })
        push(now + 164 / 60, 'hit', { hit: { ...lunarPart(ds, '最终段月感电伤害', 'burstFinal'), snapshot: event.id } })
      }
    } else if (event.kind === 'touch') onHit()
    else if (event.kind === 'hit') {
      const hit = event.hit
      if ((hit.slot === 'a' || hit.slot === 'e') && !front()) continue
      const flower = hit.slot === 'a' && p.Xilonen_best && flowers > 0 && supportState(p, now).xilonenPlus
      const nicole = ['a', 'e', 'q'].includes(hit.slot) && p.Nicole_best && nicoleHits > 0
        && nicolePlusStart < bounded(p.nicole_remaining, 18, 0, 20) && now >= nicolePlusStart && now < nicolePlusEnd
      if (flower) flowers--
      if (nicole) nicoleHits--
      hits.push({ ...hit, flower: !!flower, nicole: !!nicole, state: state() })
      onHit()
      if (!hit.coordinated) onAttack()
      if (front() && cons >= 2 && p.Moonsign >= 2) shredUntil = now + 7
      if (hit.lunar) activateGravity()
      if (hit.slot === 'e') {
        scarlet = Math.min(3, (now < scarletUntil ? scarlet : 0) + 1); scarletUntil = now + 10
        staff = Math.min(3, (now + eps < staffUntil ? staff : 0) + 1); staffUntil = now + 6
      }
      if (hit.slot === 'a' && cons >= 2 && now < c2Until) {
        c2Until = 0
        push(now + bounded(p.flins_c2_delay, 20 / 60, 0, 1), 'hit', { hit: { kind: 'c2', lunar: true, pct: 50 } })
      }
      if (!custom && p.flins_hydro !== false) {
        if (hit.slot === 'a') {
          if (now >= normalIcd || ++normalCount >= 3) { reaction(true); normalIcd = now + 2.5; normalCount = 0 }
        } else if (hit.slot === 'e' || hit.slot === 'q') reaction(true)
      }
    }
  }
  return hits
}

const totalDamage = mode => (ds, dmg) => {
  const hitCalc = createHitCalc(ds, dmg)
  return sumHits(buildTimeline(ds, mode).map(hit => hitCalc(hit, hit.state)))
}
const singleDamage = kind => (ds, dmg) => {
  const hitCalc = createHitCalc(ds, dmg), front = ds.params.off_field !== true
  const state = { full: true, time: 0, front, qiong: front, night: true, dawn: !front, troupe: !front,
    shred: true, signature: true, signatureCrit: true, burst: true, skill: true, wind: true, gilded: true,
    scarlet: ds.cons >= 1 ? 3 : 2, staff: ds.cons >= 1 ? 3 : 1, jade: 7, vortex: 5, calamity: 6,
    columbinaC2: true, columbinaC6: ds.params.columbina_q !== false }
  const extra = ds.params.Moonsign >= 2 && ds.params.flins_cloud !== false && ds.params.flins_hydro !== false
  let parts = []
  if (kind === 'reaction') parts = [{ kind }]
  if (kind === 'spear') parts = [{ kind, slot: 'e', pct: ds.talent.e['北国枪阵伤害'] }]
  if (kind === 'normals') {
    parts = normalFrames.flatMap(([, marks], i) => marks.map(() => normalPart(ds, i)))
    if (ds.cons >= 2) parts.push({ kind: 'c2', lunar: true, pct: 50 })
  }
  if (kind === 'c2' && ds.cons >= 2) parts = [{ kind, lunar: true, pct: 50 }]
  if (kind === 'short') parts = [lunarPart(ds, '雷霆交响伤害', 'short'), ...(extra ? [lunarPart(ds, '雷霆交响额外伤害', 'shortExtra')] : [])]
  if (kind === 'burst') parts = [{ kind: 'burstInitial', slot: 'q', pct: ds.talent.q['技能初始伤害'] },
    ...Array.from({ length: extra ? 4 : 2 }, () => lunarPart(ds, '中间段月感电伤害', 'burstMid')), lunarPart(ds, '最终段月感电伤害', 'burstFinal')]
  return sumHits(parts.map((hit, i) => hitCalc({ ...hit, flower: hit.slot === 'a' && i < 6,
    nicole: ['a', 'e', 'q'].includes(hit.slot) }, state)))
}

export const details = applyStandardTeam([
  {
    title: '触发特效后攻击力',
    dmg: ({ attr, calc }) => ({ avg: calc(attr.atk) })
  }, {
    title: '单人月感电伤害',
    dmg: singleDamage('reaction')
  }, {
    title: '「北国枪阵」伤害',
    dmg: singleDamage('spear')
  }, {
    title: '「幽焰显迹」一轮普攻总伤',
    dmg: singleDamage('normals')
  }, {
    title: '「旧仪·夜客致访」释放总伤',
    dmg: singleDamage('burst')
  }, {
    title: '小Q「雷霆交响」月感电总伤',
    dmg: singleDamage('short')
  }, {
    check: ({ cons }) => cons >= 2,
    title: '2命额外月感电伤害',
    dmg: singleDamage('c2')
  }, {
    title: '伪单人站场总伤',
    params: { flins_total: true },
    dmg: totalDamage('rotation')
  },
  teamDetail(mainCharName, team_B, artifact_B, '小Q月感电', singleDamage('short'), sideParams),
  teamDetail(mainCharName, team_B, artifact_B, '站场总伤', totalDamage('rotation'), { ...sideParams, flins_total: true }),
  teamDetail(mainCharName, team, artifact_normal, '小Q月感电', singleDamage('short'), mainParams),
  teamDetail(mainCharName, team, artifact_normal, '站场总伤', totalDamage('rotation'), { ...mainParams, flins_total: true }),
  {
    title: '当前圣遗物套装',
    dmg: ({ artis }) => ({ avg: artis, type: 'text' })
  }
])

export const defDmgIdx = 5
export const consDmgKey = '伪单人站场总伤'
export const mainAttr = 'atk,cpct,cdmg,mastery'
export const defParams = { Moonsign: 2, flins_hydro: true, flins_cloud: true }

export const buffs = [
  ...TeamBuff,
  {
    check: ({ params }) => params.Columbina_mid || params.Columbina_best,
    title: '哥伦比娅buff：只保留满辉期间的前台攻击',
    sort: 3,
    data: {
      mastery: -210, defPlus: -600,
      atkPlus: ({ params }) => params.Moonsign >= 2 ? 0 : -600
    }
  }, {
    check: ({ weapon }) => ['峡湾长歌', '血染荒城', '圣祭者的辉杖', '香韵奏者', '柔灯挽歌', '支离轮光', '贯月矢', '赤月之形', '黑岩刺枪', '千岩长枪', '戍望谣歌'].includes(weapon?.name),
    title: '菲林斯装备：按实际佩戴装备校正生效buff',
    sort: 3,
    data: {
      mastery: ({ weapon, refine, params }) => weapon.name === '峡湾长歌' && (params.flins_elements || 2) < 3 ? -120 * (1 + refine / 4) : 0,
      lunarCharged: ({ weapon, refine }) => weapon.name === '血染荒城' ? 3 * refine : weapon.name === '支离轮光' ? -40 * (1 + refine / 4) : 0,
      recharge: ({ weapon, refine }) => weapon.name === '圣祭者的辉杖' ? -18 * (1 + refine / 4) : 0,
      atkPct: ({ weapon, refine }) => weapon.name === '香韵奏者' ? -44 * (1 + refine / 4)
        : weapon.name === '贯月矢' ? -16 * (1 + refine / 4) : weapon.name === '黑岩刺枪' ? -36 * (1 + refine / 4)
          : weapon.name === '千岩长枪' ? -4 * (7 + refine) : weapon.name === '戍望谣歌' ? -20 * (1 + refine / 4) : 0,
      cpct: ({ weapon, refine }) => weapon.name === '千岩长枪' ? -4 * (3 + refine) : 0,
      dmg: ({ weapon, refine }) => weapon.name === '柔灯挽歌' ? -(36 + 10 * refine) : weapon.name === '赤月之形' ? -(36 + 12 * refine) : 0
    }
  }, {
    check: ({ weapon }) => weapon?.name === '赤沙之杖',
    title: '「赤沙之杖」：按对应层数计算，伊涅芙、圣显和菲林斯本人攻击转精通不再二次转化',
    sort: 7,
    data: {
      atkPlus: ({ params, refine }) => -1.36 * (1 + refine / 4) * ((params.Ineffa_best ? 180 : params.Ineffa_mid ? 150 : params.Ineffa_low ? 120 : 0)
        + (params.Nilou_best ? 320 : params.Nilou_mid ? 130 : 0))
    }
  }, {
    title: '「月兆祝赐·旧世潜藏」：月感电反应基础伤害提升[fypct]%',
    sort: 11,
    data: {
      fypct: ({ attr, calc }) => Math.min((calc(attr.atk) / 100 * 0.7), 14)
    }
  }, {
    title: '天赋「寒冬的交响」：满辉月感电伤害提升[lunarCharged]%',
    data: {
      lunarCharged: ({ params }) => params.Moonsign >= 2 ? 20 : 0
    }
  }, {
    title: '天赋「幽焰的呢喃」：基于攻击转化精通[mastery]',
    sort: 10,
    data: {
      mastery: ({ attr, calc, cons, weapon, refine, params }) => {
        let atk = calc(attr.atk) - convertedTeamAtk(params)
        if (weapon?.name === '赤沙之杖') atk -= 1.36 * (1 + refine / 4) * (calc(attr.mastery)
          - (params.Ineffa_best ? 180 : params.Ineffa_mid ? 150 : params.Ineffa_low ? 120 : 0)
          - (params.Nilou_best ? 320 : params.Nilou_mid ? 130 : 0))
        if (weapon?.name === '护摩之杖') atk -= calc(attr.hp) * (0.008 + 0.002 * refine)
        if (weapon?.name === '薙草之稻光') atk -= attr.atk.base * Math.min((calc(attr.recharge) - 100) * (28 + 7 * refine) / 100, 80 + 10 * refine) / 100
        return Math.min(Math.max(0, atk) * (cons >= 4 ? 0.1 : 0.08), cons >= 4 ? 220 : 160)
      }
    }
  }, {
    title: '2命「渡越魍魉之墙」：满辉时，菲林斯雷元素攻击命中敌人后，该敌人的雷元素抗性降低25%',
    cons: 2,
    data: {
      kx: ({ params }) => params.Moonsign >= 2 ? 25 : 0
    }
  }, {
    title: '4命「荒山嘶啭之夜」：菲林斯攻击力提升20%',
    cons: 4,
    data: {
      atkPct: 20
    }
  }, {
    title: '6命「歌与亡者之舞」：菲林斯造成的月感电反应伤害擢升35%，满辉全队额外擢升10%',
    cons: 6,
    data: {
      elevated: ({ params }) => params.Moonsign >= 2 ? 45 : 35
    }
  }
]
