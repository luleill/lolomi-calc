  // 圣遗物映射
  const artifactMap = {
    'jincheng': '烬城勇者绘卷',
    'yege': '纺月的夜歌',
    'jiaoguan': '教官',
    'fengtao': '翠绿之影',
    'caotao': '深林的记忆',
    'qianyan': '千岩牢固',
    'panyan': '悠古的磐岩',
    'zongshi': '昔日宗室之仪',
    'tianmei': '天之美赐',
    'luhuo': '炉火融炼之心',
    'yaotian': '遥天奉翠华引'
  };

  // 圣遗物别名
  const artifactAliases = {
    '烬城': 'jincheng',
    '夜歌': 'yege',
    '纺月': 'yege',
    '教官': 'jiaoguan',
    '风套': 'fengtao',
    '翠绿': 'fengtao',
    '草套': 'caotao',
    '深林': 'caotao',
    '千岩': 'qianyan',
    '磐岩': 'panyan',
    '宗室': 'zongshi',
    '天美': 'tianmei',
    '美赐': 'tianmei',
    '炉火': 'luhuo',
    '遥天': 'yaotian'
  };

  const artifactNameToKey = Object.fromEntries(
    Object.entries(artifactMap).map(([enKey, cnName]) => [cnName, enKey])
  );

  // 角色映射
  const characterMap = {
    'KamisatoAyaka': '神里绫华',
    'Jean': '琴',
    'Lisa': '丽莎',
    'Barbara': '芭芭拉',
    'Kaeya': '凯亚',
    'Diluc': '迪卢克',
    'Razor': '雷泽',
    'Amber': '安柏',
    'Venti': '温迪',
    'XiangLing': '香菱',
    'BeiDou': '北斗',
    'XingQiu': '行秋',
    'Xiao': '魈',
    'NingGuang': '凝光',
    'Klee': '可莉',
    'ZhongLi': '钟离',
    'Fischl': '菲谢尔',
    'Bennett': '班尼特',
    'Tartaglia': '达达利亚',
    'Noelle': '诺艾尔',
    'QiQi': '七七',
    'ChongYun': '重云',
    'GanYu': '甘雨',
    'Albedo': '阿贝多',
    'Diona': '迪奥娜',
    'Mona': '莫娜',
    'KeQing': '刻晴',
    'Sucrose': '砂糖',
    'XinYan': '辛焱',
    'Rosaria': '罗莎莉亚',
    'HuTao': '胡桃',
    'Kazuha': '枫原万叶',
    'Yanfei': '烟绯',
    'Yoimiya': '宵宫',
    'Thoma': '托马',
    'Eula': '优菈',
    'RaidenShogun': '雷电将军',
    'Sayu': '早柚',
    'Kokomi': '珊瑚宫心海',
    'Gorou': '五郎',
    'Sara': '九条裟罗',
    'Itto': '荒泷一斗',
    'YaeMiko': '八重神子',
    'Heizou': '鹿野院平藏',
    'YeLan': '夜兰',
    'Kirara': '绮良良',
    'Aloy': '埃洛伊',
    'ShenHe': '申鹤',
    'YunJin': '云堇',
    'KukiShinobu': '久岐忍',
    'KamisatoAyato': '神里绫人',
    'Collei': '柯莱',
    'Dori': '多莉',
    'Tighnari': '提纳里',
    'Nilou': '妮露',
    'Cyno': '赛诺',
    'Candace': '坎蒂丝',
    'Nahida': '纳西妲',
    'Layla': '莱依拉',
    'Wanderer': '流浪者',
    'Faruzan': '珐露珊',
    'YaoYao': '瑶瑶',
    'Alhaitham': '艾尔海森',
    'Dehya': '迪希雅',
    'Mika': '米卡',
    'Kaveh': '卡维',
    'BaiZhu': '白术',
    'Lynette': '琳妮特',
    'Lyney': '林尼',
    'Freminet': '菲米尼',
    'Wriothesley': '莱欧斯利',
    'Neuvillette': '那维莱特',
    'Charlotte': '夏洛蒂',
    'Furina': '芙宁娜',
    'Chevreuse': '夏沃蕾',
    'Navia': '娜维娅',
    'Gaming': '嘉明',
    'XianYun': '闲云',
    'Chiori': '千织',
    'Sigewinne': '希格雯',
    'Arlecchino': '阿蕾奇诺',
    'Sethos': '赛索斯',
    'Clorinde': '克洛琳德',
    'Emilie': '艾梅莉埃',
    'Kachina': '卡齐娜',
    'Mualani': '玛拉妮',
    'Kinich': '基尼奇',
    'Xilonen': '希诺宁',
    'Ororon': '欧洛伦',
    'Chasca': '恰斯卡',
    'Citlali': '茜特菈莉',
    'Mavuika': '玛薇卡',
    'LanYan': '蓝砚',
    'Mizuki': '梦见月瑞希',
    'Iansan': '伊安珊',
    'Varesa': '瓦雷莎',
    'Escoffier': '爱可菲',
    'Ifa': '伊法',
    'Dahlia': '塔利雅',
    'Skirk': '丝柯克',
    'Ineffa': '伊涅芙',
    'Aino': '爱诺',
    'Lauma': '菈乌玛',
    'Flins': '菲林斯',
    'Nefer': '奈芙尔',
    'Jahoda': '雅珂达',
    'Durin': '杜林',
    'Columbina': '哥伦比娅',
    'Zibai': '兹白',
    'Illuga': '叶洛亚',
    'Varka': '法尔伽',
    'Linnea': '莉奈娅',
    'Nicole': '尼可',
    'Lohen': '洛恩',
    'Prune': '布伦妮',
    'Marionettenew': '桑多涅',
    'Odette': '奥黛塔',
    'Alyosha': '阿罗夏',
    'Vodyanitsa': '沃雅妮莎',
    'Pingmo': '萍末',
    'QingPing': '青枰',
    'Vesna': '薇斯纳',
    'Mitya': '米提亚',
    'Valeriy': '瓦列里',
    'Anastasya': '安娜丝塔夏',
    'Danica': '达妮卡',
  };

  // 角色简称 - 常用辅助
  const charactAliases = {
    '绫华': 'KamisatoAyaka',
    '万叶': 'Kazuha',
    '雷神': 'RaidenShogun',
    '心海': 'Kokomi',
    '奶奶': 'Citlali',
    '九条': 'Sara',
    '少女': 'Columbina',
    '木偶': 'Marionettenew',
  };

  const nameAbbr = (characterName) => {
    // 个别角色使用常规叫法
    const specials = {
      '枫原万叶': '万',
      '申鹤': '鹤',
      '珊瑚宫心海': '心',
      '鹿野院平藏': '平',
      '流浪者': '散',
      '希格雯': '雯',
      '阿蕾奇诺': '仆',
      '纳西妲': '草',
      '哥伦比娅': '月',
      '迪奥娜': '猫',
    };
    
    return specials[characterName] || characterName.charAt(0);
  };

  const getEngName = (name) => {
    if (charactAliases[name]) {
      return charactAliases[name];
    }
    if (characterMap[name]) {
      return name;
    }
    for (const [eng, chs] of Object.entries(characterMap)) {
      if (chs === name) {
        return eng;
      }
    }
    return name;
  };

// 魔导角色；集中维护人数和天之美赐元素来源
const HEXEN_ELEMENTS = {
  Sucrose: '风', Nicole: '火', Durin: '火', Venti: '风', Mona: '水', Klee: '火',
  Fischl: '雷', Albedo: '岩', Razor: '雷', Varka: '风', Lohen: '冰', Prune: '风'
}
const hasTeamMember = (params, name) => ['low', 'mid', 'best'].some(tier => params[`${name}_${tier}`])
const hexenCount = (params = {}) => (params.Hexenzirkel ? 1 : 0) +
  Object.keys(HEXEN_ELEMENTS).filter(name => hasTeamMember(params, name)).length
const giftElement = elem => ({ pyro: '火', hydro: '水', anemo: '风', electro: '雷', dendro: '草', cryo: '冰', geo: '岩' }[elem] || elem)

/**
 * 天美条件增伤：单魔导仅穿戴者对应元素增伤20%，魔导秘仪覆盖穿戴者与当前前台元素40%，同名取最高
 */
const getTianmeiDmg = (ds, options = {}) => {
  const { params = {}, artis = {} } = ds
  const {
    self = artis['天之美赐'] >= 4, team = !!params.tianmei, element = ds.element,
    hexerei = typeof params.tianmei_hexerei === 'boolean' ? params.tianmei_hexerei : hexenCount(params) >= 2
  } = options
  const target = giftElement(element), own = giftElement(ds.element)
  if (!['火', '水', '风', '雷', '草', '冰', '岩'].includes(target)) return 0
  const front = giftElement(params.tianmei_front_element ?? ds.element)
  const value = owner => (target === owner || hexerei && target === front) ? (hexerei ? 40 : 20) : 0
  const selfValue = self && params.Hexenzirkel ? value(own) : 0
  let teamValue = 0
  if (team && params.tianmei_owner_qualified !== false) {
    let owners = Object.keys(HEXEN_ELEMENTS).filter(name => hasTeamMember(params, name))
    if (params.tianmei_owner != null) owners = owners.filter(name => name === getEngName(params.tianmei_owner))
    if (owners.length) teamValue = Math.min(...owners.map(name => value(HEXEN_ELEMENTS[name])))
  }
  return Math.max(selfValue, teamValue)
}

const tianmeiBuffData = (self = false) => {
  const contribution = (ds, element) => self
    ? getTianmeiDmg(ds, { self: true, team: false, element })
    : getTianmeiDmg(ds, { element }) - getTianmeiDmg(ds, { team: false, element })
  return {
    dmg: ds => contribution(ds, ds.element),
    coloringDmg: ds => contribution(ds, ds.params?.tianmei_coloring_element ?? null) - contribution(ds, ds.element)
  }
}

/**
 * 队友圣遗物配置
 * @param {...string} artifactNames - 圣遗物名称列表
 * @returns {Object}
 */
  const artifactConfig = (...artifactNames) => {
    let params = {};
  
  artifactNames.forEach(artifactName => {
    const englishKeyName = artifactAliases[artifactName] || artifactNameToKey[artifactName];
    params[englishKeyName || artifactName] = true;
  });
  
  return params;
};

/**
 * @param {number} cons
 * - 队友名称，calc里尽量按照官方定义的角色名称写
 * @param {string[]} teammateNames
 * @returns {Object}
 */
  const teammateConfig = (cons, teammateNames = []) => {
    const [isLow, isMid, isBest] = [cons < 2, cons >= 2 && cons < 6, cons >= 6]; 
    
  let params = {};
  
  teammateNames.forEach(teammate => {
    const englishName = getEngName(teammate);
    params[`${englishName}_best`] = isBest;
    params[`${englishName}_mid`] = isMid;
    params[`${englishName}_low`] = isLow;
  });
  
  return params;
};

/**
 * 根据主角色命座和队友生成配置标题前缀
 * @param {number} cons
 * @param {string[]} teammateNames - 队友
 * @param {string} mainCharName - 主角色名称
 * @returns {string}
 */
  const getTeamtitle = (cons, teammateNames, mainCharName = null) => {
    const configLevels = [
      [6, '高配'],
      [2, '中配'],
      [0, '低配']
    ];
  const configLevel = configLevels.find(([minCons]) => cons >= minCons)[1];

  const primaryChar = mainCharName || (teammateNames.length > 0 ? teammateNames[0] : '');
  const primaryCharEnglishName = getEngName(primaryChar);
  const primaryCharName = characterMap[primaryCharEnglishName] || primaryChar;
  const primaryCharFirstLetter = nameAbbr(primaryCharName);

  const teammateInitials = teammateNames.map(name => {
    const englishName = getEngName(name);
    const charName = characterMap[englishName] || name;
    return nameAbbr(charName);
  });

  const teamName = [primaryCharFirstLetter, ...teammateInitials].join('');
  
  return `${configLevel} ${teamName}`;
};

/**
 * @param {number} cons
 * @param {string[]} teammateNames - 队友
 * @param {string[]} artifactNames - 队友配带圣遗物
 * @param {string} mainCharName - 主角色
 * @returns {Object}
 */
const teamConfig = (cons, teammateNames = [], artifactNames = [], mainCharName = null) => {
  return {
    params: {
      ...teammateConfig(cons, teammateNames),
      ...artifactConfig(...artifactNames)
    },
    title: getTeamtitle(cons, teammateNames, mainCharName)
  };
};

/**
 * 自适应高中低队友配置
 * 主角色命座不一样使用不同队友的情况下使用
 * @param {number} cons
 * @param {Object} adaptiveconfig  - 自定义配置
 * @param {string[]} artifactNames - 队友配带圣遗物
 * @param {string} mainCharName - 主角色名称
 * @returns {Object}
 */
  const teamDefined = (cons, adaptiveconfig, artifactNames = [], mainCharName = null) => {
    const [selectedTeammates, configLevel] = 
          cons >= 6 ? [adaptiveconfig.best || [], '高配'] :
          cons >= 2 ? [adaptiveconfig.mid || [], '中配'] :
                      [adaptiveconfig.low || [], '低配'];
                           
  const params = {
    ...teammateConfig(cons, selectedTeammates),
    ...artifactConfig(...artifactNames)
  };

  const primaryChar = mainCharName || (selectedTeammates.length > 0 ? selectedTeammates[0] : '');
  const primaryCharEnglishName = getEngName(primaryChar);
  const primaryCharName = characterMap[primaryCharEnglishName] || primaryChar;
  const primaryCharFirstLetter = nameAbbr(primaryCharName);

  const teammateInitials = selectedTeammates.map(name => {
    const englishName = getEngName(name);
    const charName = characterMap[englishName] || name;
    return nameAbbr(charName);
  });

  const teamName = [primaryCharFirstLetter, ...teammateInitials].join('');
  
  const title = `${configLevel} ${teamName}`;
  
  return {
    params,
    title
  };
};

/**
 * @param {Array} details - 原始calc数据
 * @param {string} mainCharName - 主角色名称
 * @param {Array} team - 队友
 * @param {Array} artifact_normal - 圣遗物
 * @param {boolean} showTemplateTeam - 标配
 * @param {Object} extraParams - 额外buff
 * @param {number} insertionIndex - 插入位置，默认为倒数第二位
 * @returns {Array}
 */
function insertStdTeamAtPosSync(details, mainCharName, team, artifact_normal, showTemplateTeam, extraParams = {}, insertionIndex = null) {
  if (!showTemplateTeam) {
    return details;
  }

  let targetIndex;
  if (insertionIndex === null || insertionIndex === undefined) {
    targetIndex = details.length - 2; 
  } else if (insertionIndex < 0) {
    targetIndex = details.length + insertionIndex;
  } else {
    targetIndex = insertionIndex;
  }

  if (targetIndex < 0 || targetIndex >= details.length) {
    return details;
  }
  
  const targetItem = details[targetIndex];

  // 插入的两条配置取补集
  const TIERS = ['low', 'mid', 'best'];
  const tierOf = (cons) => cons >= 6 ? 'best' : cons >= 2 ? 'mid' : 'low';
  const tierCons = { low: 0, mid: 2, best: 6 };
  const tierLabel = { low: '低配', mid: '标配', best: '高配' };
  const complement = (cons) => TIERS.filter(t => t !== tierOf(cons));
  const stripPrefix = (t) => t.replace(/^(高配|中配|低配|标配)\s*/, '');

  const mkTierItem = (slot) => ({
    title: (ctx) => {
      const tier = complement(ctx.cons)[slot];
      const base = typeof targetItem.title === 'function' ? targetItem.title(ctx) : targetItem.title;
      return `${tierLabel[tier]} ${stripPrefix(base)}`;
    },
    params: (ctx) => ({
      ...teamConfig(tierCons[complement(ctx.cons)[slot]], team, artifact_normal).params,
      ...(typeof extraParams === 'function' ? extraParams(ctx) : extraParams),
      _isTierCompare: true
    }),
    dmg: targetItem.dmg
  });

  const newDetails = [...details];
  newDetails.splice(targetIndex + 1, 0, mkTierItem(0), mkTierItem(1));

  return newDetails;
}

function checkConfig() {
  let templateteam = false;
  let hasConfig = false;
  
  try {
    const configModule = global.Config || (global.Yunzai && global.Yunzai.Config);
    if (configModule && typeof configModule.getConfig === 'function') {
      const config = configModule.getConfig('user', 'config');
      templateteam = config?.templateteam || false;
      hasConfig = true;
    } else {
      hasConfig = false;
      templateteam = false;
    }
  } catch (e) {
    hasConfig = false;
    templateteam = false;
  }

  return {
    hasConfig,
    templateteam,
    message: hasConfig ? 
      `配置读取: ${templateteam}` : 
      '配置读取失败，请检查全局配置'
  };
}

function withStdTeam(mainCharName, team = [], artifact_normal = [], config = null, extraParams = {}, insertionIndex = null) {
  return function(originalDetails) {
    const templateteam = config ? config.templateteam : false;
    if (!templateteam) {
      return originalDetails;
    }
    return insertStdTeamAtPosSync(
      originalDetails, 
      mainCharName, 
      team, 
      artifact_normal, 
      templateteam,
      extraParams,
      insertionIndex
    );
  };
}

/**
 * 伤害计算传值参数区间检查
 * @param {*} value - 传值
 * @param {number} fallback - 默认值
 * @param {number} min - 区间下限
 * @param {number} max - 区间上限
 */
const bounded = (value, fallback, min = 0, max = 100) => value != null && Number.isFinite(Number(value))
  ? Math.max(min, Math.min(max, Number(value))) : fallback

/**
 * 伤害列表计算求和
 * @param {Array<{dmg:number,avg:number}>} hits - 暴击和期望单次伤害
 * @returns {{dmg:number,avg:number}} 累计
 */
const sumHits = (hits) => hits.reduce((acc, h) => ({ dmg: acc.dmg + h.dmg, avg: acc.avg + h.avg }), { dmg: 0, avg: 0 })

/**
 * 单次伤害计算累加
 * @param {{dmg:number,avg:number}} acc - 累加计数
 * @param {{dmg:number,avg:number}} hit - 单次伤害
 * @param {number} times - 攻击次数，默认1
 * @returns {{dmg:number,avg:number}} 累加结果
 */
const addHit = (acc, hit, times = 1) => {
  acc.dmg += hit.dmg * times
  acc.avg += hit.avg * times
  return acc
}

/**
 * 手法序列，队友buff生效范围
 * @param {Array<string>} seq - 手法序列
 * @param {number} len - 只统计多少次攻击（buff生效范围内的攻击次数）
 * @param {Object} init - 攻击类型计数
 */
const countSeq = (seq, len, init) => seq.slice(0, len).reduce((ret, key) => {
  ret[key]++
  return ret
}, { ...init })

/**
 * 队伍计算条目标题
 * @param {string} mainCharName - 主角色名称
 * @param {Array<string>} team - 队友配置
 * @param {Array<string>} artifact - 队伍圣遗物
 * @param {string|Function} suffix - 标题后缀
 * @param {Function} dmg - 伤害计算条目
 * @param {Object|Function} extraParams - 额外参数
 */
const teamDetail = (mainCharName, team, artifact, suffix, dmg, extraParams = {}) => ({
  title: ({ cons }) => `${teamConfig(cons, team, artifact, mainCharName).title} ${typeof suffix === 'function' ? suffix({ cons }) : suffix}`,
  params: ({ cons }) => ({
    ...teamConfig(cons, team, artifact).params,
    ...(typeof extraParams === 'function' ? extraParams({ cons }) : extraParams)
  }),
  dmg
})

export { 
  teammateConfig, 
  getTeamtitle, 
  artifactConfig, 
  teamConfig, 
  teamDefined,
  nameAbbr,
  getEngName,
  withStdTeam,
  checkConfig,
  bounded,
  sumHits,
  addHit,
  countSeq,
  teamDetail,
  hexenCount,
  getTianmeiDmg,
  tianmeiBuffData
};