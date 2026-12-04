import { TeamBuff, LIMITED_PLUS } from '../teambuffs.js'
import { teamDetail, withStdTeam, sumHits, bounded } from '../util.js'
import { Config } from '#lolomi'

const mainCharName = '可莉'

const team = ['杜林', '尼可', '茜特菈莉']
const artifact_normal = ['天美', '烬城']

const team_B = ['杜林', '尼可', '希诺宁']
const artifact_B = ['天美']

const config = Config.getConfig('user', 'config');
const applyStandardTeam = withStdTeam(mainCharName, team, artifact_normal, config, { pyro_two: true })

const BOOM_BADGE = 1.5
const boomRate = (talent) => talent.a['重击伤害'] * BOOM_BADGE

const LIMITED_SLOTS = {
  Nicole:  { slots: ['a', 'a2', 'a3', 'e', 'q'], hitsKey: 'nicole_hits' },
  Durin:   { slots: ['a', 'a2', 'a3', 'e', 'q'], hitsKey: 'durin_hits' },
  Citlali: { slots: ['a', 'a2', 'a3', 'e', 'q'], hitsKey: 'citlali_hits' },
  Xilonen: { slots: ['a', 'a2', 'a3'], hitsKey: 'xilonen_hits' },
}
const makeHitCalc = (ds, dmg) => {
    const { attr, params } = ds;
    const pool = [];
    for (const name of ['Nicole', 'Durin', 'Citlali', 'Xilonen']) {
      const plus = LIMITED_PLUS[name].plus(ds);
      if (plus <= 0) continue;
      const raw = LIMITED_PLUS[name].limit;
      const limit = typeof raw === 'function' ? raw(ds) : raw;
      pool.push({ slots: LIMITED_SLOTS[name].slots, plus, remain: Math.floor(bounded(params[LIMITED_SLOTS[name].hitsKey], limit, 0, limit)) });
    }
    const variants = new Map();
    return (mult, slot) => {
      let over = 0;
      for (const s of pool) {
        if (!s.slots.includes(slot)) continue;
        if (s.remain > 0) s.remain--;
        else over += s.plus;
      }
      const api = over > 0 ? (() => {
        const key = slot + ':' + over;
        if (!variants.has(key)) variants.set(key, dmg.withAttr({ [slot]: { plus: (attr[slot].plus || 0) - over } }));
        return variants.get(key);
      })() : dmg;
      return api(mult, slot);
    };
};

// 一轮站场手法
const NORMAL_SETS = 3   // 3A普攻轮数
const Q_TICKS = 20      // 轰轰火花攻击次数
const E_CASTS = 2       // 蹦蹦炸弹施放次数（初始2次充能）
const E_BOUNCE = 2      // 单次蹦蹦炸弹弹跳有效命中段数，默认2次
const E_MINES = 4       // 单次蹦蹦炸弹分裂诡雷有效命中数，默认4颗
const C1_PROCS = 8      // 1命火花轰击期望触发次数
const calcOnfield = (ds, dmg) => {
    const { talent, cons } = ds;
    const hit = makeHitCalc(ds, dmg);
    const hits = [];
    for (let i = 0; i < NORMAL_SETS; i++) {
        hits.push(hit(talent.a['一段伤害'], 'a'));
        hits.push(hit(talent.a['二段伤害'], 'a'));
        hits.push(hit(talent.a['三段伤害'], 'a'));
    }
    // 6命几率追加攻击，默认期望追加3次
    const boomManual = cons >= 6 ? 7 : 4;
    const boomTalent = NORMAL_SETS;
    for (let i = 0; i < boomManual + boomTalent; i++) hits.push(hit(boomRate(talent), 'a2'));
    for (let c = 0; c < E_CASTS; c++) {
        for (let i = 0; i < E_BOUNCE; i++) hits.push(hit(talent.e['蹦蹦炸弹伤害'], 'e'));
        for (let i = 0; i < E_MINES; i++) hits.push(hit(talent.e['诡雷伤害'], 'e'));
    }
    for (let i = 0; i < Q_TICKS; i++) hits.push(hit(talent.q['轰轰火花伤害'], 'q'));
    if (cons >= 1) {
        for (let i = 0; i < C1_PROCS; i++) hits.push(hit(talent.q['轰轰火花伤害'] * 1.2, 'q'));
    }
    if (cons >= 4) hits.push(hit(1110, 'q'));
    return sumHits(hits);
};

export const details = applyStandardTeam([
  {
    title: '触发特效后攻击力',
    dmg: ({ attr, calc }) => ({ avg: calc(attr.atk) })
  }, {
    title: '「砰砰」普攻三段总伤',
    dmg: ({ talent }, dmg) => sumHits([
      dmg(talent.a['一段伤害'], 'a'),
      dmg(talent.a['二段伤害'], 'a'),
      dmg(talent.a['三段伤害'], 'a')
    ])
  }, {
    title: '「嘭嘭轰击」重击伤害',
    dmg: ({ talent }, dmg) => dmg(boomRate(talent), 'a2')
  }, {
    title: '「嘭嘭轰击」重击融化',
    dmg: ({ talent }, dmg) => dmg(boomRate(talent), 'a2', 'melt')
  }, {
    title: '「嘭嘭轰击」重击蒸发',
    dmg: ({ talent }, dmg) => dmg(boomRate(talent), 'a2', 'vaporize')
  }, {
    title: '「蹦蹦炸弹」单次伤害',
    dmg: ({ talent }, dmg) => dmg(talent.e['蹦蹦炸弹伤害'], 'e')
  }, {
    title: '「诡雷」单颗伤害',
    dmg: ({ talent }, dmg) => dmg(talent.e['诡雷伤害'], 'e')
  }, {
    title: '「轰轰火花」单次伤害',
    dmg: ({ talent }, dmg) => dmg(talent.q['轰轰火花伤害'], 'q')
  }, {
    title: '伪单人15秒站场总伤',
    dmg: (ds, dmg) => calcOnfield(ds, dmg)
  }, {
    ...teamDetail(mainCharName, team_B, artifact_B, '嘭嘭轰击', ({ talent }, dmg) => dmg(boomRate(talent), 'a2'), { pyro_two: true, Xilonen_pyro: true })
  }, {
    ...teamDetail(mainCharName, team_B, artifact_B, '15秒站场总伤', (ds, dmg) => calcOnfield(ds, dmg), { pyro_two: true, Xilonen_pyro: true })
  }, {
    ...teamDetail(mainCharName, team, artifact_normal, '嘭嘭轰击', ({ talent }, dmg) => dmg(boomRate(talent), 'a2'), { pyro_two: true })
  }, {
    ...teamDetail(mainCharName, team, artifact_normal, '15秒站场总伤', (ds, dmg) => calcOnfield(ds, dmg), { pyro_two: true })
  }, {
    title: '当前圣遗物套装',
    dmg: ({ artis }) => ({ avg: artis, type: 'text' })
  }
])

export const mainAttr = 'atk,cpct,cdmg'
export const defParams = { Hexenzirkel: true }
export const defDmgIdx = 2
export const consDmgKey = '伪单人15秒站场总伤'

export const buffs = [
  ...TeamBuff,
  {
    title: '天赋「砰砰礼物」：拥有爆裂火花时重击转为不消耗体力的嘭嘭轰击并且伤害提升50%，魔导秘仪效果下第三段普攻消耗一朵爆裂火花追加一次等同「嘭嘭轰击」的攻击',
    data: {
      a2Dmg: 50
    }
  }, {
    title: '「魔女的前夜礼·火花魔法」：拥有3枚勋章时「嘭嘭轰击」造成原本150%的伤害',
  }, {
    title: '1命「连环轰隆」：几率触发火花轰击，触发后攻击力提升60%',
    cons: 1,
    data: {
      atkPct: 60
    }
  }, {
    title: '2命「破破弹片」：元素战技命中敌人后使其防御力降低23%',
    cons: 2,
    data: {
      enemyDef: 23
    }
  }, {
    title: '4命「一触即发」：轰轰火花结束时造成一段555%攻击的火伤，可莉在场效果提升100%',
    cons: 4,
  }, {
    title: '6命「火力全开」：释放轰轰火花25秒内可莉获得50%火伤加成，普攻有40%几率追加一次等同「嘭嘭轰击」的伤害',
    cons: 6,
    data: {
      dmg: 50
    }
  }
]
