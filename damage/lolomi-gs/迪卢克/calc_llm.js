import { TeamBuff, LIMITED_PLUS } from '../teambuffs.js'
import { teamDetail, withStdTeam, sumHits, bounded } from '../util.js'
import { Config } from '#lolomi'

const mainCharName = '迪卢克'

const team = ['茜特菈莉', '闲云', '尼可']
const artifact_normal = ['烬城', '天美']

const team_B = ['茜特菈莉', '希诺宁', '尼可']
const artifact_B = ['烬城', '天美']

const config = Config.getConfig('user', 'config');
const applyStandardTeam = withStdTeam(mainCharName, team, artifact_normal, config, { pyro_two: true })

const MELT_NORMALS = 6  // 火附魔普攻融化次数
const SOLO_NORMALS = 12 // 火附魔期间默认普攻次数
const PLUNGES_MELT = 7  // 闲云队伍默认打7次下落
const plungeRate = (talent) => talent.a['低空/高空坠地冲击伤害'][1]
const LIMITED_SLOTS = {
  Nicole:  { slots: ['a', 'a2', 'a3', 'e', 'q'], hitsKey: 'nicole_hits' },
  Citlali: { slots: ['a', 'a2', 'a3', 'e', 'q'], hitsKey: 'citlali_hits' },
  XianYun: { slots: ['a3'], hitsKey: 'xianyun_hits' },
  Xilonen: { slots: ['a', 'a2', 'a3'], hitsKey: 'xilonen_hits' },
}
const makeHitCalc = (ds, dmg) => {
    const { attr, params } = ds;
    const pool = [];
    for (const name of ['Nicole', 'Citlali', 'XianYun', 'Xilonen']) {
      const plus = LIMITED_PLUS[name].plus(ds);
      if (plus <= 0) continue;
      const raw = LIMITED_PLUS[name].limit;
      const limit = typeof raw === 'function' ? raw(ds) : raw;
      pool.push({ slots: LIMITED_SLOTS[name].slots, plus, remain: Math.floor(bounded(params[LIMITED_SLOTS[name].hitsKey], limit, 0, limit)) });
    }
    const variants = new Map();
    return (mult, slot, reaction, dyn) => {
      const hasDyn = !!(dyn && dyn.dynamicDmg);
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
      if (hasDyn) return api.dynamic(mult, slot, dyn, reaction || false);
      return reaction ? api(mult, slot, reaction) : api(mult, slot);
    };
};

const stationSteps = (talent) => {
    const steps = [];
    // Q「黎明」：实战默认只算首段伤害
    steps.push({ slot: 'q', pct: talent.q['斩击伤害'], react: true });
    // 逆焰之刃仅第三段吃4命增伤，不强制等待2秒间隔
    const eSegs = ['一段伤害', '二段伤害', '三段伤害'];
    eSegs.forEach((seg, idx) => {
      steps.push({ slot: 'e', pct: talent.e[seg], react: true, c4: idx === eSegs.length - 1 });
    });
    const c6Window = eSegs.length * 2;
    const aSegs = ['一段伤害', '二段伤害', '三段伤害', '四段伤害'];
    for (let i = 0; i < MELT_NORMALS; i++) steps.push({ slot: 'a', pct: talent.a[aSegs[i % 4]], react: true, c6: i < c6Window });
    return steps;
};
const calcStation = (ds, dmg, reaction) => {
    const { talent, cons } = ds;
    const hit = makeHitCalc(ds, dmg);
    const hits = [];
    for (const s of stationSteps(talent)) {
      let dyn = null;
      if (s.c4 && cons >= 4) dyn = { dynamicDmg: 40 };
      else if (s.c6 && cons >= 6) dyn = { dynamicDmg: 30 };
      const react = s.react ? reaction : false;
      hits.push(dyn ? hit(s.pct, s.slot, react, dyn) : (react ? hit(s.pct, s.slot, react) : hit(s.pct, s.slot)));
    }
    return sumHits(hits);
};
const calcMeltRotation = (ds, dmg, reaction) => calcStation(ds, dmg, reaction);
const calcSolo = (ds, dmg) => {
    const { talent, cons } = ds;
    const hit = makeHitCalc(ds, dmg);
    const segs = ['一段伤害', '二段伤害', '三段伤害', '四段伤害'];
    const steps = [
      { slot: 'q', pct: talent.q['斩击伤害'] },
    ];
    const eSegs = ['一段伤害', '二段伤害', '三段伤害'];
    eSegs.forEach((seg, idx) => steps.push({ slot: 'e', pct: talent.e[seg], c4: idx === eSegs.length - 1 }));
    // 6命：每次E后2次普攻增伤30%
    const c6Window = eSegs.length * 2;
    for (let i = 0; i < SOLO_NORMALS; i++) steps.push({ slot: 'a', pct: talent.a[segs[i % 4]], c6: i < c6Window });
    const hits = steps.map((s) => {
      const dyn = (s.c4 && cons >= 4) ? { dynamicDmg: 40 } : ((s.c6 && cons >= 6) ? { dynamicDmg: 30 } : null);
      return dyn ? hit(s.pct, s.slot, false, dyn) : hit(s.pct, s.slot, false);
    });
    return sumHits(hits);
};
const calcPlungeMelt = (ds, dmg, reaction) => {
    const { talent } = ds;
    const hit = makeHitCalc(ds, dmg);
    const steps = [
      { slot: 'q', pct: talent.q['斩击伤害'] },
    ];
    for (let i = 0; i < PLUNGES_MELT; i++) steps.push({ slot: 'a3', pct: plungeRate(talent) });
    return sumHits(steps.map((s) => hit(s.pct, s.slot, reaction)));
};

export const details = applyStandardTeam([
  {
    title: '触发特效后攻击力',
    dmg: ({ attr, calc }) => ({ avg: calc(attr.atk) })
  }, {
    title: '普攻四段总伤',
    dmg: ({ talent }, dmg) => sumHits(
      ['一', '二', '三', '四'].map((n) => dmg(talent.a[`${n}段伤害`], 'a', 'phy'))
    )
  }, {
    title: '火附魔四段普攻总伤',
    dmg: ({ talent }, dmg) => sumHits(
      ['一', '二', '三', '四'].map((n) => dmg(talent.a[`${n}段伤害`], 'a'))
    )
  }, {
    title: '火附魔下落融化',
    dmg: ({ talent }, dmg) => dmg(plungeRate(talent), 'a3', 'melt')
  }, {
    title: '「逆焰之刃」一段伤害',
    dmg: ({ talent }, dmg) => dmg(talent.e['一段伤害'], 'e')
  }, {
    title: '「逆焰之刃」二段伤害',
    dmg: ({ talent, cons }, dmg) => cons >= 4
      ? dmg.dynamic(talent.e['二段伤害'], 'e', { dynamicDmg: 40 })
      : dmg(talent.e['二段伤害'], 'e')
  }, {
    title: '「逆焰之刃」二段融化',
    dmg: ({ talent, cons }, dmg) => cons >= 4
      ? dmg.dynamic(talent.e['二段伤害'], 'e', { dynamicDmg: 40 }, 'melt')
      : dmg(talent.e['二段伤害'], 'e', 'melt')
  }, {
    title: '「逆焰之刃」三段伤害',
    dmg: ({ talent, cons }, dmg) => cons >= 4
      ? dmg.dynamic(talent.e['三段伤害'], 'e', { dynamicDmg: 40 })
      : dmg(talent.e['三段伤害'], 'e')
  }, {
    title: '「黎明」首段斩击伤害',
    dmg: ({ talent }, dmg) => dmg(talent.q['斩击伤害'], 'q')
  }, {
    title: '单人一轮总伤',
    dmg: (ds, dmg) => calcSolo(ds, dmg)
  }, {
    ...teamDetail(mainCharName, team_B, artifact_B, 'E2融化', ({ talent }, dmg) => dmg(talent.e['二段伤害'], 'e', 'melt'), { pyro_two: true, Xilonen_pyro: true })
  }, {
    ...teamDetail(mainCharName, team_B, artifact_B, '单轮总伤', (ds, dmg) => calcMeltRotation(ds, dmg, 'melt'), { pyro_two: true, Xilonen_pyro: true })
  }, {
    ...teamDetail(mainCharName, team, artifact_normal, '下落融化', ({ talent }, dmg) => dmg(plungeRate(talent), 'a3', 'melt'), { pyro_two: true })
  }, {
    ...teamDetail(mainCharName, team, artifact_normal, '单轮总伤', (ds, dmg) => calcPlungeMelt(ds, dmg, 'melt'), { pyro_two: true })
  }, {
    title: '当前圣遗物套装',
    dmg: ({ artis }) => ({ avg: artis, type: 'text' })
  }
])

export const mainAttr = 'atk,cpct,cdmg,mastery'
export const defDmgIdx = 5
export const consDmgKey = '单人一轮总伤'
export const defParams = { 
  // 2命「炽热余烬」需要受到伤害才能叠层，默认只叠1层效果，上限3
  c2_stacks: 1
}

export const buffs = [
  ...TeamBuff,
  {
    title: '天赋「熔毁之翼」：黎明火元素附魔期间迪卢克获得20%火元素伤害加成',
    data: {
      dmg: 20
    }
  }, {
    title: '1命「罪罚裁断」：对生命值高于50%的敌人造成的伤害提高15%',
    cons: 1,
    data: {
      dmg: 15, 
      phy: 15
    }
  }, {
    title: ({ params }) => `2命「炽热余烬」：${Math.min(params.c2_stacks ?? 2, 3)}层效果攻击力提升[atkPct]%、攻速提升5%`,
    cons: 2,
    data: {
      atkPct: ({ params }) => Math.min(params.c2_stacks ?? 2, 3) * 10
    }
  }, {
    title: '4命「流火焦灼」：释放逆焰之刃2秒后下一次逆焰之刃伤害提高40%',
    cons: 4
  }, {
    title: '6命「清算黑暗的炎之剑」：施放逆焰之刃后6秒内2次普攻攻速与伤害提升30%',
    cons: 6
  }
]
