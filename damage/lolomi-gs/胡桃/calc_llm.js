import { TeamBuff, LIMITED_PLUS } from '../teambuffs.js'
import { teamDetail, withStdTeam, bounded, addHit } from '../util.js'
import { Config } from '#lolomi'

const mainCharName = '胡桃'

const team = ['茜特菈莉', '夜兰', '尼可']
const artifact_normal = ['烬城', '天美']

const team_B = ['茜特菈莉', '夜兰', '芙宁娜']
const artifact_B = ['烬城']

const config = Config.getConfig('user', 'config')
const mainParams = { pyro_two: true, half_blood: false, hutao_rotation: true }
const furinaParams = { hydro_two: true, half_blood: true, hutao_rotation: true }
const applyStandardTeam = withStdTeam(mainCharName, team, artifact_normal, config, mainParams)

/*
 * 默认胡桃基础手法，不考虑纯戳极限手法
 * 0命 7次2A重跳  1命起 9次2A重闪  Q收尾
 * 
 * 低配队伍（夜兰无2命） 胡桃手法
 * 0命 7次A重跳  1命起 8次A重闪  Q收尾 组合间隔至少1秒保证夜兰水箭触发
 *
 * 胡茜夜尼
 * 尼可EQ → 茜特EQ → 夜兰EEQ → 胡桃E输出
 *
 * 胡茜夜芙
 * 芙EQ → 夜兰EEQ → 茜特EQ → 胡桃E输出
 * 
 * 低中配默认按首轮芙宁娜Q起，胡桃血量70%，其他人100%
 * 高配默认按芙宁娜6荒性治疗已叠满气氛持续维持胡桃血量>50%
 * hutao_furina_healing:false 可关闭该条件
 *
 * 可调
 * hutao_cycle（秒）                A重间隔
 * hutao_hitlag（秒）              卡肉延长
 * hutao_q                         是否Q收尾，追忆4默认不接Q
 * hutao_arrow_delay（秒）          夜兰水箭延迟秒数
 * hutao_cryo_phase                茜特菈莉风暴首跳挂冰时机
 * hutao_blossom_delay             卡肉推迟秒数
 * hutao_party_hp                  开局血量百分比
 * hutao_furina_healing            满命芙宁娜治疗
 * hutao_scroll_pyro               预触发火烬城
 * hutao_c6                        触发六命
 * hutao_n1                        1A重或2A重
 * 
 * 参考依据
 * https://library.keqingmains.com/characters/pyro/hu-tao
 * https://keqingmains.com/hu-tao/ （N2C取消、卡肉与低命夜兰单水限制）
 * https://keqingmains.com/q/citlali-quickguide/
 * https://library.keqingmains.com/characters/hydro/furina
 * https://wiki.biligame.com/ys/元素附着论/角色数据
 * https://meropide.com/chs/characters/尼可/ （造影无标签、无附着，C1独立于Q）
 * https://library.keqingmains.com/combat-mechanics/elemental-effects/elemental-gauge-theory
 *
 */
const has = (params, name) => !!(params[`${name}_low`] || params[`${name}_mid`] || params[`${name}_best`])
const order = (a, b) => a.time - b.time || (a.priority || 0) - (b.priority || 0)
const eps = 1e-7

const standardICD = () => {
  let reset = -Infinity, count = 0
  return time => {
    if (time >= reset + 2.5 - eps) { reset = time; count = 0 }
    return count++ % 3 === 0
  }
}

const auraLedger = () => {
  let element = '', gauge = 0, rate = 0, previous = -20
  return (time, incoming, units = 1) => {
    const dt = Math.max(0, time - previous)
    gauge = Math.max(0, gauge - rate * dt)
    previous = time
    if (!incoming || !units) return false
    if (gauge <= eps || element === incoming) {
      if (gauge <= eps || (incoming === 'pyro' && 0.8 * units > gauge)) rate = 0.8 * units / (2.5 * units + 7)
      element = incoming
      gauge = Math.max(gauge, 0.8 * units)
      return false
    }
    if ([element, incoming].includes('pyro')) {
      const melt = [element, incoming].includes('cryo')
      const strong = incoming === (melt ? 'pyro' : 'hydro')
      gauge = Math.max(0, gauge - units * (strong ? 2 : 0.5))
      return melt ? 'melt' : 'vaporize'
    }
    // 不可冻结不等于冰水不反应，只消耗附着并保留反应判定，不生成冻结状态
    gauge -= Math.min(gauge, units)
    return 'freeze'
  }
}

const rotationEvents = ({ cons, params = {}, artis = {} }) => {
  const p = params, nicole = has(p, 'Nicole'), furina = has(p, 'Furina'), citlali = has(p, 'Citlali')
  const n1 = p.hutao_n1 ?? (nicole && p.YeLan_low)
  const cycle = bounded(p.hutao_cycle, (cons >= 1 ? (n1 ? 60 : 52) : 70) / 60, n1 ? 1 : cons >= 1 ? 0.82 : 1.02, 2)
  const eEnd = 9 + bounded(p.hutao_hitlag, 0.5, 0, 2)
  const q = p.hutao_q ?? !(artis['追忆之注连'] >= 4)
  const cap = cons >= 1 ? (n1 ? 8 : 9) : 7
  const events = [], add = (time, kind, extra = {}) => events.push({ time, kind, ...extra })
  let last = 0, combos = 0
  for (let i = 0; i < cap; i++) {
    const start = 28 / 60 + i * cycle, charge = start + (n1 ? 28 : 43) / 60
    if (charge + (q ? 37 / 60 : 0) >= eEnd - eps) break
    add(start, 'input')
    add(start + 12 / 60, 'hit', { slot: 'a', key: '一段伤害' })
    if (!n1) {
      add(start + 19 / 60, 'input')
      add(start + 28 / 60, 'hit', { slot: 'a', key: '二段伤害' })
    }
    add(charge, 'hit', { slot: 'a2', key: '重击伤害' })
    last = charge; combos++
  }
  const qCast = last + 37 / 60, end = q ? qCast + 66 / 60 : eEnd
  if (q) add(end, 'hit', { slot: 'q', snapshot: qCast })
  const firstCharge = events.find(h => h.slot === 'a2').time
  const blossomDelay = bounded(p.hutao_blossom_delay, 0, 0, 1)
  for (let time = firstCharge + 4 + blossomDelay; time <= end + eps; time += 4) add(time, 'hit', { slot: 'e', key: '血梅香伤害' })
  add(0, 'start')
  const yelanQ = furina ? -3.8 : -0.8
  const citE = furina ? -2.6 : -4.5, citQ = furina ? -1.8 : -3.6
  if (nicole) {
    add(-6, 'support', { owner: 'Nicole', element: 'pyro' })
    add(-5.3, 'support', { owner: 'Nicole', element: 'pyro', openQ: true })
  }
  if (has(p, 'YeLan')) {
    add(yelanQ - 1.2, 'support', { owner: 'YeLan', element: 'hydro' })
    add(yelanQ - 0.5, 'support', { owner: 'YeLan', element: 'hydro' })
    add(yelanQ, 'support', { owner: 'YeLan', element: 'hydro', units: 2 })
    let ready = 0, c2Ready = 0
    for (const input of events.filter(h => h.kind === 'input').sort(order)) {
      if (input.time < ready - eps) continue
      ready = input.time + 1
      const t = input.time + bounded(p.hutao_arrow_delay, 0.3, 0, 0.8)
      for (let n = 0; n < 3; n++) add(t + n * 0.05, 'water', { element: n === 0 ? 'hydro' : '', owner: 'YeLan' })
      if ((p.YeLan_mid || p.YeLan_best) && input.time >= c2Ready - eps) {
        add(t + 0.1, 'water', { element: 'hydro', owner: 'YeLan' }); c2Ready = input.time + 1.8
      }
    }
  }
  if (citlali) {
    add(citE, 'support', { owner: 'Citlali', element: 'cryo', openE: true })
    add(citQ, 'support', { owner: 'Citlali', element: 'cryo', units: 2 })
    add(citQ + 1, 'ice', { element: 'cryo', owner: 'Citlali' })
    const phase = bounded(p.hutao_cryo_phase, citQ + 0.3, -5, 2)
    for (let t = phase, i = 0; t <= end; t += 1, i++) {
      if (i % 2 === 0) add(t, 'ice', { element: 'cryo', owner: 'Citlali' })
      if (p.Citlali_best && i % 8 === 0) add(t + 0.01, 'ice', { element: 'cryo', owner: 'Citlali' })
    }
  }
  if (furina) {
    add(-7, 'support', { owner: 'Furina', element: 'hydro' })
    add(-6.5, 'fanfare')
    add(-6.5, 'support', { owner: 'Furina', element: 'hydro' })
    for (const [period, drain, every] of [[1.6, 1.6, 2], [3.25, 2.4, 2], [4.8, 3.6, 1]]) {
      for (let t = -7 + period, i = 0; t <= end; t += period, i++) add(t, 'pet', { element: i % every === 0 ? 'hydro' : '', drain })
    }
  }
  return { events: events.filter(e => e.kind !== 'input' && e.time <= end + eps).sort(order), end, eEnd, yelanQ, combos, n1: !!n1 }
}

const rotationTrace = (ds) => {
  const { cons, params: p = {}, artis = {} } = ds
  const axis = rotationEvents(ds), queue = [...axis.events], hits = []
  const nicole = has(p, 'Nicole'), furina = has(p, 'Furina'), citlali = has(p, 'Citlali')
  const healed = furina && p.Furina_best && (p.hutao_furina_healing ?? true)
  const apply = auraLedger(), normalICD = standardICD()
  const hp = [70, 100, 100, 100].map((v, i) => bounded(p.hutao_party_hp?.[i], furina ? v : nicole ? 100 : 50, 1, 100))
  let fanfare = 0, fanActive = false, stars = 0, starReady = -Infinity, shredUntil = -Infinity
  let scrollTime = p.hutao_scroll_pyro ? 0 : -Infinity, nicoleRemain = p.Nicole_best ? LIMITED_PLUS.Nicole.limit : 0
  let qRemain = 0, qReady = -Infinity, c1Ready = -Infinity
  let elegyStacks = 0, elegyLast = -Infinity, elegyStart = Infinity
  const hpChanges = []
  const changeHP = (index, value, time) => {
    const delta = Math.abs(value - hp[index])
    if (fanActive) fanfare += delta * (p.Furina_mid || p.Furina_best ? 3.5 : 1)
    if (index === 0 && time >= 0 && delta > eps) hpChanges.push(time)
    hp[index] = value
  }
  while (queue.length) {
    const ev = queue.shift(), t = ev.time
    if (ev.kind === 'fanfare') { fanActive = true; fanfare = p.Furina_mid || p.Furina_best ? 150 : 0; continue }
    if (ev.kind === 'start') { changeHP(0, hp[0] * 0.7, t); continue }
    if (ev.kind === 'pet' && !healed) hp.forEach((value, i) => { if (value > 50) changeHP(i, Math.max(1, value - ev.drain), t) })
    if (ev.openE) stars = 10
    if (ev.owner === 'YeLan' && t - elegyLast >= 0.2 - eps && elegyStacks < 4) {
      elegyLast = t
      if (++elegyStacks === 4) elegyStart = t
    }
    const own = ev.kind === 'hit' || ev.kind === 'mirror'
    const application = own ? (ev.slot === 'a' ? normalICD(t) : ev.kind !== 'mirror') : !!ev.element
    const reaction = apply(t, application ? (own ? 'pyro' : ev.element) : '', ev.units || (ev.slot === 'q' ? 2 : 1))
    const r = p.hutao_ideal && application && own ? 'vaporize' : reaction
    if (own) {
      const tagged = !!ev.slot
      const star = tagged && (p.Citlali_mid || p.Citlali_best) && stars > 0
      const guide = tagged && nicoleRemain > 0
      const half = !healed && hp[0] <= 50
      hits.push({ ...ev, reaction: r || false, half, fanfare: healed ? 400 : Math.min(p.Furina_mid || p.Furina_best ? 400 : 300, fanfare),
        star, guide, upgraded: p.Nicole_best || t > 3, shred: t <= shredUntil,
        scroll: (t < scrollTime + 20 ? 12 : 0) + (t < scrollTime + 15 ? 28 : 0),
        elegy: t >= elegyStart && t < elegyStart + 12,
        hunter: healed ? 3 : Math.min(3, hpChanges.filter(s => t - s < 5).length) })
      if (star) stars--
      if (guide) nicoleRemain--
    } else if (ev.kind === 'support' && ev.owner !== 'Citlali' && stars > 0) stars--
    if (citlali && (reaction === 'melt' || reaction === 'freeze')) {
      shredUntil = t + 12
      if (t >= starReady - eps) { stars += 3; starReady = t + 8 }
      if (ev.owner === 'Citlali' && reaction === 'melt') scrollTime = t
    }
    if (nicole && ev.kind !== 'mirror' && (own || ev.kind === 'support')) {
      const emit = pct => { if (own) queue.push({ time: t + 0.001, kind: 'mirror', pct }) }
      if (qRemain > 0 && t >= qReady - eps) { emit(p.Nicole_best ? 212.4 : 180); qRemain--; qReady = t + 3 }
      if ((p.Nicole_mid || p.Nicole_best) && t >= c1Ready - eps) { emit(600); c1Ready = t + 6 }
      if (ev.openQ) qRemain = 4
      queue.sort(order)
    }
    if (ev.slot === 'q') {
      const heal = ds.talent.q[hp[0] <= 50 ? '低血量时技能治疗量' : '技能治疗量'] || 0
      changeHP(0, Math.min(100, hp[0] + heal), t)
    }
  }
  return { ...axis, hits, healed }
}

const rotationDamage = (ds, dmg, firstCharge = false) => {
  const { attr, calc, cons, params: p = {}, artis = {} } = ds
  const trace = rotationTrace(ds), total = { dmg: 0, avg: 0 }
  const nicole = has(p, 'Nicole'), furina = has(p, 'Furina'), citlali = has(p, 'Citlali')
  const starPlus = LIMITED_PLUS.Citlali.plus(ds), guidePlus = LIMITED_PLUS.Nicole.plus(ds)
  const eAttack = Math.min(ds.talent.e['攻击力提高'] * calc(attr.hp) / 100, attr.atk.base * 4)
  for (const h of trace.hits) {
    if (firstCharge && h.slot !== 'a2') continue
    const stateTime = h.snapshot ?? h.time
    let attackDelta = stateTime >= trace.eEnd ? -eAttack : 0
    let damageDelta = 0, resistanceDelta = 0, masteryDelta = 0
    if (nicole && !h.upgraded) { attackDelta -= 300; if (p.Nicole_mid) resistanceDelta -= 25 }
    if (citlali && !h.shred) resistanceDelta -= p.Citlali_mid || p.Citlali_best ? 40 : 20
    if (p.jincheng && !(artis['烬城勇者绘卷'] >= 4)) damageDelta += h.scroll - 40
    if (has(p, 'YeLan')) {
      const age = h.time - trace.yelanQ
      damageDelta += (age < 15 ? Math.min(50, 1 + 3.5 * age) : 0) - 15
      if (!h.elegy && (p.YeLan_mid || p.YeLan_best)) {
        attackDelta -= attr.atk.base * (p.YeLan_best ? 0.4 : 0.2)
        masteryDelta -= p.YeLan_best ? 200 : 100
      }
    }
    if (furina) damageDelta += h.fanfare * (p.Furina_best ? 0.31 : 0.25) - (p.Furina_best ? 124 : p.Furina_mid ? 100 : 75)
    damageDelta += (h.half ? 33 : 0) - (p.half_blood ? 33 : 0)
    if (!h.half) {
      if (attr.weapon?.name === '护摩之杖') attackDelta -= calc(attr.hp) * (1 + 0.2 * (attr.refine || 0)) / 100
    }
    const patch = {
      atk: { plus: attr.atk.plus + attackDelta }, dmg: { plus: attr.dmg.plus + damageDelta },
      mastery: { plus: attr.mastery.plus + masteryDelta }, kx: attr.kx + resistanceDelta,
      cpct: { plus: attr.cpct.plus + (cons >= 6 && p.hutao_c6 && h.time < 10 ? 100 : 0)
        + (artis['逐影猎人'] >= 4 ? h.hunter * 12 - 36 : 0) }
    }
    if (h.slot) patch[h.slot] = { plus: attr[h.slot].plus - (h.star ? 0 : starPlus) - (h.guide ? 0 : guidePlus) }
    const pct = h.pct ?? ds.talent[h.slot === 'a2' ? 'a' : h.slot][h.slot === 'q' ? (h.half ? '低血量时技能伤害' : '技能伤害') : h.key]
    const ret = dmg.withAttr(patch)(pct, h.slot || false, h.reaction)
    if (firstCharge) return ret
    addHit(total, ret)
  }
  return total
}

const reactionSummary = ds => {
  const trace = rotationTrace(ds)
  const count = (r, slot) => trace.hits.filter(h => h.reaction === r && (!slot || h.slot === slot)).length
  const charges = trace.hits.filter(h => h.slot === 'a2').length
  return { avg: `${trace.combos}N${trace.n1 ? 1 : 2}C｜重击${count('vaporize', 'a2')}蒸/${count('melt', 'a2')}融/${charges - count('vaporize', 'a2') - count('melt', 'a2')}直；全段${count('vaporize')}蒸/${count('melt')}融；造影${trace.hits.filter(h => h.kind === 'mirror').length}次`, type: 'text' }
}
const teamRow = (members, artifacts, suffix, fn, params) => teamDetail(mainCharName, members, artifacts, suffix, fn, params)

export const details = applyStandardTeam([
  {
    title: '触发满特效后生命值',
    dmg: ({ attr, calc }) => ({ avg: Math.min(calc(attr.hp))})
  }, {
    title: '触发特效后攻击力',
    dmg: ({ attr, calc }) => ({ avg: Math.min(calc(attr.atk))})
  }, {
    title: `「蝶引来生」半血重击蒸发`,
    params: { half_blood: true },
    dmg: ({ talent }, dmg) => dmg(talent.a['重击伤害'], 'a2', 'vaporize')
  }, {
    title: '「血梅香」半血蒸发',
    params: { half_blood: true },
    dmg: ({ talent }, dmg) => dmg(talent.e['血梅香伤害'], 'e', 'vaporize')
  }, {
    title: `「安神秘法」半血蒸发`,
    params: { half_blood: true },
    dmg: ({ talent }, dmg) => dmg(talent.q['低血量时技能伤害'], 'q', 'vaporize')
  }, {
    title: '单人水底站场总伤',
    params: { half_blood: true, hutao_rotation: true, hutao_ideal: true },
    dmg: rotationDamage
  },
  teamRow(team_B, artifact_B, '首重蒸发', (ds, dmg) => rotationDamage(ds, dmg, true), furinaParams),
  teamRow(team_B, artifact_B, '半血重击蒸发', ({ talent }, dmg) => dmg(talent.a['重击伤害'], 'a2', 'vaporize'), { ...furinaParams, hutao_rotation: false }),
  teamRow(team_B, artifact_B, '半血Q蒸发', ({ talent }, dmg) => dmg(talent.q['低血量时技能伤害'], 'q', 'vaporize'), { ...furinaParams, hutao_rotation: false }),
  teamRow(team_B, artifact_B, '单轮站场总伤', rotationDamage, furinaParams),
  teamRow(team, artifact_normal, '首重蒸发', (ds, dmg) => rotationDamage(ds, dmg, true), mainParams),
  teamRow(team, artifact_normal, '半血重击蒸发', ({ talent }, dmg) => dmg(talent.a['重击伤害'], 'a2', 'vaporize'), { ...mainParams, half_blood: true, hutao_rotation: false }),
  teamRow(team, artifact_normal, 'Q蒸发', ({ talent, attr, calc }, dmg) => {
    const halfHoma = attr.weapon?.name === '护摩之杖' ? calc(attr.hp) * (1 + 0.2 * (attr.refine || 0)) / 100 : 0
    return dmg.withAttr({ atk: { plus: attr.atk.plus - halfHoma } })(talent.q['技能伤害'], 'q', 'vaporize')
  }, { ...mainParams, hutao_rotation: false }),
  teamRow(team, artifact_normal, '单轮站场总伤', rotationDamage, mainParams),
  {
    title: '当前圣遗物套装',
    dmg: ({ artis }) => ({ avg: artis, type: 'text' })
  }
])

export const defDmgIdx = 2
export const consDmgKey = '单人水底站场总伤'
export const mainAttr = 'hp,mastery,cpct,cdmg'

export const buffs = [
    ...TeamBuff,
    {
      title: '天赋「蝶引来生」：「彼岸蝶舞」状态基于生命值上限提高攻击力[atkPlus]',
      sort: 9,
      data: {
        atkPlus: ({ talent, attr, calc }) => {
          return Math.min(talent.e['攻击力提高'] * calc(attr.hp) / 100, attr.atk.base * 4)
        }
      }
    }, {
      check: ({ params }) => params.half_blood === true,
      title: '天赋「血之灶火」：生命值低于或等于50%时，获得33%火伤加成',
      data: {
        dmg: 33
      }
    }, {
      title: '1命「赤团开时斜飞去」：「彼岸蝶舞」状态时，重击不会消耗体力',
      cons: 1
    }, {
      title: '2命「最不安神晴又复雨」： 血梅香造成的伤害提高[ePlus]点',
      cons: 2,
      sort: 9,
      data: {
        ePlus: ({ attr, calc }) => calc(attr.hp) * 10 / 100
      }
    }, {
      cons: 6,
      check: ({ params }) => params.hutao_c6 === true && !params.hutao_rotation,
      title: '6命「幽蝶能留一缕芳」：低于25%血量时，10秒内暴击率提高100%',
      data: { 
        cpct: 100 
      }
    }
]