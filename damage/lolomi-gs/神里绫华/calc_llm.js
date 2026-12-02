import { TeamBuff, LIMITED_PLUS } from '../teambuffs.js'
import { withStdTeam, teamDetail } from '../util.js'
import { Config } from '#lolomi'

const mainCharName = '神里绫华'

const team = ['沃雅妮莎', '爱可菲', '芙宁娜']
const artifact_normal = ['千岩', '宗室']

const team_B = ['沃雅妮莎', '爱可菲', '申鹤']
const artifact_B = ['千岩', '宗室']

const config = Config.getConfig('user', 'config');
const applyStandardTeam = withStdTeam(mainCharName, team, artifact_normal, config, { q: true, thinIce: true, cryo_two: true })

const chargedHits = ({ talent }) => {
  const [pct, count = 1] = talent.a['重击伤害2'] || [talent.a['重击伤害'], 1]
  return { pct, count }
}

// Q后重击一轮伤害，单条目重击默认6命效果薄冰舞踏已就绪
const chargedCombo = (ds, dmg) => {
  const { pct, count } = chargedHits(ds)
  const a2 = dmg(pct, 'a2')
  return { dmg: a2.dmg * count, avg: a2.avg * count }
}

/**
 * 站场手法时间轴
 * 默认手法：霰步 → 6命开场补一次重击 → 冰华 → 霜灭 → AZ闪循环填满剩余时间
 * AZ闪 = 普攻一段 → 重击 → 霰步（闪）取消后摇
 */
const buildRotation = (ds) => {
  const { talent, cons, params } = ds
  const T = params.time ?? 15
  const tDash = params.tDash ?? 0.5
  const tE = params.tE ?? 1.2
  const tQ = params.tQ ?? 2
  const qDur = params.qDur ?? 5
  const tAZ = params.tAZ ?? 1.8
  const tA = params.tA ?? 0.3
  const tZ = params.tZ ?? 1.0
  const eCd = params.eCd ?? 10
  const { pct, count } = chargedHits(ds)
  const hits = []
  const addHit = (frame, pct, slot, ice = 0) => hits.push({ frame, pct, slot, ice })

  const c6Ice = cons >= 6 && params.thinIce === true ? 298 : 0
  let cursor = tDash
  if (c6Ice > 0 && params.c6Open !== false) {
    const tZ0 = params.tZ0 ?? 1.2
    for (let i = 0; i < count; i++) addHit(cursor + tZ0 / 2 + i * 0.1, pct, 'a2', -1)
    cursor += tZ0
  }

  const eAt = cursor
  addHit(eAt + 0.3, talent.e['技能伤害'], 'e')
  // 每次冰华的施放时刻
  const eCasts = [eAt]

  const qAt = eAt + tE
  for (let i = 0; i < 19; i++) addHit(qAt + qDur * i / 19, talent.q['切割伤害'], 'q')
  addHit(qAt + qDur, talent.q['绽放伤害'], 'q')

  const c1Cut = cons >= 1 ? (params.c1Cut ?? 0.15) : 0
  let eCut = 0
  let eReadyAt = c1Cut > 0 ? eAt + eCd : Infinity

  const zEnd = tZ + (count - 1) * 0.1
  let at = qAt + tQ
  let round = 0
  while (at + tA <= T) {
    // 冰华CD转好就补放一次，顺带刷新天赋6秒窗口
    if (at >= eReadyAt && at + 0.3 <= T) {
      addHit(at + 0.3, talent.e['技能伤害'], 'e')
      eCasts.push(at)
      eReadyAt = at + eCd
      eCut = 0
      at += tE
      continue
    }
    if (at + zEnd > T) break
    round++
    addHit(at + tA, talent.a['一段伤害'], 'a')
    for (let i = 0; i < count; i++) addHit(at + tZ + i * 0.1, pct, 'a2', round)
    if (c1Cut > 0) {
      eCut += c1Cut * (1 + count)
      eReadyAt = eCasts[eCasts.length - 1] + eCd - eCut
    }
    at += tAZ
  }
  hits.sort((x, y) => x.frame - y.frame)
  return { hits, qAt, rounds: round, c6Ice, eCasts }
}

/**
 * 站场总伤
 * 1命「霜杀墨染樱」：普攻/重击把冰华CD越打越短，15秒内多放一次冰华
 * time        : 站场总时长，默认15秒
 * tDash/tE/tQ : 霰步/冰华/霜灭的施放占用时长，默认0.5/1.2/2秒
 * tAZ/tA/tZ   : AZ闪一轮耗时与命中偏移，默认1.8/0.3/1.0秒
 * qDur        : 霜灭持续时间，默认5秒
 * eCd         : 冰华基础冷却，默认10秒
 * c1Cut       : 1命减CD期望，默认0.15秒（0.3秒×50%期望），调成0即关掉1命
 * eBuffWindow : 天赋「天罪国罪镇词」持续时长，默认6秒
 * defWindow   : 4命减防覆盖时长，默认10秒（元素爆发5秒 + 延续6秒）
 * c6Cd        : 6命「薄冰舞踏」效果冷却，默认10秒
 * c6Open/tZ0  : 6命开场补一次重击与占用时长，默认开，1.2秒
 */
const calcRotation = (ds, dmg) => {
  const { attr, cons, params } = ds
  const { hits, qAt, c6Ice, eCasts } = buildRotation(ds)
  const c4Def = cons >= 4 && params.q === true ? 30 : 0
  const eBuffWindow = params.eBuffWindow ?? 6
  const qDefEnd = qAt + (params.defWindow ?? 10)
  const c6Cd = params.c6Cd ?? 10
  const inEBuff = (frame) => eCasts.some(cast => frame >= cast && frame <= cast + eBuffWindow)

  const limited = ['Vodyanitsa', 'Escoffier', 'ShenHe'].map(name => {
    const source = LIMITED_PLUS[name]
    return {
      plus: source.plus({ ...ds, params, element: '冰' }),
      remain: typeof source.limit === 'function' ? source.limit(ds) : source.limit
    }
  }).filter(source => source.plus > 0)

  let c6ReadyAt = 0, iceGroup = 0, iceOn = false
  const variants = new Map()
  const total = { dmg: 0, avg: 0 }
  for (const hit of hits) {
    let over = 0
    for (const source of limited) {
      if (source.remain > 0) source.remain--
      else over += source.plus
    }
    let noIce = false
    if (c6Ice && hit.ice) {
      if (hit.ice !== iceGroup) {
        iceGroup = hit.ice
        iceOn = hit.frame >= c6ReadyAt
        if (iceOn) c6ReadyAt = hit.frame + 0.5 + c6Cd
      }
      noIce = !iceOn
    }
    const noE = (hit.slot === 'a' || hit.slot === 'a2') && !inEBuff(hit.frame)
    const noDef = c4Def > 0 && (hit.frame < qAt || hit.frame > qDefEnd)
    const key = `${hit.slot}:${over}:${noE}:${noDef}:${noIce}`
    if (!variants.has(key)) {
      const patch = {}
      const removeE = noE ? 30 : 0
      const removeIce = noIce ? c6Ice : 0
      if (over || removeE || removeIce) {
        const slotAttr = attr[hit.slot] || {}
        patch[hit.slot] = {
          plus: (slotAttr.plus || 0) - over,
          dmg: (slotAttr.dmg || 0) - removeE - removeIce
        }
      }
      if (noDef) patch.enemy = { def: (attr.enemy?.def || 0) - c4Def }
      variants.set(key, Object.keys(patch).length ? dmg.withAttr(patch) : dmg)
    }
    const ret = variants.get(key)(hit.pct, hit.slot)
    total.dmg += ret.dmg
    total.avg += ret.avg
  }
  return total
}

export const details = applyStandardTeam([
  {
    title: '触发特效后攻击力',
    dmg: ({ attr, calc }) => ({ avg: calc(attr.atk) })
  }, {
    title: '「神里流·冰华」伤害',
    dmg: ({ talent }, dmg) => dmg(talent.e['技能伤害'], 'e')
  }, {
    title: '「神里流·霰步」重击',
    params: { thinIce: true },
    dmg: ({ talent }, dmg) => dmg(talent.a['重击伤害'], 'a2')
  }, {
    title: '「神里流·霜灭」单段伤害',
    params: { q: true },
    dmg: ({ talent }, dmg) => dmg(talent.q['切割伤害'], 'q')
  }, {
    title: '「神里流·霜灭」总伤',
    // 共19段切割加尾段爆炸，首段吃不到4命减防，影响不大
    params: { q: true },
    dmg: ({ talent }, dmg) => {
      const qDamage = dmg(talent.q['切割伤害'], 'q')
      const q2Damage = dmg(talent.q['绽放伤害'], 'q')
      return {
        dmg: qDamage.dmg * 19 + q2Damage.dmg,
        avg: qDamage.avg * 19 + q2Damage.avg
      };
    }
  }, {
    title: '单人站场15秒总伤',
    // 霰步 + AZ + 冰华 + 霜灭 + AZ闪循环
    params: { q: true, thinIce: true },
    dmg: (ds, dmg) => calcRotation(ds, dmg)
  },
  // 队伍伤害
  teamDetail(mainCharName, team_B, artifact_B, 'Q后重击伤害', chargedCombo, { q: true, thinIce: true, cryo_two: true }),
  teamDetail(mainCharName, team, artifact_normal, 'Q后重击伤害', chargedCombo, { q: true, thinIce: true, cryo_two: true }),
  teamDetail(mainCharName, team, artifact_normal, '15秒站场总伤', calcRotation, { q: true, thinIce: true, cryo_two: true }),
  {
    title: '当前圣遗物套装',
    dmg: ({ artis }) => ({ avg: artis, type: 'text' })
  }
])

export const mainAttr = 'atk,cpct,cdmg'
export const defDmgIdx = 2
export const consDmgKey = '单人站场15秒总伤'

export const buffs = [
  ...TeamBuff,
  {
    title: '天赋「天罪国罪镇词」：施放神里流·冰华后6秒内，普攻与重击伤害提升30%',
    data: {
      aDmg: 30,
      a2Dmg: 30
    }
  }, {
    title: '天赋「寒天宣命祝词」：神里流·霰步结束命中敌人时获得18%冰元素伤害加成',
    data: {
      dmg: 18
    }
  }, {
    title: '1命「霜杀墨染樱」：普攻或重击造成冰元素伤害时，有50%的几率使神里流·冰华的冷却时间缩减0.3秒',
    cons: 1,
  }, {
    title: '2命「三重雪关扉」：神里流·霜灭额外释放两股霜见雪关扉，各自造成原本20%的伤害',
    // 对单无作用，暂时不考虑2命效果
    cons: 2,
  }, {
    check: ({ params }) => params.q === true,
    title: '4命「盈缺流返」：神里流·霜灭命中时敌人防御力降低30%，持续6秒',
    cons: 4,
    data: {
      enemyDef: 30
    }
  }, {
    check: ({ params }) => params.thinIce === true,
    title: '6命「间水月」：每过10秒获得「薄冰舞踏」，使重击造成的伤害提高298%',
    cons: 6,
    data: {
      a2Dmg: 298
    }
  }
]
  