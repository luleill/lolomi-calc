import { TeamBuff, LIMITED_PLUS } from '../teambuffs.js'
import { teamConfig, teamDetail, withStdTeam, bounded, sumHits } from '../util.js'
import { Config } from '#lolomi'

const mainCharName = '迪奥娜'
// 迪奥娜如果作为主C的话还是以传统冰伤站场重击为主，Q领域内减重击蓄力速射可玩
const team = ['爱可菲', '沃雅妮莎', '芙宁娜']
const artifact_normal = ['千岩']

const DRIVER_PARAMS = { cryo_two: true, qTicks: 6, eClaws: 5, coordClaws: 0 }
const config = Config.getConfig('user', 'config')
const applyStandardTeam = withStdTeam(mainCharName, team, artifact_normal, config, DRIVER_PARAMS)

/**
 * 站场15秒
 * 长E起手 → Q释放+领域持续 → 领域内站场重击
 * eClaws    : 冻冻猫猫爪枚数，点按2/长按5，默认长按
 * qTicks    : 领域持续伤害次数，每2秒一跳默认6
 * caCount   : 重击次数，4命以下默认6次/2.0秒一次，4命以上领域内-60%蓄力默认8次/1.5秒一次
 * coordClaws: 被动「珍选秘藏」协同猫爪，需队伍触发超导/扩散，冻结队默认0
 * 时间预算：长按E 0.7 + Q 1.5 重击输出窗口约12.8秒 ≈ 15秒站场
 */
const rotationHits = ({ talent, params, cons }) => {
  const eClaws = bounded(params.eClaws, 5, 0, 5)
  const qTicks = bounded(params.qTicks, 6, 0, 6)
  const caPerShot = cons >= 4 ? 1.5 : 2.0
  const caCount = bounded(params.caCount, Math.floor(12.8 / caPerShot), 0, 12)
  const coordClaws = bounded(params.coordClaws, 0, 0, 6)
  const claw = talent.e['猫爪伤害']
  const hits = []
  for (let i = 0; i < eClaws; i++) hits.push({ pct: claw, slot: 'e' })
  hits.push({ pct: talent.q['技能伤害'], slot: 'q' })
  for (let i = 0; i < qTicks; i++) hits.push({ pct: talent.q['领域持续伤害'], slot: 'q' })
  for (let i = 0; i < caCount; i++) hits.push({ pct: talent.a['满蓄力瞄准射击'], slot: 'a2' })
  for (let i = 0; i < coordClaws; i++) hits.push({ pct: claw, slot: 'e' })
  return hits
}

const PLUS_SOURCES = [
  { name: 'Escoffier', slots: ['e', 'q', 'a2'], element: '冰' },
  { name: 'Vodyanitsa', slots: ['e', 'q', 'a2'], element: '冰' }
]

const makeLimitedOver = (plus, limit, slots) => {
  let remain = limit
  return (slot) => {
    if (!plus || !slots.includes(slot)) return 0
    const covered = Math.min(1, Math.max(0, remain))
    remain -= covered
    return plus * (1 - covered)
  }
}

const limitOf = (limit, ctx) => typeof limit === 'function' ? limit(ctx) : limit

const makeOver = (ds) => {
  const list = PLUS_SOURCES.map(({ name, slots, element }) => {
    const source = LIMITED_PLUS[name]
    const ctx = { ...ds, element }
    return makeLimitedOver(source.plus(ctx), limitOf(source.limit, ctx), slots)
  })
  return (slot) => list.reduce((sum, over) => sum + over(slot), 0)
}

const calcStation = (ds, dmg) => {
  const { attr } = ds
  const over = makeOver(ds)
  const variants = new Map()
  return sumHits(rotationHits(ds).map((h) => {
    const sub = over(h.slot)
    const key = `${h.slot}:${sub}`
    if (!variants.has(key)) {
      variants.set(key, sub > 0
        ? dmg.withAttr({ [h.slot]: { plus: (attr[h.slot]?.plus || 0) - sub } })
        : dmg)
    }
    return variants.get(key)(h.pct, h.slot, h.ele || false)
  }))
}

export const details = applyStandardTeam([
  {
    title: '「猫爪冻冻」长按护盾吸收量',
    dmg: ({ attr, calc, talent, cons }) => {
      const [pct, flat] = talent.e['护盾基础吸收量2']
      const mult = 1.75 * (cons >= 2 ? 1.15 : 1)
      return { avg: Math.round((calc(attr.hp) * pct / 100 + flat) * mult), type: 'text' }
    }
  }, {
    title: '「最烈特调」单跳治疗量',
    dmg: ({ attr, calc, talent }) => {
      const [pct, flat] = talent.q['持续治疗量2']
      return { avg: Math.round(calc(attr.hp) * pct / 100 + flat), type: 'text' }
    }
  }, {
    title: '重击伤害',
    dmg: ({ talent }, dmg) => dmg(talent.a['满蓄力瞄准射击'], 'a2')
  }, {
    title: '「猫爪冻冻」点按2爪伤害',
    dmg: ({ talent }, dmg) => sumHits([0, 1].map(() => dmg(talent.e['猫爪伤害'], 'e')))
  }, {
    title: '「猫爪冻冻」长按5爪伤害',
    dmg: ({ talent }, dmg) => sumHits([0, 1, 2, 3, 4].map(() => dmg(talent.e['猫爪伤害'], 'e')))
  }, {
    title: '「最烈特调」释放伤害',
    dmg: ({ talent }, dmg) => dmg(talent.q['技能伤害'], 'q')
  }, {
    title: '「最烈特调」领域持续伤害',
    dmg: ({ talent }, dmg) => dmg(talent.q['领域持续伤害'], 'q')
  }, {
    title: '单人站场15秒总伤',
    params: () => ({ ...DRIVER_PARAMS }),
    dmg: (ds, dmg) => calcStation(ds, dmg)
  }, {
    ...teamDetail(mainCharName, team, artifact_normal, '长按猫爪伤害', ({ talent }, dmg) => sumHits([0, 1, 2, 3, 4].map(() => dmg(talent.e['猫爪伤害'], 'e'))), DRIVER_PARAMS)
  }, {
    ...teamDetail(mainCharName, team, artifact_normal, '重击伤害', ({ talent }, dmg) => dmg(talent.a['满蓄力瞄准射击'], 'a2'), DRIVER_PARAMS)
  }, {
    ...teamDetail(mainCharName, team, artifact_normal, '站场15秒总伤', calcStation, DRIVER_PARAMS)
  }, {
    title: '当前圣遗物套装',
    dmg: ({ artis }) => ({ avg: artis, type: 'text' })
  }
])

export const defDmgIdx = 4
export const consDmgKey = '单人站场15秒总伤'
export const mainAttr = 'atk,cpct,cdmg'

export const buffs = [
  ...TeamBuff,
  {
    title: '2命「猫爪冰摇」：猫爪冻冻伤害提升[eDmg]%，护盾吸收量提升15%',
    cons: 2,
    data: { 
      eDmg: 15 
    }
  }, {
    title: '4命「「酒业杀手」」：最烈特调领域内瞄准射击蓄力时间减少60%',
    cons: 4
  }, {
    title: '6命「猫尾打烊之时」：生命值上限提升[hpPct]%，超导，冰扩散，星烁伤害提升[stellarConduct]%。领域内半血以下受治疗加成提升30%，半血以上精通提升[mastery]',
    cons: 6,
    data: {
      hpPct: 25,
      mastery: 200,
      stellarConduct: 40,
      starSwirlCryo: 40,
      starSwirlAnemo: 40,
      stellarVortex: 40
    }
  }
]
