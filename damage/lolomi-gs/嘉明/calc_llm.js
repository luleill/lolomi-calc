import { TeamBuff, LIMITED_PLUS } from '../teambuffs.js'
import { teamDetail, withStdTeam, bounded } from '../util.js'
import { Config } from '#lolomi'

const mainCharName = '嘉明'

const team = ['茜特菈莉', '闲云', '尼可']
const artifact_normal = ['烬城', '天美']
const teamParams = { pyro_two: true, reaction: 'melt', q_reaction: 'melt', liyue_count: 2 }

const config = Config.getConfig('user', 'config')
const applyStandardTeam = withStdTeam(mainCharName, team, artifact_normal, config, teamParams)

const has = (params, name) => !!(params[`${name}_low`] || params[`${name}_mid`] || params[`${name}_best`])
const initialRatio = params => bounded(params.hp_ratio, 100, 1, 100) / 100
const weaponName = ds => ds.weapon?.name || ds.attr.weapon?.name
const refinement = ds => Math.floor(bounded(ds.refine, 0, 0, 4))
const reaction = value => ['vaporize', 'melt'].includes(value) ? value : false
const add = (total, ret) => {
  total.dmg += ret.dmg ?? ret.avg
  total.avg += ret.avg
}

const createHitCalc = (ds, dmg) => {
  const { attr, params, cons, artis = {} } = ds
  const weapon = weaponName(ds)
  const refine = refinement(ds)
  const baseRatio = initialRatio(params)
  const baseC2 = params.c2_overheal !== false
  const baseWitch = params.monv || 1
  const hasCloud = has(params, 'XianYun')
  const cloudUntil = bounded(params.xianyun_until, 16, 0, 30)
  const cloudCrit = hasCloud ? [4, 6, 8, 10][Math.floor(bounded(params.xianyun_targets, 1, 1, 4)) - 1] : 0
  const sets = {
    hunter: artis['逐影猎人'] >= 4, witch: artis['炽烈的炎之魔女'] >= 4,
    night: artis['长夜之誓'] >= 4, vermillion: artis['辰砂往生录'] >= 4
  }
  const cache = new Map()
  const cloud = LIMITED_PLUS.XianYun.plus(ds)
  const citlali = LIMITED_PLUS.Citlali.plus(ds)
  let cloudLeft = Math.floor(bounded(params.xianyun_hits, 8, 0, LIMITED_PLUS.XianYun.limit))
  let citlaliLeft = Math.floor(bounded(params.citlali_hits, 13, 0, LIMITED_PLUS.Citlali.limit))
  return (hit, state = {}) => {
    const { slot, pct, special = false, collision = false, ele = false, time = 0 } = hit
    const isPlunge = slot === 'a3'
    const cloudCovered = cloud > 0 && isPlunge && !collision && cloudLeft > 0 && time < cloudUntil
    if (cloudCovered) cloudLeft--
    const citlaliCovered = citlali > 0 && citlaliLeft > 0
    if (citlaliCovered) citlaliLeft--
    const patch = {
      atk: { pct: attr.atk.pct + (cons >= 2 ? ((state.c2 ?? baseC2) ? 20 : 0) - (baseC2 ? 20 : 0) : 0) },
      cpct: { plus: attr.cpct.plus + (sets.hunter ? ((state.hunter ?? 3) - 3) * 12 : 0) - (hasCloud ? 6 : 0) },
      cdmg: { plus: attr.cdmg.plus },
      dmg: { plus: attr.dmg.plus + (sets.witch ? ((state.witch ?? baseWitch) - baseWitch) * 7.5 : 0) },
      mastery: { plus: attr.mastery.plus },
      [slot]: { plus: attr[slot].plus - (isPlunge && !cloudCovered ? cloud : 0) - (!citlaliCovered ? citlali : 0),
        dmg: attr[slot].dmg + (isPlunge && sets.night ? ((state.night ?? 5) - 5) * 15 : 0) }
    }
    if (weapon === '雨裁' && (ele === 'vaporize' || params.enemy_hydro === true)) patch.dmg.plus += 20 + 4 * refine
    if (weapon === '硕果钩' && state.hook === false && ['a', 'a2', 'a3'].includes(slot)) patch[slot].dmg -= 16 + 4 * refine
    if (weapon === '饰铁之花' && !(state.flower ?? !!reaction(ele))) {
      patch.atk.pct -= 12 + 3 * refine
      patch.mastery.plus -= 48 + 12 * refine
    }
    if (weapon === '浪影阔剑' && state.tidal === false) patch.atk.pct -= 24 + 6 * refine
    if (weapon === '焚曜千阳' && state.suns === false) {
      patch.atk.pct -= 28 + 7 * refine
      patch.cdmg.plus -= 20 + 5 * refine
    }
    if (sets.vermillion) patch.atk.pct += (state.vermillion ?? 48) - 48
    const key = JSON.stringify(patch)
    if (!cache.has(key)) cache.set(key, dmg.withAttr(patch))
    return cache.get(key).dynamic(pct, slot, {
      dynamicDmg: special && (state.ratio ?? baseRatio) >= 0.5 ? 20 : 0,
      dynamicCpct: (special && cons >= 6 ? 20 : 0) + (isPlunge ? cloudCrit : 0),
      dynamicCdmg: special && cons >= 6 ? 40 : 0
    }, ele)
  }
}
const specialHit = (ele = false) => (ds, dmg) => createHitCalc(ds, dmg)({
  slot: 'a3', special: true, pct: ds.talent.e['下落攻击·踏云献瑞伤害'], ele
})

/**
 * 默认Q期间打6次下落，q和下落默认全融
 * 融化队伍；reaction_hits可限制前N次下落反应，q_reaction单独控制Q
 * 总伤逐影、魔女、长夜、辰砂、硕果钩、饰铁、浪影按实际效果启动；单项默认已触发
 * 长夜每次下落只叠1层、各6秒独立到期，E释放不算战技命中
 */
const simulate = (ds, dmg) => {
  const { params, cons, talent, attr, calc } = ds
  const hp = calc(attr.hp)
  const healBonus = calc(attr.heal)
  const reactionLimit = Math.floor(bounded(params.reaction_hits, 8, 0, 8))
  const plungeReaction = reaction(params.reaction)
  const qReaction = reaction(params.q_reaction)
  const plungePct = talent.e['下落攻击·踏云献瑞伤害']
  const hitCalc = dmg ? createHitCalc(ds, dmg) : null
  const total = { dmg: 0, avg: 0 }
  const counts = { plunge: 0, q: 0, returns: 0, a1: 0, reactions: 0, energy: 0, particles: 0 }
  const hits = []
  const queue = new Map()
  const maxPlunges = Math.floor(bounded(params.plunge_count, 6, 0, 8))
  const interval = Math.round(bounded(params.plunge_interval, 2, 1.3, 6) * 60)
  const delay = Math.round(bounded(params.man_chai_delay, 1, 0.5, 4) * 60)
  const end = 756
  const finish = end + delay + 48
  let ratio = initialRatio(params)
  let nextCast = 63
  let cooldown = 0
  let casts = 0
  let manUntil = -1
  let c2Until = -1
  let hunter = 0
  let hunterUntil = -1
  let witch = 0
  let witchUntil = -1
  let night = []
  let hookUntil = -1
  let flowerUntil = -1
  let tidalUntil = -1
  let sunsUntil = -1
  let sunsNext = 0
  let vermillion = 0
  let particleNext = 0
  const push = (t, fn) => {
    if (t < 0 || t > finish) return
    if (!queue.has(t)) queue.set(t, [])
    queue.get(t).push(fn)
  }
  const change = (t, delta) => {
    const before = ratio
    ratio = Math.max(0.01, Math.min(1, ratio + delta))
    if (Math.abs(before - ratio) < 1e-9) return
    hunter = Math.min(3, (t < hunterUntil ? hunter : 0) + 1)
    hunterUntil = t + 300
    if (ratio < before) vermillion = Math.min(4, vermillion + 1)
  }
  const heal = (t, pct, flat = 0, bonus = healBonus) => {
    const amount = (hp * pct / 100 + flat) * Math.max(0, 1 + (bonus + attr.heal.inc + (ratio < 0.5 ? 20 : 0)) / 100)
    if (cons >= 2 && amount > (1 - ratio) * hp + 1e-7) c2Until = t + 300
    if (amount > 0) tidalUntil = t + 480
    change(t, amount / hp)
  }
  const summon = t => {
    if (t < 36 || t >= end || manUntil > t) return
    manUntil = t + delay
    push(manUntil, () => {
      cooldown = 0
      counts.returns++
      if (cons >= 1) heal(t + delay, 15)
    })
  }
  const castWeapon = t => {
    if (t >= sunsNext) {
      sunsUntil = t + 360
      sunsNext = t + 600
    }
  }
  const emit = (t, kind, hit) => {
    const state = { ratio, c2: t < c2Until, hunter: t < hunterUntil ? hunter : 0,
      witch: t < witchUntil ? witch : 0, night: night.filter(expiry => expiry > t).length,
      hook: t < hookUntil, flower: t < flowerUntil, tidal: t < tidalUntil, suns: t < sunsUntil,
      vermillion: 8 + 10 * vermillion }
    const reacted = !!reaction(hit.ele)
    counts[kind]++
    if (reacted) counts.reactions++
    hits.push({ time: t / 60, kind, ...state, ele: hit.ele })
    if (hitCalc) add(total, hitCalc({ ...hit, time: t / 60 }, state))
    if (reacted) flowerUntil = t + 480
  }
  castWeapon(0)
  push(36, () => heal(36, 30))
  push(60, () => emit(60, 'q', { slot: 'q', pct: talent.q['猊兽·文仔砸击伤害'], ele: qReaction }))
  push(61, () => summon(61))
  for (const event of (Array.isArray(params.heal_events) ? params.heal_events : []).slice(0, 200)) {
    if (!event || event.time == null || !Number.isFinite(Number(event.time)) || Number(event.time) < 0) continue
    const t = Math.round(Number(event.time) * 60)
    push(t, () => heal(t, bounded(event.pct, 0, 0, 1000), bounded(event.flat, 0, 0, 1000000), bounded(event.bonus, 0, 0, 500)))
  }
  for (let t = 0; t <= finish; t++) {
    for (const fn of queue.get(t) ?? []) fn()
    if (casts >= maxPlunges || t < nextCast || t < cooldown || t >= end) continue
    casts++
    nextCast = t + interval
    cooldown = t + 364
    witch = Math.min(3, (t < witchUntil ? witch : 0) + 1)
    witchUntil = t + 600
    castWeapon(t)
    push(t + 23, () => { if (ratio > 0.5) summon(t + 23) })
    const landing = t + 55
    push(landing, () => {
      const ele = counts.plunge < reactionLimit ? plungeReaction : false
      emit(landing, 'plunge', { slot: 'a3', special: true, pct: plungePct, ele })
      if (cons >= 4) counts.energy += 2
      if (landing >= particleNext) {
        counts.particles += 2
        particleNext = landing + 180
      }
      hookUntil = landing + 600
      night = [...night.filter(expiry => expiry > landing), landing + 360].slice(-5)
      for (let i = 1; i <= 4; i++) push(landing + i * 12, () => { counts.a1++; heal(landing + i * 12, 1.5) })
    })
    push(landing + 1, () => {
      if (ratio > 0.5) summon(landing + 1)
      if (ratio > 0.1) change(landing + 1, -Math.min(0.15, ratio - 0.1))
    })
  }
  return { total, counts, hits, ratio }
}
const rotationDmg = (ds, dmg) => simulate(ds, dmg).total

export const details = applyStandardTeam([
  {
    title: '触发特效后攻击力',
    dmg: ({ attr, calc }) => ({ avg: calc(attr.atk) })
  }, {
    title: '普通高空下落伤害',
    dmg: (ds, dmg) => createHitCalc(ds, dmg)({ slot: 'a3', pct: ds.talent.a['低空/高空坠地冲击伤害'][1], ele: 'phy' })
  }, {
    title: '「踏云献瑞」下落伤害',
    dmg: specialHit()
  }, {
    title: '「踏云献瑞」下落蒸发',
    dmg: specialHit('vaporize')
  }, {
    title: '「踏云献瑞」下落融化',
    dmg: specialHit('melt')
  }, {
    title: '「踏云献瑞」低血量下落融化',
    params: { hp_ratio: 40, c2_overheal: false },
    dmg: specialHit('melt')
  }, {
    title: '文仔起手砸击',
    dmg: (ds, dmg) => createHitCalc(ds, dmg)({ slot: 'q', pct: ds.talent.q['猊兽·文仔砸击伤害'] })
  }, {
    title: '文仔起手融化',
    dmg: (ds, dmg) => createHitCalc(ds, dmg)({ slot: 'q', pct: ds.talent.q['猊兽·文仔砸击伤害'], ele: 'melt' })
  }, {
    title: '单人站场一轮总伤',
    dmg: rotationDmg
  },
  teamDetail(mainCharName, team, artifact_normal, '「踏云献瑞」融化', specialHit('melt'), teamParams),
  teamDetail(mainCharName, team, artifact_normal, '站场一轮总伤', rotationDmg, teamParams),
  {
    title: '当前圣遗物套装',
    dmg: ({ artis }) => ({ avg: artis, type: 'text' })
  }
])

export const defDmgIdx = 4
export const consDmgKey = '单人站场一轮总伤'
export const mainAttr = 'atk,cpct,cdmg,mastery'
export const defParams = {
  // 血量百分比：满血100
  hp_ratio: 100,
  // 魔女套层数，默认吃满3层
  monv: 3,
  // 千岩古剑璃月人数（含自己）：单人算1层，队伍加闲云覆盖为2
  liyue_count: 1,
  // 山王长牙「悬木祝赐」层数：嘉明叠不到层，单人默认不吃特效
  fang_stacks: 0
}

export const buffs = [
  ...TeamBuff,
  {
    title: '天赋「祥烟瑞气」：生命高于50%时踏云献瑞伤害提升20%；低于50%时获得20%受治疗加成'
  }, {
    title: '1命「通明庇佑」：嘉明与文仔会合后恢复15%生命',
    cons: 1
  }, {
    title: '2命「步踏梅花」：嘉明治疗溢出时提升[atkPct]%攻击',
    cons: 2,
    data: { atkPct: ({ params }) => params.c2_overheal !== false ? 20 : 0 }
  }, {
    title: '4命「云里翻山」：踏云献瑞命中敌人时每0.2秒恢复2点能量',
    cons: 4
  }, {
    title: '6命「百兽俱驯」：踏云献瑞的下落攻击提升20%暴击，40%暴击伤害',
    cons: 6
  }
]
