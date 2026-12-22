import { TeamBuff } from '../teambuffs.js'
import { teamDetail, bounded, sumHits } from '../util.js'

const mainCharName = '班尼特'

const team = ['茜特菈莉', '希诺宁', '尼可']
const artifact_normal = ['烬城', '天美']

const teamParams = { q: true, pyro_two: true, Xilonen_pyro: true }

const hasFieldAtk = ({ cons, params }) => cons >= 1 || bounded(params.hpPercent, 100, 0, 100) > 70

const withoutField = (ds, dmg) => {
  const { attr, talent, cons, params } = ds
  if (params.q !== true) return dmg
  const selfAtk = hasFieldAtk(ds) ? attr.atk.base * (talent.q['攻击力加成比例'] + (cons >= 1 ? 20 : 0)) / 100 : 0
  return dmg.withAttr({
    atk: { plus: attr.atk.plus - selfAtk },
    dmg: { plus: attr.dmg.plus - (cons >= 6 ? 15 : 0) }
  })
}

// 实测大招起手自身能吃到加成
const burstHit = ({ talent }, dmg, reaction = false) => dmg(talent.q['技能伤害'], 'q', reaction)

const chargedSkill = ({ talent, cons }, dmg, stage) => {
  const hits = talent.e[stage === 1 ? '一段蓄力伤害2' : '二段蓄力伤害2'].map(pct => dmg(pct, 'e'))
  if (stage === 1 && cons >= 4) hits.push(dmg(talent.e['一段蓄力伤害2'][1] * 1.35, 'e'))
  if (stage === 2) hits.push(dmg(talent.e['爆炸伤害'], 'e'))
  return sumHits(hits)
}

const tapSkillHit = ({ talent }, dmg, reaction = false) => dmg(talent.e['点按伤害'], 'e', reaction)

// https://library.keqingmains.com/characters/pyro/bennett#frames
const soloFrames = 10 * 60
const pressFrames = { next: 51, hit: 16, cdStart: 14 }
const burstFrames = { next: 53, hit: 37 }
const normalFrames = [
  ['一段伤害', 26, 13],
  ['二段伤害', 23, 9],
  ['三段伤害', 45, 13],
  ['四段伤害', 54, 25],
  ['五段伤害', 72, 24]
]

const soloRotation = (ds, dmg) => {
  const { talent, cons } = ds
  const outsideCd = 5 * 60 * 0.8
  const insideCd = ds.params.q === true ? outsideCd * 0.5 : outsideCd
  const normalElement = cons >= 6 ? false : 'phy'
  const hits = [tapSkillHit(ds, withoutField(ds, dmg))]
  if (pressFrames.next + burstFrames.hit <= soloFrames) hits.push(dmg(talent.q['技能伤害'], 'q'))
  let frame = pressFrames.next + burstFrames.next
  let nextSkill = pressFrames.cdStart + outsideCd
  let normal = 0
  while (frame < soloFrames) {
    const [key, duration, offset] = normalFrames[normal]
    if (frame + offset >= nextSkill) {
      frame = Math.max(frame, nextSkill)
      if (frame + pressFrames.hit > soloFrames) break
      hits.push(tapSkillHit(ds, dmg))
      nextSkill = frame + pressFrames.cdStart + insideCd
      frame += pressFrames.next
      normal = 0
    } else {
      if (frame + offset > soloFrames) break
      hits.push(dmg(talent.a[key], 'a', normalElement))
      frame = Math.min(frame + duration, nextSkill)
      normal = (normal + 1) % normalFrames.length
    }
  }
  return sumHits(hits)
}

export const details = [
  {
    title: '「美妙旅程」攻击力提升',
    dmg: ({ attr, talent, cons }) => ({ avg: attr.atk.base * (talent.q['攻击力加成比例'] + (cons >= 1 ? 20 : 0)) / 100 })
  }, {
    title: '「美妙旅程」单次治疗',
    dmg: ({ attr, calc, talent }, dmg) => dmg.heal(calc(attr.hp) * talent.q['持续治疗2'][0] / 100 + talent.q['持续治疗2'][1])
  }, {
    title: '「热情过载」点按伤害',
    dmg: ({ talent }, dmg) => dmg(talent.e['点按伤害'], 'e')
  }, {
    title: '「热情过载」一段蓄力总伤',
    dmg: (ds, dmg) => chargedSkill(ds, dmg, 1)
  }, {
    title: '「热情过载」二段蓄力总伤',
    dmg: (ds, dmg) => chargedSkill(ds, dmg, 2)
  }, {
    title: '「热情不灭」追击伤害',
    cons: 4,
    dmg: ({ talent }, dmg) => dmg(talent.e['一段蓄力伤害2'][1] * 1.35, 'e')
  }, {
    title: '「美妙旅程」释放伤害',
    params: { q: true },
    dmg: burstHit
  }, {
    title: '「热情过载」领域点E伤害',
    params: { q: true },
    dmg: ({ talent }, dmg) => dmg(talent.e['点按伤害'], 'e')
  }, {
    title: '「热情过载」领域点E蒸发',
    params: { q: true },
    dmg: ({ talent }, dmg) => dmg(talent.e['点按伤害'], 'e', 'vaporize')
  }, {
    title: '「热情过载」领域点E融化',
    params: { q: true },
    dmg: ({ talent }, dmg) => dmg(talent.e['点按伤害'], 'e', 'melt')
  }, {
    title: '单人10秒站场总伤',
    params: { q: true },
    dmg: soloRotation
  },
  teamDetail(mainCharName, team, artifact_normal, '领域点E融化', (ds, dmg) => tapSkillHit(ds, dmg, 'melt'), teamParams),
  teamDetail(mainCharName, team, artifact_normal, 'Q释放融化', (ds, dmg) => burstHit(ds, dmg, 'melt'), teamParams),
  { title: '当前圣遗物套装', dmg: ({ artis }) => ({ avg: artis, type: 'text' }) }
]

export const mainAttr = 'atk,dmg,cpct,cdmg'
export const defDmgIdx = 6
export const consDmgKey = '单人10秒站场总伤'
export const defParams = { q: false, hpPercent: 100 }

export const buffs = [
  ...TeamBuff,
  {
    check: ds => ds.params.q === true && hasFieldAtk(ds),
    title: '「美妙旅程」：领域内攻击力提升[atkPlus]点',
    data: {
      atkPlus: ({ attr, talent }) => attr.atk.base * talent.q['攻击力加成比例'] / 100
    }
  }, {
    title: '天赋「热情复燃」：热情过载冷却时间减少20%'
  }, {
    check: ({ params }) => params.q === true,
    title: '天赋「无畏的热血」：领域内元素战技冷却时间减少50%，二段蓄力不会击飞自身'
  }, {
    check: ({ params }) => params.q === true,
    title: '1命「冒险憧憬」：领域加攻不再受生命值限制，额外攻击力提升[atkPlus]点',
    cons: 1,
    data: {
      atkPlus: ({ attr }) => attr.atk.base * 0.2
    }
  }, {
    check: ({ params }) => bounded(params.hpPercent, 100, 0, 100) < 70,
    title: '2命「踏破绝境」：班尼特生命值低于70%时充能效率提升[recharge]%',
    cons: 2,
    data: {
      recharge: 30
    }
  }, {
    title: '4命「热情不灭」：一段蓄力可接追击，追击伤害等同为第二段的135%',
    cons: 4
  }, {
    check: ({ params }) => params.q === true,
    title: '6命「烈火与勇气」：领域内获得火元素附魔，火元素伤害加成提升[dmg]%',
    cons: 6,
    data: {
      dmg: 15
    }
  }
]
