import { TeamBuff, LIMITED_PLUS } from '../teambuffs.js'
import { withStdTeam, bounded, teamDetail } from '../util.js'
import { Config } from '#lolomi'

const mainCharName = '萍末'

const team = ['钟离', '沃雅妮莎', '茜特菈莉']
const artifact_normal = ['千岩', '烬城']

const config = Config.getConfig('user', 'config');
const applyStandardTeam = withStdTeam(mainCharName, team, artifact_normal, config, { hydro_two: true, elementCount: 3 })

const resolveDmg = (calcApi) => (typeof calcApi === 'function' ? calcApi : calcApi?.dmg)
const resolveBasic = (calcApi) => calcApi?.basic

const hasHeyi = (params = {}) => params.qixuan_heyi !== false

// 涤尘
const dichenPlus = (row) => ({ talent, attr, calc, cons }) => {
  const cap = cons >= 1 ? 3000 : (talent.e['涤尘利用攻击力上限'] ?? 2500)
  return Math.min(calc(attr.atk), cap) * talent.e[row] / 100 * (cons >= 2 ? 1.5 : 1)
}

const rotationDmg = (ds, calcApi) => {
  const { talent, attr, calc, cons, params } = ds
  const dmg = resolveDmg(calcApi)
  const basic = resolveBasic(calcApi)
  const liyue = Math.min(2, bounded(params.liyue, 0, 0, 2))
  const windowSec = 15
  // 元虚供给：基础创造每3.2秒一枚
  const supplyN = Math.floor(windowSec / (3.2 - 0.4 * liyue))
  const pavilionN = params.pavilion_times ?? 2
  const lotusN = params.lotus_times ?? Math.max(0, Math.min(Math.floor(windowSec / (3 - 0.4 * liyue)), supplyN - pavilionN))
  const qinN = params.qin_times ?? Math.floor(windowSec / (3.4 - 0.4 * liyue))
  const rounds = bounded(params.normal_rounds, 4, 0, 10)
  const dichenOn = params.dichen !== false
  const dichenA = dichenOn ? dichenPlus('普攻重击下落攻击伤害提升')({ talent, attr, calc, cons }) : 0
  let boosted = dichenOn ? Math.min(3 + lotusN + pavilionN + qinN, rounds * 5) : 0
  const quotas = ['Vodyanitsa', 'Citlali'].map((key) => {
    const src = LIMITED_PLUS[key]
    const plus = (typeof src.plus === 'function' ? src.plus(ds) : src.plus) || 0
    const limit = typeof src.limit === 'function' ? src.limit(ds) : src.limit
    return { plus, left: plus > 0 ? Math.floor(bounded(params[`${key.toLowerCase()}_hits`], limit, 0, limit)) : 0 }
  })
  const quotaAll = quotas.reduce((sum, q) => sum + q.plus, 0)
  const hits = [
    { t: 0, slot: 'e', pct: talent.e['技能伤害'] },
    { t: 0.5, slot: 'q', pct: talent.q['技能伤害'] }
  ]
  for (let k = 1; k <= qinN; k++) hits.push({ t: 0.5 + k * (3.4 - 0.4 * liyue), slot: 'e', pct: talent.q['树下琴伤害'] })
  for (let k = 1; k <= lotusN + pavilionN; k++) hits.push({ t: k * (3.2 - 0.4 * liyue) + 0.3, slot: 'e', pct: talent.q['池中荷伤害'] })
  for (let i = 0; i < rounds * 5; i++) hits.push({ t: 1 + i * 0.68, slot: 'a', pct: talent.a[`${'一二三四五'[i % 5]}段伤害`], ni: i })
  hits.sort((x, y) => x.t - y.t)
  const total = { dmg: 0, avg: 0 }
  for (const h of hits) {
    let coveredSum = 0
    for (const q of quotas) {
      if (q.plus > 0 && q.left > 0) {
        coveredSum += q.plus
        q.left -= 1
      }
    }
    const plus = (attr[h.slot]?.plus || 0) - quotaAll + coveredSum
    const withDichen = h.slot === 'a' && boosted-- > 0 ? dichenA : 0
    const fn = calcApi.withAttr ? calcApi.withAttr({ [h.slot]: { plus: plus + withDichen } }) : dmg
    const hit = fn(h.pct, h.slot)
    total.dmg += hit.dmg
    total.avg += hit.avg
    if (h.ni !== undefined && cons >= 6 && h.ni < 7) {
      const fn2 = calcApi.withAttr ? calcApi.withAttr({ [h.slot]: { plus } }) : null
      const infused = fn2 ? fn2.basic(calc(attr.atk) * 3.6, 'a') : basic(calc(attr.atk) * 3.6, 'a')
      total.dmg += infused.dmg
      total.avg += infused.avg
    }
  }
  return total
}

export const details = applyStandardTeam([
  {
    title: '触发特效后攻击力',
    dmg: ({ attr, calc }) => ({ avg: Math.min(calc(attr.atk)) })
  }, {
    title: '「存服真景」全队元素增伤',
    dmg: ({ attr, calc }) => ({ avg: `${Math.round(Math.min(40, calc(attr.atk) / 100 * 1.6) * 10) / 10}%`, type: 'text' })
  }, {
    title: '「小合仪」涤尘基础值增伤',
    dmg: (ds) => ({ avg: `${Math.round(dichenPlus('普攻重击下落攻击伤害提升')(ds))}`, type: 'text' })
  }, {
    title: '「大合仪」提供攻击增益',
    check: ({ params }) => hasHeyi(params),
    dmg: () => ({ avg: '30%', type: 'text' })
  }, {
    title: '4命提供减防增益',
    cons: 4,
    dmg: () => ({ avg: '30%', type: 'text' })
  }, {
    title: '6命提供暴伤增益',
    cons: 6,
    dmg: () => ({ avg: '100%', type: 'text' })
  }, {
    title: '「鼓筝荡秽」伤害',
    dmg: ({ talent }, calcApi) => resolveDmg(calcApi)(talent.e['技能伤害'], 'e')
  }, {
    title: '「琴心三叠」伤害',
    dmg: ({ talent }, calcApi) => resolveDmg(calcApi)(talent.q['技能伤害'], 'q')
  }, {
    title: '「池中荷」显化伤害',
    params: { dichen: true },
    dmg: ({ talent }, calcApi) => resolveDmg(calcApi)(talent.q['池中荷伤害'], 'e')
  }, {
    title: '「山中亭」显化伤害',
    params: { dichen: true },
    dmg: ({ talent }, calcApi) => resolveDmg(calcApi)(talent.q['山中亭伤害'], 'e')
  }, {
    title: '「树下琴」显化伤害',
    params: { dichen: true },
    dmg: ({ talent }, calcApi) => resolveDmg(calcApi)(talent.q['树下琴伤害'], 'e')
  }, {
    title: '6命附魔普攻单段',
    check: ({ cons }) => cons >= 6,
    params: { pingmo_rotation: true },
    dmg: ({ talent, attr, calc, cons, params }, calcApi) => {
      const basic = resolveBasic(calcApi)
      const plus = params.dichen === false ? 0 : dichenPlus('普攻重击下落攻击伤害提升')({ talent, attr, calc, cons })
      const hit = calcApi.withAttr({ a: { plus: attr.a.plus + plus } })(talent.a['一段伤害'], 'a')
      const infused = basic(calc(attr.atk) * 3.6, 'a')
      return { dmg: hit.dmg + infused.dmg, avg: hit.avg + infused.avg }
    }
  }, {
    title: '单人站场一轮总伤',
    params: { dichen: true, pingmo_rotation: true },
    dmg: rotationDmg
  },
  teamDetail(mainCharName, team, artifact_normal, '一轮总伤', rotationDmg, { hydro_two: true, elementCount: 3, dichen: true, pingmo_rotation: true }),
  {
    title: '当前圣遗物套装',
    dmg: ({ artis }) => ({ avg: artis, type: 'text' })
  }
])

export const defDmgIdx = 7
export const mainAttr = 'atk,dmg,cpct,cdmg'
export const consDmgKey = '单人站场一轮总伤'
export const defParams = { qixuan_heyi: true }

export const buffs = [
  ...TeamBuff,
  {
    check: ({ params }) => params.dichen !== false && !params.pingmo_rotation,
    title: '涤尘：普攻、重击、下落攻击基础伤害提升[aPlus]',
    sort: 9,
    data: {
      aPlus: dichenPlus('普攻重击下落攻击伤害提升'),
      a2Plus: dichenPlus('普攻重击下落攻击伤害提升'),
      a3Plus: dichenPlus('普攻重击下落攻击伤害提升')
    }
  }, {
    check: ({ params }) => hasHeyi(params),
    title: '「启玄·直符避凶」大合仪：队伍启玄角色攻击力提升[atkPct]%',
    data: {
      atkPct: 30
    }
  }, {
    title: '天赋「御景照九隅」：存服真景使全队元素增伤[dmg]%',
    data: {
      dmg: ({ attr, calc }) => Math.min(40, calc(attr.atk) / 100 * 1.6)
    }
  }, {
    title: '1命「浪迹浮尘步天歌」：三层显化攻击力提升[atkPct]%',
    cons: 1,
    data: {
      atkPct: 50
    }
  }, {
    title: '4命「风起青萍水上沤」：显化使敌人防御力降低[enemyDef]%',
    cons: 4,
    data: {
      enemyDef: 30
    }
  }, {
    check: ({ params }) => params.dichen !== false,
    title: '6命「郁仪结璘照古今」：获得涤尘后暴伤提高[cdmg]%',
    cons: 6,
    data: {
      cdmg: 100
    }
  }, {
    title: '6命「郁仪结璘照古今」：释放元素爆发后获得水附魔，基于360%攻击提升普攻伤害',
    cons: 6
  }
]
