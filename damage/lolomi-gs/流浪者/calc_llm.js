import { TeamBuff, LIMITED_PLUS } from '../teambuffs.js'
import { withStdTeam, teamDetail } from '../util.js'
import { Config } from '#lolomi'

const mainCharName = '流浪者'

const team = ['珐露珊', '杜林', '尼可']
const artifact_normal = ['千岩', '天美']

const config = Config.getConfig('user', 'config')
const applyStandardTeam = withStdTeam(mainCharName, team, artifact_normal, config)

/**
 * 低命 AAZ 循环，满命全程普攻
 */
const BASE_T = { a: 0.66, a2: 1.18 }
const refineIdx = (ds) => Math.max(0, Math.min(4, Math.floor(ds.refine ?? 0)))
const weaponSpd = (ds) =>
  (ds.weapon?.name || ds.attr?.weapon?.name) === '图莱杜拉的回忆' ? [10, 12.5, 15, 17.5, 20][refineIdx(ds)] : 0
const pavilionSpd = (ds) => (ds.artis?.['沙上楼阁史话'] >= 4 ? 10 : 0)
const spdAuto = (ds, cons) => Math.min(60, (cons >= 1 ? 10 : 0) + weaponSpd(ds) + pavilionSpd(ds))
const spdCharged = (cons) => Math.min(60, cons >= 1 ? 10 : 0)
const flightWindow = (cons) => cons >= 6 ? 12 : 10

const buildSlots = (windowSec, cycle, durOf) => {
  const slots = []
  let t = 0, i = 0
  for (;;) {
    const slot = cycle[i % cycle.length]
    const dur = durOf(slot)
    if (t + dur > windowSec) break
    t += dur
    slots.push(slot)
    i++
  }
  return slots
}

const flightModel = (ds, dmg) => {
  const { talent, cons, attr, calc, params } = ds
  const c6 = cons >= 6
  const aHit = dmg(talent.a['一段伤害'], 'a')
  const a2Hit = dmg(talent.a['重击伤害'], 'a2')
  const a6 = { dmg: aHit.dmg * 0.4, avg: aHit.avg * 0.4 }
  const eHit = dmg(talent.e['技能伤害'], 'e')
  const qHit = dmg(talent.q['技能伤害'], 'q')

  // 攻速折算
  const spdA = spdAuto(ds, cons), spdA2 = spdCharged(cons)
  const durOf = (slot) => BASE_T[slot] / (1 + (slot === 'a' ? spdA : spdA2) / 100)
  const slots = buildSlots(flightWindow(cons), c6 ? ['a'] : ['a', 'a', 'a2'], durOf)
  const aCount = slots.filter((s) => s === 'a').length

  const arrowPct = 35 + (cons >= 1 ? 25 : 0)
  const judgeHits = c6 ? aCount * 2 : slots.length
  const volley = Math.max(1, Math.round(judgeHits / (c6 ? 10 : 8)))
  const arrow = dmg.basic(calc(attr.atk) * arrowPct / 100, '')
  const arrowTotal = { dmg: arrow.dmg * 4 * volley, avg: arrow.avg * 4 * volley }

  const hitOf = { a: aHit, a2: a2Hit }
  const seq = [{ slot: 'e', hit: eHit }]
  for (const slot of slots) {
    seq.push({ slot, hit: hitOf[slot] })
    if (c6 && slot === 'a') seq.push({ slot: 'a', hit: a6 })
  }
  seq.push({ slot: 'q', hit: qHit })

  const total = seq.reduce((acc, { hit }) => ({ dmg: acc.dmg + hit.dmg, avg: acc.avg + hit.avg }),
    { dmg: arrowTotal.dmg, avg: arrowTotal.avg })

  for (const lim of [LIMITED_PLUS.Nicole, LIMITED_PLUS.Durin]) {
    const limPlus = lim.plus({ params })
    if (!limPlus) continue
    let remain = typeof lim.limit === 'function' ? lim.limit({ params }) : lim.limit
    const over = { a: 0, a2: 0, e: 0, q: 0 }
    for (const { slot } of seq) {
      const covered = Math.min(1, Math.max(0, remain))
      over[slot] += 1 - covered
      remain -= covered
    }
    const slotPlus = (k) => attr[k] ? attr[k].plus : 0
    for (const k of ['a', 'a2', 'e', 'q']) {
      if (!over[k]) continue
      const sp = slotPlus(k)
      if (!sp) continue
      const unit = dmg.basic(0, k)
      const sub = limPlus / sp * over[k]
      total.dmg -= unit.dmg * sub
      total.avg -= unit.avg * sub
    }
  }
  return total
}

export const details = applyStandardTeam([
  {
    title: '触发特效后攻击力',
    dmg: ({ attr, calc }) => ({ avg: calc(attr.atk) })
  }, {
    title: '触发特效后攻速加成',
    dmg: (ds) => ({ avg: `${spdAuto(ds, ds.cons)}%`, type: 'text' })
  }, {
    title: '「羽画·风姿华歌」释放伤害',
    dmg: ({ talent }, dmg) => dmg(talent.e['技能伤害'], 'e')
  }, {
    title: '「空居·不生断」单段伤害',
    dmg: ({ talent }, dmg) => dmg(talent.a['一段伤害'], 'a')
  }, {
    title: '「空居·刀风界」单次伤害',
    dmg: ({ talent }, dmg) => dmg(talent.a['重击伤害'], 'a2')
  }, {
    title: '「狂言·式乐五番」满层伤害',
    dmg: ({ talent }, dmg) => dmg(talent.q['技能伤害'], 'q')
  }, {
    title: '「倾落风矢」4枚总伤',
    dmg: ({ attr, calc, cons }, { basic }) => {
      const pct = 35 + (cons >= 1 ? 25 : 0)
      const one = basic(calc(attr.atk) * pct / 100, '')
      return { dmg: one.dmg * 4, avg: one.avg * 4 }
    }
  }, {
    title: '纯单人滞空总伤',
    params: { noColor: true },
    dmg: (ds, dmg) => flightModel(ds, dmg)
  }, {
    title: '伪单人滞空总伤',
    dmg: (ds, dmg) => flightModel(ds, dmg)
  },
  teamDetail(mainCharName, team, artifact_normal, '「空居·不生断」', ({ talent }, dmg) => dmg(talent.a['一段伤害'], 'a')),
  teamDetail(mainCharName, team, artifact_normal, '「空居·刀风界」', ({ talent }, dmg) => dmg(talent.a['重击伤害'], 'a2')),
  teamDetail(mainCharName, team, artifact_normal, '一轮滞空总伤', (ds, dmg) => flightModel(ds, dmg)),
  {
    title: '当前圣遗物套装',
    dmg: ({ artis }) => ({ avg: artis, type: 'text' })
  }
])

export const defDmgIdx = 3
export const consDmgKey = '伪单人滞空总伤'
export const mainAttr = 'atk,dmg,cpct,cdmg'

export const buffs = [
  ...TeamBuff,
  {
    title: '「羽画·风姿华歌」：优风倾姿下空居·不生断造成原本[_aMulti]%的普攻伤害；空居·刀风界，造成原本[_a2Multi]%的重击伤害',
    data: {
      _aMulti: ({ talent }) => talent.e['空居·不生断伤害'],
      _a2Multi: ({ talent }) => talent.e['空居·刀风界伤害'],
      aMulti: ({ talent }) => talent.e['空居·不生断伤害'] - 100,
      a2Multi: ({ talent }) => talent.e['空居·刀风界伤害'] - 100
    }
  }, {
    check: ({ params }) => params.noColor !== true,
    title: '天赋「拾玉得花」：默认染火，攻击力提升[atkPct]%',
    data: {
      atkPct: 30
    }
  }, {
    check: ({ cons, params }) => cons >= 4 && params.noColor !== true,
    title: '天赋「拾玉得花」：4命默认额外染冰，暴击率提升[cpct]%',
    cons: 4,
    data: {
      cpct: 20
    }
  }, {
    title: '1命「初番·茂风流羽行」：空居·不生断与刀风界攻速提升10%，风矢额外造成25%攻击力',
    cons: 1
  }, {
    title: '2命「二番·箙岛廓白浪」：元素爆发伤害至多提升[qDmg]%',
    cons: 2,
    data: {
      qDmg: 200
    }
  }, {
    title: '4命「四番·花月歌浮舟」：染色上限提升至3种，默认触发染火和染冰',
    cons: 4
  }, {
    title: '6命「祝言·霞幕倾松风」：空居·不生断追加一次40%伤害，空居力低于40点时恢复4点',
    cons: 6
  }
]
