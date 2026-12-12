import { TeamBuff, LIMITED_PLUS } from '../teambuffs.js'
import { teamDetail, withStdTeam, bounded, addHit } from '../util.js'
import { Config } from '#lolomi'

const mainCharName = '玛薇卡'

const team = ['茜特菈莉', '希诺宁', '尼可']
const artifact_normal = ['千岩', '烬城', '天美']

const team_B = ['茜特菈莉', '希诺宁', '班尼特']
const artifact_B = ['千岩', '烬城', '宗室']

const config = Config.getConfig('user', 'config')
const teamParams = { q: true, pyro_two: true, Xilonen_pyro: true }
const applyStandardTeam = withStdTeam(mainCharName, team, artifact_normal, config, teamParams)

/*
 * 默认常规手法计算伤害，不考虑双玛头等特殊手法
 * 玛薇卡E → 希诺宁EN2Q → 尼可EQ/班EQ → 茜EQ → 等0.6秒 → 玛薇卡Q + 4重击跳 + 4重击 + 终结重击
 * 
 * 重击标准3次/2.5秒ICD，终结重击共用ICD；跳跃不命中、不重置ICD。
 * Q独立1U火；普通火环每2秒独立1U，骑车后停止。六命灼象500%为E伤、无附着，不抢融化
 * 默认Q后4圈跳一下再转，拉开第4/5圈的挂火间隔；是否融化仍取决于挂冰相位，不指定必融
 * 
 * params：mavuika_fs（战意值，默认200，可调100~200）
 * mavuika_cycle（重击循环秒数，默认0.75）
 * mavuika_first（首重距Q秒数，默认0.75）
 * mavuika_jump（第4次重击后跳跃一次拉开挂火间隔，默认true）
 * mavuika_jump_delay（跳跃秒数，默认0.5）
 * mavuika_finish（收尾打驰轮车终结重击，默认true）
 * mavuika_hitlag（强化终结重击延长秒数，默认0）
 * mavuika_setup_wait（茜特菈莉Q后切玛薇卡等待秒数，默认0.6）
 * mavuika_cryo_offset（茜特菈莉风暴首跳偏移秒数，默认0）；
 * mavuika_skull_delay（茜特菈莉宿灵延迟1.45~1.95秒，默认1.7）；
 * mavuika_citlali_ns（茜特菈莉起始夜魂，默认0）
 * 参考依据：
 * https://keqingmains.com/q/mavuika-quickguide/ （单冰C4J C4、黑曜末秒、C6无附着）
 * https://keqingmains.com/q/citlali-quickguide/ （风暴ICD、夜魂与命座）
 * https://meropide.com/chs/characters/玛薇卡/ （C6首次约23帧、Q前耗夜魂、黑曜）
 * https://meropide.com/chs/characters/尼可/ （造影归属、无标签/无附着、升变）
 * https://news.17173.com/content/07082025/160003109.shtml （米游社转载：Q+1458融化手法）
 * https://github.com/genshinsim/gcsim/tree/main/internal/characters/mavuika
 */
const eps = 1e-7
const has = (p, name) => !!(p[`${name}_low`] || p[`${name}_mid`] || p[`${name}_best`])
const fightingSpirit = p => bounded(p.mavuika_fs, 200, 100, 200)
const order = (a, b) => a.time - b.time || (a.priority || 0) - (b.priority || 0)
const standardICD = () => {
  let reset = -Infinity, count = 0
  return time => {
    if (time >= reset + 2.5 - eps) { reset = time; count = 0 }
    return count++ % 3 === 0
  }
}
// 火冰强弱消耗分别为2/0.5，岩结晶消耗0.5；反应耗尽不把溢出的触发元素直接留底
const auraLedger = () => {
  let element = '', gauge = 0, rate = 0, previous = -20
  return (time, incoming, units = 1) => {
    gauge = Math.max(0, gauge - rate * Math.max(0, time - previous)); previous = time
    if (!incoming || !units) return false
    if (incoming === 'geo') {
      if (gauge <= eps) return false
      const result = `crystallize-${element}`
      gauge = Math.max(0, gauge - 0.5 * units)
      return result
    }
    if (gauge <= eps || incoming === element) {
      if (gauge <= eps || units * 0.8 > gauge) rate = units * 0.8 / (2.5 * units + 7)
      gauge = Math.max(gauge, units * 0.8); element = incoming
      return false
    }
    gauge = Math.max(0, gauge - units * (incoming === 'pyro' ? 2 : 0.5))
    return 'melt'
  }
}

const rotationEvents = ({ cons, params: p = {} }) => {
  const qCast = -106 / 60, enter = qCast - 0.1
  const burstEnd = 7 + bounded(p.mavuika_hitlag, 0, 0, 1)
  const cycle = bounded(p.mavuika_cycle, 45 / 60, 0.7, 1.5)
  const jump = p.mavuika_jump ?? true, finish = p.mavuika_finish ?? true
  const wait = has(p, 'Citlali') ? bounded(p.mavuika_setup_wait, 0.6, 0, 1.5) : 0
  const events = [], add = (time, kind, extra = {}) => events.push({ time, kind, ...extra })
  const setup = (time, extra, kind = 'setup') => add(time - wait, kind, extra)
  add(0, 'own', { slot: 'q', key: '技能伤害', element: 'pyro' })
  let t = bounded(p.mavuika_first, (116 - 106 + 35) / 60, 0.5, 2), circles = 0, last = 0
  while (t < burstEnd - eps) {
    add(t, 'own', { slot: 'a2', key: '驰轮车重击循环伤害', element: 'pyro', circle: ++circles })
    last = t; t += cycle
    if (jump && circles === 4) t += bounded(p.mavuika_jump_delay, 0.5, 0, 2)
  }
  const end = finish ? last + 45 / 60 : last
  if (finish) add(end, 'own', { slot: 'a2', key: '驰轮车重击终结伤害', element: 'pyro', final: true })
  if (cons >= 6) for (let time = qCast + 23 / 60; time <= end + eps; time += 3) add(time, 'own', { slot: 'e', pct: 500, c6: true })
  const setupE = has(p, 'Citlali') ? -10.5 - wait : qCast - 0.5
  add(setupE, 'setup', { owner: 'Mavuika', element: 'pyro', front: true })
  for (let time = setupE + 2; time < qCast; time += 2) add(time, 'setup', { owner: 'Mavuika', element: 'pyro' })
  if (has(p, 'Xilonen')) {
    setup(-9.6, { owner: 'Xilonen', element: 'geo', front: true, openX: true })
    setup(-9.05, { owner: 'Xilonen', element: 'geo', front: true })
    setup(-8.7, { owner: 'Xilonen', front: true, activateX: true })
    setup(-8, { owner: 'Xilonen', element: 'geo', units: 2, front: true })
  }
  if (has(p, 'Nicole')) {
    setup(-6.7, { owner: 'Nicole', element: 'pyro', front: true, openN: true })
    setup(-5.9, { owner: 'Nicole', element: 'pyro', front: true, openNQ: true })
  }
  if (has(p, 'Bennett')) {
    setup(-6.2, { owner: 'Bennett', element: 'pyro', units: 2, front: true })
    setup(-5.5, { owner: 'Bennett', element: 'pyro', units: 2, front: true, openB: true })
  }
  if (has(p, 'Citlali')) {
    setup(-4.1, { owner: 'Citlali', element: 'cryo', front: true, openC: true })
    setup(-1.65, { owner: 'Citlali', element: 'cryo', units: 2, citGain: 24, front: -1.65 - wait < enter })
    setup(-1.65 + bounded(p.mavuika_skull_delay, 1.7, 1.45, 1.95), { owner: 'Citlali', element: 'cryo', citGain: 3 }, 'ice')
  }
  for (let i = 1; setupE + i / 10 <= end + eps; i++) add(setupE + i / 10, 'tick', { priority: -1 })
  return { events: events.sort(order), enter, qCast, burstEnd, end, circles, jump, finish, wait, fs: fightingSpirit(p) }
}

const rotationTrace = ds => {
  const { cons, params: p = {} } = ds, axis = rotationEvents(ds), queue = [...axis.events], hits = []
  const apply = auraLedger(), bikeICD = standardICD(), nicole = has(p, 'Nicole')
  let citAt = -Infinity, ns = bounded(p.mavuika_citlali_ns, 0, 0, 100), stacks = 0, storm = false, stormId = 0
  let iceReady = -Infinity, c4Ready = -Infinity, stars = 0, starReady = -Infinity, shredUntil = -Infinity
  let guide = 0, flowers = 0, xAt = -Infinity, xUntil = -Infinity, scrollAt = -Infinity, tenacityAt = -Infinity
  let nAt = -Infinity, nqAt = -Infinity, bAt = -Infinity, nqLeft = 0, nqReady = -Infinity, c1Ready = -Infinity
  let burstReady = -Infinity, a1Until = -Infinity, c1Until = -Infinity
  const add = ev => { if (ev.time <= axis.end + eps) { queue.push(ev); queue.sort(order) } }
  const gain = amount => { ns = Math.min(100, ns + amount) }
  const activateStorm = time => {
    if (!storm && time < citAt + 20 && (p.Citlali_best || ns >= 50)) {
      storm = true
      add({ time: time + 59 / 60 + bounded(p.mavuika_cryo_offset, 0, -0.5, 0.5), kind: 'storm', owner: 'Citlali', token: ++stormId })
    }
  }
  const nightBurst = time => {
    a1Until = time + 10
    if (has(p, 'Citlali')) { gain(4); activateStorm(time) }
  }
  while (queue.length) {
    const ev = queue.shift(), t = ev.time
    if (ev.kind === 'tick') {
      if (storm) {
        const spent = Math.min(ns, 0.8); ns -= spent
        if (spent > 0) c1Until = t + 8
        if (p.Citlali_best) stacks = Math.min(40, stacks + spent)
        else if (ns <= eps) { storm = false; stormId++ }
      }
      if (t < 0 || t >= axis.burstEnd) c1Until = t + 8
      continue
    }
    if (ev.openX) { xAt = t; flowers = p.Xilonen_best ? 6 : 0 }
    if (ev.activateX) { xUntil = t + 15; nightBurst(t) }
    if (ev.openB) bAt = t
    if (ev.openN) { nAt = t; guide = p.Nicole_best ? 8 : 0 }
    if (ev.openC) {
      citAt = t; stars = p.Citlali_mid || p.Citlali_best ? 10 : 0
      if (p.Citlali_best) { stacks = Math.min(40, ns); ns = 0 }
      gain(24); activateStorm(t)
    }
    if (ev.citGain) { gain(ev.citGain); activateStorm(t) }
    if (ev.kind === 'storm') {
      if (!storm || ev.token !== stormId) continue
      ev.element = t >= iceReady - eps ? 'cryo' : ''
      if (ev.element) iceReady = t + 1.5
      tenacityAt = t
      add({ time: t + 59 / 60, kind: 'storm', owner: 'Citlali', token: stormId })
      if (p.Citlali_best && t >= c4Ready - eps) {
        c4Ready = t + 8
        add({ time: t + 57 / 60, kind: 'ice', owner: 'Citlali', element: 'cryo', citGain: 16 })
      }
    }
    if (ev.openC) tenacityAt = t
    const own = ev.kind === 'own' || ev.kind === 'mirror', tagged = !!ev.slot
    const front = own || ev.front || (ev.owner === 'Citlali' && t >= citAt && t < axis.enter)
    const application = ev.slot === 'a2' ? bikeICD(t) : !!ev.element
    const reaction = apply(t, application ? ev.element : '', ev.units ?? 1)
    if (own) {
      const star = tagged && stars > 0, lead = tagged && guide > 0 && t < nAt + 20
      const flower = ev.slot === 'a2' && flowers > 0 && t < xAt + 15
      hits.push({ ...ev, reaction: reaction || false, star, guide: lead, flower,
        upgraded: p.Nicole_best || t >= axis.enter + 3, xActive: t < xUntil, xWeapon: t < xUntil,
        shred: t < shredUntil, scroll: (t < scrollAt + 20 ? 12 : 0) + (t < scrollAt + 15 ? 28 : 0),
        tenacity: t < tenacityAt + 3, bennett: t < bAt + 14, noblesse: t < bAt + 12,
        citBonus: stacks * 1.5, a1: t < a1Until, c1: t < c1Until,
        boosted: t >= 0 && t < axis.burstEnd,
        codex: t < 6 || t >= axis.burstEnd + 0.1 })
      if (star) stars--
      if (lead) guide--
      if (flower) flowers--
    } else if (front && ev.owner !== 'Citlali' && stars > 0) stars--
    if (t < citAt + 20 && reaction === 'melt') {
      shredUntil = t + 12
      if (t >= starReady - eps) {
        starReady = t + 8; gain(16)
        if (p.Citlali_mid || p.Citlali_best) stars += 3
        activateStorm(t)
      }
    }
    if (ev.owner === 'Xilonen' && reaction === 'crystallize-pyro') scrollAt = t
    if (t >= burstReady - eps) {
      burstReady = t + (has(p, 'Xilonen') && has(p, 'Citlali') ? 6 : 18)
      nightBurst(t)
    }
    if (nicole && ev.kind !== 'mirror' && front) {
      const emit = pct => { if (own) add({ time: t, priority: 1, kind: 'mirror', pct }) }
      if (nqLeft > 0 && t < nqAt + 20 && t >= nqReady - eps) { emit(p.Nicole_best ? 212.4 : 180); nqLeft--; nqReady = t + 3 }
      if ((p.Nicole_mid || p.Nicole_best) && t >= c1Ready - eps) { emit(600); c1Ready = t + 6 }
    }
    if (ev.openNQ) { nqAt = t; nqLeft = 4 }
  }
  return { ...axis, hits }
}

const rotationDamage = (ds, dmg, onlyQ = false) => {
  const { attr, calc, cons, params: p = {}, artis = {}, talent } = ds
  const trace = rotationTrace(ds), total = { dmg: 0, avg: 0 }, atk = calc(attr.atk)
  const star = LIMITED_PLUS.Citlali.plus(ds), guide = LIMITED_PLUS.Nicole.plus(ds), flower = LIMITED_PLUS.Xilonen.plus(ds)
  const teamArtifact = (key, name) => p[key] && !(artis[name] >= 4)
  for (const h of trace.hits) {
    if (onlyQ && h.slot !== 'q') continue
    let attackDelta = 0, damageDelta = 0, resistanceDelta = 0
    if (!h.a1) attackDelta -= attr.atk.base * 0.3
    if (cons >= 1 && !h.c1) attackDelta -= attr.atk.base * 0.4
    if (has(p, 'Nicole') && !h.upgraded) { attackDelta -= 300; if (p.Nicole_mid) resistanceDelta -= 25 }
    if (has(p, 'Xilonen') && !h.xActive) {
      resistanceDelta -= p.Xilonen_best ? 45 : 36
      if (p.Xilonen_mid || p.Xilonen_best) attackDelta -= attr.atk.base * 0.45
    }
    if (!h.xWeapon) damageDelta -= p.Xilonen_best ? 51.2 : p.Xilonen_mid ? 25.6 : 0
    if (has(p, 'Citlali') && !h.shred) resistanceDelta -= p.Citlali_mid || p.Citlali_best ? 40 : 20
    if (p.Citlali_best) damageDelta += h.citBonus - 60
    if (teamArtifact('jincheng', '烬城勇者绘卷')) damageDelta += h.scroll - 40
    if (teamArtifact('qianyan', '千岩牢固') && !h.tenacity) attackDelta -= attr.atk.base * 0.2
    if (teamArtifact('zongshi', '昔日宗室之仪') && !h.noblesse) attackDelta -= attr.atk.base * 0.2
    if (has(p, 'Bennett') && !h.bennett) {
      attackDelta -= 1.39 * (p.Bennett_best ? 865.2 : p.Bennett_mid ? 756.2 : 645.2)
      damageDelta -= 15
    }
    const publicBonus = p.q ? (p.jiyangezi ?? trace.fs * 0.2) + (cons >= 4 ? 10 : 0) : 0
    const actualBonus = h.time < 0 ? 0 : cons >= 4 ? trace.fs * 0.2 + 10 : trace.fs * 0.2 * Math.max(0, 1 - Math.floor(h.time + eps) / 20)
    damageDelta += actualBonus - publicBonus
    const patch = { atk: { plus: attr.atk.plus + attackDelta }, dmg: { plus: attr.dmg.plus + damageDelta },
      kx: attr.kx + resistanceDelta, cpct: { plus: attr.cpct.plus - (artis['黑曜秘典'] >= 4 && !h.codex ? 40 : 0) } }
    if (h.slot) {
      const qKey = h.slot === 'q' ? '坠日斩伤害提升' : h.slot === 'a2' ? '驰轮车重击伤害提升' : null
      const qFactor = qKey ? trace.fs * talent.q[qKey] / 100 : 0
      const c2Factor = cons >= 2 ? (h.slot === 'q' ? 1.2 : h.slot === 'a2' ? 0.9 : 0) : 0
      patch[h.slot] = { plus: attr[h.slot].plus - (h.star ? 0 : star) - (h.guide ? 0 : guide)
        - (h.slot === 'a2' && !h.flower ? flower : 0)
        + (atk + attackDelta) * ((h.boosted ? qFactor : 0) + c2Factor) - atk * ((p.q ? qFactor : 0) + c2Factor) }
    }
    const pct = h.pct ?? talent[h.slot === 'q' ? 'q' : 'e'][h.key]
    const ret = dmg.withAttr(patch)(pct, h.slot ? `${h.slot},nightsoul` : false, h.reaction)
    if (onlyQ) return ret
    addHit(total, ret)
  }
  return total
}
const reactionSummary = ds => {
  const trace = rotationTrace(ds), cycles = trace.hits.filter(h => h.circle)
  const melt = cycles.filter(h => h.reaction === 'melt').map(h => h.circle)
  const q = trace.hits.find(h => h.slot === 'q'), final = trace.hits.find(h => h.final)
  return { avg: `战意${trace.fs}｜Q${q.reaction ? '融化' : '直伤'}；${cycles.length}圈${melt.length}融${cycles.length - melt.length}直（${melt.join('/') || '无'}）${final ? `；收尾${final.reaction ? '融' : '直'}${final.boosted ? '' : '·强化外'}` : ''}；灼象${trace.hits.filter(h => h.c6).length}/造影${trace.hits.filter(h => h.kind === 'mirror').length}`, type: 'text' }
}
const teamRow = (members, artifacts, suffix, fn) => teamDetail(mainCharName, members, artifacts, suffix, fn, teamParams)

export const details = applyStandardTeam([
  {
    title: '触发特效后攻击力',
    dmg: ({ attr, calc }) => ({ avg: calc(attr.atk) })
  }, {
    title: ({ cons }) => `「焚曜之环」${cons >= 6 ? '+六命协同' : ''}伤害`,
    params: { mavuika_ring: true },
    dmg: ({ talent, cons }, dmg) => {
      const ring = dmg(talent.e['焚曜之环伤害'], 'e,nightsoul')
      if (cons >= 6) {
        const extra = dmg(200, 'e,nightsoul')
        ring.dmg += extra.dmg
        ring.avg += extra.avg
      }
      return ring
    }
  }, {
    title: '满战意「坠日斩」伤害',
    params: { q: true },
    dmg: ({ talent }, dmg) => dmg(talent.q['技能伤害'], 'q,nightsoul')
  }, {
    title: '满战意「坠日斩」融化伤害',
    params: { q: true },
    dmg: ({ talent }, dmg) => dmg(talent.q['技能伤害'], 'q,nightsoul', 'melt')
  }, {
    title: '满战意驰轮车重击伤害',
    params: { q: true },
    dmg: ({ talent }, dmg) => dmg(talent.e['驰轮车重击循环伤害'], 'a2,nightsoul')
  }, {
    title: '满战意驰轮车重击伤害',
    params: { q: true },
    dmg: ({ talent }, dmg) => dmg(talent.e['驰轮车重击循环伤害'], 'a2,nightsoul', 'melt')
  }, {
    title: '单人满战意站场总伤',
    params: { q: true, mavuika_jump: false },
    dmg: rotationDamage
  },
  teamRow(team_B, artifact_B, '「坠日斩」融化', ({ talent }, dmg) => dmg(talent.q['技能伤害'], 'q,nightsoul', 'melt')),
  teamRow(team_B, artifact_B, '重击融化', ({ talent }, dmg) => dmg(talent.e['驰轮车重击循环伤害'], 'a2,nightsoul', 'melt')),
  teamRow(team_B, artifact_B, '常规站场总伤', rotationDamage),
  teamRow(team, artifact_normal, '「坠日斩」融化', ({ talent }, dmg) => dmg(talent.q['技能伤害'], 'q,nightsoul', 'melt')),
  teamRow(team, artifact_normal, '重击融化', ({ talent }, dmg) => dmg(talent.e['驰轮车重击循环伤害'], 'a2,nightsoul', 'melt')),
  teamRow(team, artifact_normal, '常规站场总伤', rotationDamage),
  {
    title: '当前圣遗物套装',
    dmg: ({ artis }) => ({ avg: artis, type: 'text' })
  }
])

export const mainAttr = 'atk,mastery,cpct,cdmg'
export const defParams = { Nightsoul: true }
export const defDmgIdx = 2
export const consDmgKey = '单人满战意站场总伤'

export const buffs = [
  ...TeamBuff,
  {
    check: ({ params }) => params.q === true,
    title: 'Q被动「死生之炉」：坠日斩伤害提升[qPlus]，驰轮车普攻伤害提升[aPlus]，重击伤害提升[a2Plus]',
    sort: 9,
    data: {
      qPlus: ({ talent, calc, attr, params }) => fightingSpirit(params) * talent.q['坠日斩伤害提升'] * calc(attr.atk) / 100,
      aPlus: ({ talent, calc, attr, params }) => fightingSpirit(params) * talent.q['驰轮车普通攻击伤害提升'] * calc(attr.atk) / 100,
      a2Plus: ({ talent, calc, attr, params }) => fightingSpirit(params) * talent.q['驰轮车重击伤害提升'] * calc(attr.atk) / 100
    }
  },{
    title: '天赋「炎花献礼」：队伍角色触发「夜魂迸发」时，攻击力提升[atkPct]%',
    data: {
      atkPct: 30
    }
  },{
    check: ({ params }) => params.q === true,
    title: ({ params }) => `天赋「基扬戈兹」：释放元素爆发后，初始伤害提升${params.jiyangezi ?? fightingSpirit(params) * 0.2}%`,
    data: {
      dmg: ({ params }) => params.jiyangezi ?? fightingSpirit(params) * 0.2
    }
  },{
    title: '1命「夜主的授记」：获取战意后，玛薇卡的攻击力提升[atkPct]%',
    cons: 1,
    data: {
      atkPct: 40
    }
  },{
    title: '2命「灰烬的代价」：基础攻击力提升200',
    sort: 2,
    cons: 2,
    data: {
      atkBase: 200
    }
  },{
    title: '2命「灰烬的代价」：驰轮车普攻、重击、坠日斩获得攻击力60%/90%/120%的基础提升',
    sort: 9,
    cons: 2,
    check: ({ params }) => !params.mavuika_ring,
    data: {
      aPlus: ({ calc, attr }) => calc(attr.atk) * 60 / 100,
      a2Plus: ({ calc, attr }) => calc(attr.atk) * 90 / 100,
      qPlus: ({ calc, attr }) => calc(attr.atk) * 120 / 100
    }
  },{
    title: '2命火环/6命驰轮车灼象：附近敌人防御力降低20%',
    cons: 2,
    check: ({ cons, params }) => params.mavuika_ring === true || cons >= 6,
    data: { enemyDef: 20 }
  },{
    check: ({ params }) => params.q === true,
    title: '4命「领袖的觉悟」：额外获得10%伤害加成且基扬戈兹不再衰减',
    cons: 4,
    data: {
      dmg: 10
    }
  },{
    title: '6命「人之名解放」：焚曜之环额外造成200%攻击力的火伤，驰轮车额外造成500%攻击力的火伤',
    cons: 6,
  }
]
