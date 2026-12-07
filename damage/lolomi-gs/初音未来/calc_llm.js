import { TeamBuff } from '../teambuffs.js'
import { teamConfig, withStdTeam } from '../util.js'
import { Config } from '#lolomi'

const mainCharName = '初音未来'

const SWIRL_ANEMO_HITS = 8
const SWIRL_CRYO_HITS = 3
const MUSIC_MAX = 4

const team = ['奥黛塔', '沃雅妮莎', '珐露珊']
const artifact_normal = ['炉火', '千岩']

const config = Config.getConfig('user', 'config');
const applyStandardTeam = withStdTeam(mainCharName, team, artifact_normal, config, { q: true, has_music: true, music_layers: MUSIC_MAX, cryo_two: true })

const aRound = (talent, dmg) => ['一段伤害', '二段伤害', '三段伤害', '四段伤害']
  .map(key => dmg(talent.a[key], 'a'))
  .reduce((acc, hit) => ({ dmg: acc.dmg + hit.dmg, avg: acc.avg + hit.avg }), { dmg: 0, avg: 0 })

const resonanceRound = (talent, dmg) => ['一段伤害', '二段伤害', '三段伤害', '四段伤害']
  .map(key => dmg(talent.e[`音律共振·${key}`], 'e'))
  .reduce((acc, hit) => ({ dmg: acc.dmg + hit.dmg, avg: acc.avg + hit.avg }), { dmg: 0, avg: 0 })

const calcStarRotation = ({ talent, cons, attr, calc, params = {} }, dmg) => {
  const eHit = dmg(talent.e['技能伤害'], 'e')
  const qHit = dmg(talent.q['技能伤害'], 'q')
  const aSet = aRound(talent, dmg)
  const resonanceSet = resonanceRound(talent, dmg)
  const rounds = cons >= 2 ? 3 : 2
  const ca = dmg(talent.a['重击伤害'], 'a')
  const caResonance = dmg(talent.e['音律共振·重击伤害'], 'e')
  const starDirect = dmg.basic(calc(attr.atk) * talent.e['音律共振·直伤星扩散伤害'] / 100, '', 'stellarVortex')
  const swirlAnemo = dmg.reaction('starSwirlAnemo')
  const swirlCryo = params.cryo_two
    ? dmg.reaction('starSwirlCryo')
    : { dmg: 0, avg: 0 }
  return {
    dmg: eHit.dmg + qHit.dmg + (aSet.dmg + resonanceSet.dmg) * rounds + ca.dmg + caResonance.dmg
         + starDirect.dmg * (rounds + 1) + swirlAnemo.dmg * SWIRL_ANEMO_HITS + swirlCryo.dmg * SWIRL_CRYO_HITS,
    avg: eHit.avg + qHit.avg + (aSet.avg + resonanceSet.avg) * rounds + ca.avg + caResonance.avg
         + starDirect.avg * (rounds + 1) + swirlAnemo.avg * SWIRL_ANEMO_HITS + swirlCryo.avg * SWIRL_CRYO_HITS
  }
}

export const details = applyStandardTeam([
  {
    title: '触发特效后攻击力',
    dmg: ({ attr, calc }) => ({ avg: calc(attr.atk) })
  }, {
    title: '满层「音律」队伍攻击力提升',
    dmg: ({ cons, talent }) => ({ avg: `${+(talent.q['音律·每层攻击提升'] * MUSIC_MAX * (cons >= 6 ? 1.5 : 1)).toFixed(2)}%`, type: 'text' })
  }, {
    title: '满层「音律」队伍精通提升',
    dmg: ({ cons, talent }) => ({ avg: `${+(talent.q['音律·每层精通提升'] * MUSIC_MAX * (cons >= 6 ? 1.5 : 1)).toFixed(2)}`, type: 'text' })
  }, {
    title: '满层「音律」队伍星扩散增伤',
    dmg: ({ cons, talent }) => ({ avg: `${+(talent.q['音律·每层星扩散增伤'] * MUSIC_MAX * (cons >= 6 ? 1.5 : 1)).toFixed(2)}%`, type: 'text' })
  }, {
    title: '「音律共振」减抗',
    dmg: ({ talent }) => ({ avg: `${talent.e['音律共振·抗性降低']}%`, type: 'text' })
  }, {
    title: '「音阶协奏」扩散回复生命',
    dmg: ({ attr, calc }, { heal }) => heal(calc(attr.atk) * 30 / 100)
  }, {
    title: '1命满层「音律」队伍爆伤提升',
    cons: 1,
    dmg: () => ({ avg: `${MUSIC_MAX * 15}%`, type: 'text' })
  }, {
    title: '4命队伍暴击率提升',
    cons: 4,
    dmg: () => ({ avg: '15%', type: 'text' })
  }, {
    title: '「音律剑舞·未来节拍」四段总伤',
    dmg: ({ talent }, dmg) => aRound(talent, dmg)
  }, {
    title: '「音波共鸣·葱绿绽放」技能伤害',
    dmg: ({ talent }, dmg) => dmg(talent.e['技能伤害'], 'e')
  }, {
    title: '「传世音律·千本樱」技能伤害',
    params: { q: true },
    dmg: ({ talent }, dmg) => dmg(talent.q['技能伤害'], 'q')
  }, {
    title: '站场10秒总伤',
    params: { q: true, has_music: true, music_layers: MUSIC_MAX },
    dmg: (ds, dmg) => calcStarRotation(ds, dmg)
  }, {
    title: ({ cons }) => `${teamConfig(cons, team, artifact_normal, mainCharName).title}站场10秒总伤`,
    params: ({ cons }) => ({
      ...teamConfig(cons, team, artifact_normal).params,
      q: true, has_music: true, music_layers: MUSIC_MAX, cryo_two: true
    }),
    dmg: (ds, dmg) => calcStarRotation(ds, dmg)
  }, {
    title: '当前圣遗物套装',
    dmg: ({ artis }) => ({ avg: artis, type: 'text' })
  }
])

export const defDmgIdx = 10
export const consDmgKey = '站场10秒总伤'
export const mainAttr = 'atk,cpct,cdmg,mastery'

export const buffs = [
  ...TeamBuff,
  {
    check: ({ params }) => params.q === true,
    title: '「传世音律·千本樱」：领域内满层「音律」时，队伍攻击力提升[atkPct]%，元素精通提升[mastery]',
    data: {
      atkPct: ({ cons, talent }) => talent.q['音律·每层攻击提升'] * MUSIC_MAX * (cons >= 6 ? 1.5 : 1),
      mastery: ({ cons, talent }) => talent.q['音律·每层精通提升'] * MUSIC_MAX * (cons >= 6 ? 1.5 : 1)
    }
  }, {
    title: '被动「音阶协奏」：每层「音律」使队伍星扩散伤害提升[stellarVortex]%',
    sort: 9,
    data: {
      stellarVortex: ({ cons, talent, params }) => talent.q['音律·每层星扩散增伤'] * (params.music_layers ?? 0) * (cons >= 6 ? 1.5 : 1),
      starSwirlAnemo: ({ cons, talent, params }) => talent.q['音律·每层星扩散增伤'] * (params.music_layers ?? 0) * (cons >= 6 ? 1.5 : 1),
      starSwirlCryo: ({ cons, talent, params }) => talent.q['音律·每层星扩散增伤'] * (params.music_layers ?? 0) * (cons >= 6 ? 1.5 : 1)
    }
  }, {
    check: ({ params }) => params.has_music === true,
    title: '「音律共振」：共振期间降低敌人[kx]%抗性',
    data: {
      kx: ({ talent }) => talent.e['音律共振·抗性降低']
    }
  }, {
    title: '1命「节拍之心·音律起」：每层「音律」使暴击伤害提升[cdmg]%',
    cons: 1,
    data: {
      cdmg: ({ params }) => (params.music_layers ?? 0) * 15
    }
  }, {
    title: '4命「世界第一公主殿下的祝福」：拥有「音律」时，队伍暴击率提升[cpct]%',
    cons: 4,
    data: {
      cpct: ({ params }) => params.has_music ? 15 : 0
    }
  }, {
    title: '6命「VOCALOID永恒旋律」：拥有「音律」时，自身暴击伤害提升[cdmg]%',
    cons: 6,
    data: {
      cdmg: ({ params }) => params.has_music ? 100 : 0
    }
  }
]
