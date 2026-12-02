import { TeamBuff } from '../teambuffs.js'
import { teamConfig, withStdTeam } from '../util.js'
import { Config } from '#lolomi'

const mainCharName = '八重神子'

const team = ['奥黛塔', '米提亚', '尼可']
const artifact_normal = ['炉火', '天美']

const team_B = ['希诺宁', '芙宁娜', '纳西妲']
const artifact_B = ['烬城']

const config = Config.getConfig('user', 'config')
const applyStandardTeam = withStdTeam(mainCharName, team, artifact_normal, config, { isstellar: true })

/**
 * 星超导站场总伤
 * 木桩自挂冰，放杀生樱后站场普攻，5轮3A + 3次E + Q收尾
 * -- 可调参数
 * eHits        : 普通落雷次数，默认12（杀生樱约3秒一落，15秒内12次）
 * enhancedHits : 强化落雷次数，默认5（祓所之讬宣2.5秒CD，触发超导后强化）
 * eShrineHits  : 3株樱额外星超导次数，默认3（神篱之御荫，每次放E触发）
 */
const stellarRotation = ({ attr, calc, talent, cons, params }, { basic }) => {
  const skillKey = cons < 2 ? '杀生樱伤害·叁阶' : '杀生樱伤害·肆阶'
  const eHits = params.eHits ?? 12
  const enhancedHits = params.enhancedHits ?? 5
  const eShrineHits = params.eShrineHits ?? 3
  const aLoop = '一二三'.split('').reduce((acc, n) => {
    const r = basic(calc(attr.atk) * talent.a[`${n}段伤害`] / 100, 'a')
    acc.dmg += r.dmg
    acc.avg += r.avg
    return acc
  }, { dmg: 0, avg: 0 })
  const ebase = basic(calc(attr.atk) * talent.e[skillKey] / 100, 'e')
  const ePlus = basic(calc(attr.atk) * 0.8, 'e')
  const passive = basic(calc(attr.atk) * 2, '', 'stellarConduct', { dynamicCdmg: cons < 6 ? 0 : 200 })
  const eShrine = basic(calc(attr.atk) * 0.5, '', 'stellarConduct', { dynamicCdmg: cons < 6 ? 0 : 200 })
  const qHit = basic(calc(attr.atk) * talent.q['技能伤害'] / 100, 'q')
  const tHu = basic(calc(attr.atk) * talent.q['天狐霆雷伤害'] / 100 * 3, 'q')
  const eDmg = ebase.dmg * eHits + ePlus.dmg * enhancedHits
  const eAvg = ebase.avg * eHits + ePlus.avg * enhancedHits
  return {
    dmg: aLoop.dmg * 5 + eDmg + passive.dmg * enhancedHits + eShrine.dmg * eShrineHits + qHit.dmg + tHu.dmg,
    avg: aLoop.avg * 5 + eAvg + passive.avg * enhancedHits + eShrine.avg * eShrineHits + qHit.avg + tHu.avg
  }
}

export const details = applyStandardTeam([
  {
    title: '触发满特效后攻击力',
    dmg: ({ attr, calc }) => ({ avg: Math.min(calc(attr.atk)) })
  }, {
    title: ({ cons }) => `${cons < 2 ? '三' : '四'}阶「杀生樱」伤害`,
    dmg: ({ talent, cons }, dmg) => {
      const skillKey = cons < 2 ? '杀生樱伤害·叁阶' : '杀生樱伤害·肆阶'
      return dmg(talent.e[skillKey], 'e')
    }
  }, {
    title: ({ cons }) => `${cons < 2 ? '三' : '四'}阶「杀生樱」激化伤害`,
    dmg: ({ talent, cons }, dmg) => {
      const skillKey = cons < 2 ? '杀生樱伤害·叁阶' : '杀生樱伤害·肆阶'
      return dmg(talent.e[skillKey], 'e', 'aggravate')
    }
  }, {
    title: '「杀生樱」额外星超导伤害',
    params: { isstellar: true },
    dmg: ({ attr, calc, cons }, { basic }) =>
      basic(calc(attr.atk) * 2, '', 'stellarConduct', {dynamicCdmg: cons < 6 ? 0 : 200})
  }, {
    title: '「大密法·天狐显真」伤害',
    dmg: ({ talent }, dmg) => dmg(talent.q['技能伤害'], 'q')
  }, {
    title: '「天狐霆雷」额外三次总伤',
    dmg: ({ talent }, dmg) => dmg(talent.q['天狐霆雷伤害'] * 3, 'q')
  }, {
    // 前台激化站场一轮总伤
    // 默认草底：神子站场普攻 + 杀生樱落雷 + Q收尾
    // 普攻与落雷均为 3-hit/2.5s ICD、各自独立计数，Q无ICD每段均附着
    // -- 可调参数
    // aRounds   : 普攻轮数，默认5
    // eHits     : 落雷总次数，默认15(3株杀生樱各落5次)
    // eAggrHits : 落雷超激化次数，默认5
    title: '激化15秒站场总伤',
    dmg: ({ attr, calc, talent, cons, params }, { basic }) => {
      const skillKey = cons < 2 ? '杀生樱伤害·叁阶' : '杀生樱伤害·肆阶'
      const atk = calc(attr.atk)
      const aRounds = params.aRounds ?? 5
      const eHits = params.eHits ?? 15
      const eAggrHits = params.eAggrHits ?? Math.floor(eHits / 3)
      // 默认第三段普攻附着超激化
      const a1 = basic(atk * talent.a['一段伤害'] / 100, 'a')
      const a2 = basic(atk * talent.a['二段伤害'] / 100, 'a')
      const a3Aggr = basic(atk * talent.a['三段伤害'] / 100, 'a', 'aggravate')
      const aRound = {
        dmg: a1.dmg + a2.dmg + a3Aggr.dmg,
        avg: a1.avg + a2.avg + a3Aggr.avg
      }
      const e = basic(atk * talent.e[skillKey] / 100, 'e')
      const eAggr = basic(atk * talent.e[skillKey] / 100, 'e', 'aggravate')
      const eNormalHits = eHits - eAggrHits
      const qAggr = basic(atk * talent.q['技能伤害'] / 100, 'q', 'aggravate')
      const tHuAggr = basic(atk * talent.q['天狐霆雷伤害'] / 100 * 3, 'q', 'aggravate')
      return {
        dmg: aRound.dmg * aRounds + e.dmg * eNormalHits + eAggr.dmg * eAggrHits + qAggr.dmg + tHuAggr.dmg,
        avg: aRound.avg * aRounds + e.avg * eNormalHits + eAggr.avg * eAggrHits + qAggr.avg + tHuAggr.avg
      }
    }
  }, {
    title: '星超导15秒站场总伤',
    params: { isstellar: true },
    dmg: stellarRotation
  }, {
    // 队伍伤害
    // 天狐霆雷独立附着，3次超激化
    title: ({ cons }) => `${teamConfig(cons, team_B, artifact_B, mainCharName).title}「天狐显真」总伤`,
    params: ({ cons }) => ({
      ...teamConfig(cons, team_B, artifact_B).params
    }),
    dmg: ({ talent }, dmg) => {
      let Q1 = dmg(talent.q['技能伤害'], 'q', 'aggravate')
      let Q2 = dmg(talent.q['天狐霆雷伤害'], 'q', 'aggravate')
      return {
        dmg: Q1.dmg + Q2.dmg * 3,
        avg: Q1.avg + Q2.avg * 3
      }
    }
  }, {
    title: ({ cons }) => `${teamConfig(cons, team, artifact_normal, mainCharName).title} 星超导伤害`,
    params: ({ cons }) => ({
      ...teamConfig(cons, team, artifact_normal).params,
      isstellar: true
    }),
    dmg: ({ attr, calc, cons }, { basic }) =>
      basic(calc(attr.atk) * 2, '', 'stellarConduct', {dynamicCdmg: cons < 6 ? 0 : 200})
  }, {
    title: ({ cons }) => `${teamConfig(cons, team, artifact_normal, mainCharName).title} 15秒站场总伤`,
    params: ({ cons }) => ({
      ...teamConfig(cons, team, artifact_normal).params,
      isstellar: true
    }),
    dmg: stellarRotation
  }, {
    title: '当前圣遗物套装',
    dmg: ({ artis }) => ({ avg: artis, type: 'text' })
  }
])

export const defDmgIdx = 3
export const consDmgKey = '星超导15秒站场总伤'
export const mainAttr = 'atk,cpct,cdmg,mastery'

export const buffs = [
  ...TeamBuff,
  {
    title: '天赋「启蜇之祝词」：基于元素精通使杀生樱造成的伤害提升[eDmg]%',
    sort: 9,
    data: {
      eDmg: ({ attr, calc }) => calc(attr.mastery) * 0.15
    }
  }, {
    title: '天赋「祓所之讬宣」：基于攻击力80%提升下次杀生樱伤害，额外一次200%攻击力星超导伤害',
  }, {
    check: ({ params }) => params.isstellar === true,
    title: '1命「野狐供真篇」：触发超导/星超导后获得50%雷伤和50%星超导增伤',
    cons: 1,
    data: {
      dmg: 50,
      stellarConduct: 50
    }
  }, {
    title: '2命「望月吼哕声」：肆阶杀生樱提升200精通',
    cons: 2,
    data: {
      mastery: 200
    }
  }, {
    title: '4命「绯樱引雷章」：获得20%雷伤加成，元素爆发伤害提升100%',
    cons: 4,
    data: {
      dmg: 20,
      qDmg: 100
    }
  }, {
    title: '6命「大杀生咒禁」：杀生樱无视敌人60%防御力，星超导暴击伤害提升200%',
    cons: 6,
    data: {
      eIgnore: 60
    }
  }
]
