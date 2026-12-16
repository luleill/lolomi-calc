import { TeamBuff, qixuanHeyi } from '../teambuffs.js'
import { withStdTeam, bounded, teamDetail } from '../util.js'
import { Config } from '#lolomi'

const mainCharName = '青枰'

const team = ['萍末', '钟离', '沃雅妮莎']
const artifact_normal = ['千岩']

const config = Config.getConfig('user', 'config');
const applyStandardTeam = withStdTeam(mainCharName, team, artifact_normal, config, { cryo_two: true, elementCount: 3 })

const resolveDmg = (calcApi) => (typeof calcApi === 'function' ? calcApi : calcApi?.dmg)
const resolveBasic = (calcApi) => calcApi?.basic

const hasHeyi = (params = {}) => qixuanHeyi(params, 'QingPing')
const zhijiCap = (params = {}) => (hasHeyi(params) ? 6 : 4)

const tiziMult = ({ talent, cons, params }) => {
  const stacks = cons >= 2 ? Math.min(3, bounded(params.tizi_stacks, 3, 0, 3)) : 0
  return (talent.e['提子伤害'] + talent.e['黑子伤害增加']) * (1 + 0.25 * stacks)
}

const rotationDmg = (ds, calcApi) => {
  const { talent, attr, calc, cons, params } = ds
  const dmg = resolveDmg(calcApi)
  const basic = resolveBasic(calcApi)
  const duration = cons >= 1 ? 21 : 15
  const drops = Math.floor(duration / 1.0) + (cons >= 1 ? Math.floor(duration / 3) : 0)
  const tiziN = Math.max(1, params.tizi_times ?? drops)
  const eHit = dmg(talent.e['技能伤害'], 'e')
  const qHit = dmg(talent.q['技能伤害'], 'q')
  const tizi = dmg(tiziMult(ds), 'e')
  const jimeng = basic(calc(attr.atk) * 4.44, 'e')
  return {
    dmg: eHit.dmg + qHit.dmg + tizi.dmg * (tiziN - 1) + jimeng.dmg,
    avg: eHit.avg + qHit.avg + tizi.avg * (tiziN - 1) + jimeng.avg
  }
}

export const details = applyStandardTeam([
  {
    title: '触发特效后攻击力',
    dmg: ({ attr, calc }) => ({ avg: Math.min(calc(attr.atk)) })
  }, {
    title: '「逐鹿合战」释放伤害',
    dmg: ({ talent }, calcApi) => resolveDmg(calcApi)(talent.e['技能伤害'], 'e')
  }, {
    title: '「凤翼势」释放伤害',
    dmg: ({ talent }, calcApi) => resolveDmg(calcApi)(talent.q['技能伤害'], 'q')
  }, {
    title: '提子单段伤害',
    dmg: (ds, calcApi) => resolveDmg(calcApi)(tiziMult(ds), 'e')
  }, {
    title: '后台一轮总伤',
    dmg: rotationDmg
  },
  teamDetail(mainCharName, team, artifact_normal, '一轮总伤', rotationDmg, { cryo_two: true, elementCount: 3 }),
  {
    title: '当前圣遗物套装',
    dmg: ({ artis }) => ({ avg: artis, type: 'text' })
  }
])

export const defDmgIdx = 3
export const mainAttr = 'atk,dmg,cpct,cdmg'
export const consDmgKey = '后台一轮总伤'
export const defParams = { qixuan_heyi: true, pingmo_qixuan: true }

export const buffs = [
  ...TeamBuff,
  {
    title: '天赋「知几」：造成的伤害提高[dmg]%，暴击率提高[cpct]%',
    data: {
      dmg: ({ cons, params }) => {
        const cap = zhijiCap(params)
        return 4 * Math.min(cap, bounded(params.zhiji, cap, 0, cap)) * (cons >= 6 ? 1.5 : 1)
      },
      cpct: ({ cons, params }) => {
        const cap = zhijiCap(params)
        return 4 * Math.min(cap, bounded(params.zhiji, cap, 0, cap)) * (cons >= 6 ? 1.5 : 1)
      }
    }
  }, {
    check: ({ params }) => (params.Pingmo_low || params.Pingmo_mid || params.Pingmo_best) && hasHeyi(params),
    title: '萍末「启玄·直符避凶」大合仪：启玄角色攻击力提升[atkPct]%',
    data: {
      atkPct: 30
    }
  }, {
    title: '2命「得算」：提子伤害提升25%，至多叠加3层',
    cons: 2
  }, {
    title: '4命「自知」：落下白子时恢复5点元素能量',
    cons: 4
  }, {
    title: '6命「虚实」：知几所有增益效果改为原本的150%',
    cons: 6
  }
]
