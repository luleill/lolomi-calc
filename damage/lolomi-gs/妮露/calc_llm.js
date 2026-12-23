import { TeamBuff, LIMITED_PLUS } from '../teambuffs.js'
import { teamConfig, withStdTeam, teamDetail } from '../util.js'
import { Config } from '#lolomi'

const mainCharName = '妮露'

const team = ['茜特菈莉', '沃雅妮莎', '芙宁娜']
const artifact_normal = ['烬城']
const teamParams = {
  hydro_two: true
}

const team_B = ['纳西妲', '菈乌玛', '哥伦比娅']
const artifact_B = ['草套', '夜歌']
const teamBParams = {
  isbloom: true, hydro_two: true, dendro_two: true,
  hydro_count: 2, dendro_count: 2, Moonsign: 2
}

const config = Config.getConfig('user', 'config')
const applyStandardTeam = withStdTeam(mainCharName, team, artifact_normal, config, teamParams)

const hasKhajNisut = ({ weapon, attr }) => (weapon?.name || attr?.weapon?.name) === '圣显之钥'

const makeLimitedOver = (plus, limit, slots) => {
  let remain = limit
  return (slot) => {
    if (!plus || !slots.includes(slot)) return 0
    const covered = Math.min(1, Math.max(0, remain))
    remain -= covered
    return plus * (1 - covered)
  }
}

// 剑舞步6轮 + Q收尾，四命Q增伤持续8秒
// 收尾时增伤效果实测刚好掉了，默认还是吃到4命增伤，可调整开关 nilou_c4_q
const eqRotation = (ds, calcApi) => {
  const { talent, attr, calc, cons, params } = ds
  const hp = calc(attr.hp)
  const moonDmg = cons >= 1 ? 65 : 0
  const combos = Math.max(1, Math.min(8, params.sword_combos ?? 6))
  const ctx = { params, element: '水' }
  const citlaliOver = makeLimitedOver(LIMITED_PLUS.Citlali.plus(ctx), LIMITED_PLUS.Citlali.limit, ['e', 'q'])
  const vodyaOver = makeLimitedOver(LIMITED_PLUS.Vodyanitsa.plus(ctx), LIMITED_PLUS.Vodyanitsa.limit, ['e', 'q'])
  const variants = new Map()
  const hit = (num, slot, dynamic) => {
    const over = citlaliOver(slot) + vodyaOver(slot)
    let api = calcApi
    if (over > 0) {
      const key = slot + ':' + Math.round(over)
      if (!variants.has(key)) variants.set(key, calcApi.withAttr({ [slot]: { plus: (attr[slot]?.plus || 0) - over } }))
      api = variants.get(key)
    }
    return dynamic ? api.basic(num, slot, false, dynamic) : api.basic(num, slot)
  }
  const s1 = hp * talent.e['剑舞步/旋舞步一段伤害2'][0] / 100
  const s2 = hp * talent.e['剑舞步/旋舞步二段伤害2'][0] / 100
  const moon = hp * talent.e['水月/水轮伤害2'][0] / 100
  const total = { dmg: 0, avg: 0 }
  const add = (r) => { total.dmg += r.dmg; total.avg += r.avg }
  add(hit(hp * talent.e['技能伤害'] / 100, 'e'))
  for (let i = 0; i < combos; i++) {
    add(hit(s1, 'e'))
    add(hit(s2, 'e'))
    add(hit(moon, 'e', { dynamicDmg: moonDmg }))
  }
  add(hit(hp * talent.q['技能伤害'] / 100, 'q'))
  add(hit(hp * talent.q['永世流沔伤害'] / 100, 'q'))
  return total
}
const bloomEntry = ({}, { reaction }) => reaction('bloom')

const moonEntry = ({ talent, attr, calc, cons }, { basic }) => {
  const hp = calc(attr.hp)
  return basic(hp * talent.e['水月/水轮伤害2'][0] / 100, 'e', false, { dynamicDmg: cons >= 1 ? 65 : 0 })
}

export const details = applyStandardTeam([
  {
    title: '触发特效后生命值',
    dmg: ({ attr, calc }) => ({ avg: calc(attr.hp) })
  }, {
    title: '6命暴击率提升',
    check: ({ cons, ...ds }) => cons >= 6 && hasKhajNisut(ds),
    dmg: ({ attr, calc }) => ({ avg: Math.min(30, calc(attr.hp) / 1000 * 0.6).toFixed(1) + '%', type: 'text' })
  }, {
    title: '6命爆伤提升',
    check: ({ cons, ...ds }) => cons >= 6 && hasKhajNisut(ds),
    dmg: ({ attr, calc }) => ({ avg: Math.min(60, calc(attr.hp) / 1000 * 1.2).toFixed(1) + '%', type: 'text' })
  }, {
    title: '「圣显之钥」全队精通加成',
    check: hasKhajNisut,
    dmg: ({ attr, calc }) => ({ avg: Math.floor(calc(attr.hp) * (0.2 + 0.05 * (attr.refine ?? 0)) / 100), type: 'text' })
  }, {
    title: '「剑舞步」水月伤害',
    check: hasKhajNisut,
    dmg: ({ talent, attr, calc, cons }, { basic }) => {
      const hp = calc(attr.hp)
      return basic(hp * talent.e['水月/水轮伤害2'][0] / 100, 'e', false, { dynamicDmg: cons >= 1 ? 65 : 0 })
    }
  }, {
    title: '「剑舞步」三段总伤',
    dmg: ({ talent, attr, calc, cons }, { basic }) => {
      const hp = calc(attr.hp)
      const s1 = basic(hp * talent.e['剑舞步/旋舞步一段伤害2'][0] / 100, 'e')
      const s2 = basic(hp * talent.e['剑舞步/旋舞步二段伤害2'][0] / 100, 'e')
      const moon = basic(hp * talent.e['水月/水轮伤害2'][0] / 100, 'e', false, { dynamicDmg: cons >= 1 ? 65 : 0 })
      return { dmg: s1.dmg + s2.dmg + moon.dmg, avg: s1.avg + s2.avg + moon.avg }
    }
  }, {
    title: '「剑舞步」水月蒸发',
    check: hasKhajNisut,
    dmg: ({ talent, attr, calc, cons }, { basic }) => {
      const hp = calc(attr.hp)
      return basic(hp * talent.e['水月/水轮伤害2'][0] / 100, 'e', 'vaporize', { dynamicDmg: cons >= 1 ? 65 : 0 })
    }
  }, {
    title: '「浮莲舞步·远梦聆泉」伤害',
    check: hasKhajNisut,
    dmg: ({ talent, attr, calc }, { basic }) => {
      const hp = calc(attr.hp)
      return basic(hp * talent.q['技能伤害'] / 100, 'q')
    }
  }, {
    title: '「永世流沔」伤害',
    check: hasKhajNisut,
    dmg: ({ talent, attr, calc }, { basic }) => {
      const hp = calc(attr.hp)
      return basic(hp * talent.q['永世流沔伤害'] / 100, 'q')
    }
  }, {
    title: '「浮莲舞步·远梦聆泉」总伤',
    dmg: ({ talent, attr, calc }, { basic }) => {
      const hp = calc(attr.hp)
      return basic(hp * (talent.q['技能伤害'] + talent.q['永世流沔伤害']) / 100, 'q')
    }
  }, {
    title: '「剑舞步」站场总伤',
    dmg: eqRotation
  }, {
    title: '丰穰之核伤害',
    params: { isbloom: true },
    dmg: bloomEntry
  },
  teamDetail(mainCharName, team_B, artifact_B, '丰穰之核伤害', bloomEntry, teamBParams),
  teamDetail(mainCharName, team, artifact_normal, '水月伤害', moonEntry, teamParams),
  teamDetail(mainCharName, team, artifact_normal, '站场总伤', eqRotation, teamParams),
  {
    title: '当前圣遗物套装',
    dmg: ({ artis }) => ({ avg: artis, type: 'text' })
  }
])

export const mainAttr = 'hp,cpct,cdmg,mastery'
export const defDmgIdx = 4
export const consDmgKey = '「剑舞步」站场总伤'
// 4命大招增伤开关：站场总伤Q收尾时吃到增伤，实际测试大概率是吃不到的，可调整为关验证总伤
export const defParams = { nilou_c4_q: true }

export const buffs = [
  ...TeamBuff,
  {
    check: ({ params }) => params.isbloom === true,
    title: '天赋「折旋落英之庭」：纯水草队元素精通提升100',
    data: {
      mastery: 100
    }
  }, {
    check: ({ params }) => params.isbloom === true,
    title: '天赋「翩舞永世之梦」：基于生命值超过30000的部分提高丰穰之核伤害[bloom]%',
    sort: 9,
    data: {
      bloom: ({ attr, calc }) => {
        const hp = calc(attr.hp)
        return hp <= 30000 ? 0 : Math.min(400, (hp - 30000) / 1000 * 9)
      }
    }
  }, {
    title: '1命「却月的轻舞」：水月伤害提升65%，净天水环持续延长6秒',
    cons: 1
  }, {
    check: ({ params }) => params.isbloom === true,
    title: '2命「星天的花雨」：金杯的丰馈下敌人水草抗性降低35%',
    cons: 2,
    data: {
      kx: 35
    }
  }, {
    title: '4命「挽漪的节音」：第三段舞步命中后回复15点能量，元素爆发伤害提升[qDmg]%',
    cons: 4,
    check: ({ params }) => params.nilou_c4_q !== false,
    data: {
      qDmg: 50
    }
  }, {
    title: '6命「断霜的弦歌」：暴击率提升[cpct]%，暴击伤害提升[cdmg]%',
    cons: 6,
    sort: 9,
    data: {
      cpct: ({ attr, calc }) => Math.min(30, calc(attr.hp) / 1000 * 0.6),
      cdmg: ({ attr, calc }) => Math.min(60, calc(attr.hp) / 1000 * 1.2)
    }
  }
]
