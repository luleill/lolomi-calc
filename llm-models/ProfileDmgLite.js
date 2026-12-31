import fs from 'node:fs'
import { basename, isAbsolute, relative, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import lodash from 'lodash'
import { MiaoError } from '../../miao-plugin/components/index.js'
import ProfileDmg from '../../miao-plugin/models/ProfileDmg.js'
import DmgBuffs from '../llm-engine/DmgBuffs.js'
import DmgAttr from '../llm-engine/DmgAttr.js'
import DmgCalc from '../llm-engine/DmgCalc.js'
import LlmMeta from './LlmMeta.js'
import LlmCharMeta from './LlmCharMeta.js'
import RealTeam from './RealTeam.js'

const elemNameMap = {
  cryo: '冰', anemo: '风', geo: '岩', electro: '雷', dendro: '草', hydro: '水', pyro: '火'
}
const travelerIds = [10000005, 10000007, 20000000]
const lolomiRuleDir = fileURLToPath(new URL('../damage/lolomi-gs/', import.meta.url))

export default class ProfileDmgLite {
  constructor (profile = {}, game = 'gs') {
    this.profile = profile
    this.game = game
    this._update = profile._update
    if (profile && profile.id) {
      // 优先查角色ID，其次名字
      let char = LlmCharMeta.getData(profile.id) || LlmCharMeta.getData(profile.name)
      if (char) {
        this.char = {
          ...char,
          game,
          weaponTypeName: { sword: '单手剑', catalyst: '法器', claymore: '双手剑', polearm: '长柄武器', bow: '弓' }[char.weapon] || char.weapon,
          elemName: elemNameMap[char.elem] || char.elem
        }
      }
    }
  }

  get isGs () {
    return this.game !== 'sr'
  }

  get isSr () {
    return !this.isGs
  }

  get isTraveler () {
    return travelerIds.includes(this.char?.id * 1)
  }

  // 获取天赋数据
  talent () {
    let char = this.char
    let profile = this.profile
    let ret = {}
    let talentData = profile.talent || {}
    ret.talentLevel = talentData
    let detail = char.detail
    lodash.forEach('a,e,q'.split(','), (key) => {
      let level = lodash.isNumber(talentData[key]) ? talentData[key] : (talentData[key]?.level || 1)
      let map = {}
      if (detail.talentData) {
        lodash.forEach(detail.talentData[key], (ds, key) => {
          map[key] = ds[level - 1]
        })
      }
      ret[key] = map
    })
    return ret
  }

  trees () {
    let ret = {}
    let reg = /1?\d{4}(\d{3})/
    lodash.forEach(this.profile.trees, (t) => {
      let regRet = reg.exec(t)
      if (regRet && regRet[1]) {
        ret[regRet[1]] = true
      }
    })
    return ret
  }

  // 获取buff列表
  getBuffs (buffs, isolated = false) {
    return DmgBuffs.getBuffs(this.profile, buffs, this.game, isolated)
  }

  // 队友自计算：返回自身被动/命座/武器/圣遗物生效后的扁平属性表
  // 规则或角色数据缺失时返回 null，回落简易计算
  async calcSelfAttr () {
    try {
      const charCalcData = await this.getCalcRule()
      if (!charCalcData) {
        return null
      }
      let { buffs, defParams } = charCalcData
      this.char.detail = LlmCharMeta.getDetail(this.char.name, this.isTraveler ? this.profile.elem : '')
      if (!this.char.detail) {
        return null
      }
      let talent = this.talent()
      let meta = {
        characterName: this.char?.name,
        uid: this.profile.uid,
        level: this.profile.level,
        cons: this.profile.cons * 1,
        talent,
        trees: this.trees(),
        weapon: this.profile.weapon
      }
      let { id, weapon, attr, artis } = this.profile
      let originalAttr = DmgAttr.getAttr({ id, weapon, attr, char: this.char, game: this.game })
      defParams = lodash.isFunction(defParams) ? defParams(meta) : defParams || {}
      buffs = this.getBuffs(buffs)
      const { attr: postAttr } = DmgAttr.calcAttr({ originalAttr, buffs, meta, artis, params: defParams || {}, game: this.game })
      const flat = {}
      for (const k of ['hp', 'atk', 'def', 'mastery', 'recharge', 'cpct', 'cdmg', 'dmg', 'heal']) {
        const it = postAttr?.[k]
        if (it && typeof it === 'object') {
          flat[k] = Math.round(((it.base || 0) + (it.plus || 0) + (it.base || 0) * (it.pct || 0) / 100) * 10) / 10
        } else if (typeof it === 'number') {
          flat[k] = it
        }
      }
      if (postAttr?.atk?.base != null) flat.atkBase = postAttr.atk.base
      if (postAttr?.hp?.base != null) flat.hpBase = postAttr.hp.base
      return Object.keys(flat).length ? flat : null
    } catch (e) {
      logger.debug(`[RealTeam] 队友自计算失败(${this.char?.name}): ${e.message}`)
      return null
    }
  }

  async getCalcRule () {
    let ruleName = this.char?.name
    if (this.isTraveler) {
      ruleName = `旅行者/${this.profile.elem}`
    }
    // 复用已被 Start.js 接管的三级路由（lolomi > 梁氏 > miao）
    const cfgPath = ProfileDmg.dmgRulePath(ruleName, this.char?.game)
    let cfg = {}
    if (cfgPath) {
      const ruleUrl = pathToFileURL(cfgPath.path)
      const rulePath = relative(lolomiRuleDir, cfgPath.path)
      // lolomi 的 calc_llm.js 计算文件支持热加载，改动后即可生效，不需要重启
      // 本质是按新版本重新加载并执行模块，公共依赖仍沿用缓存
      // Node 会保留旧版本模块，短时间内频繁修改还是建议重启一次释放内存
      if (this.isGs && cfgPath.createdBy === 'lolomi-calc' && basename(rulePath) === 'calc_llm.js' &&
          !isAbsolute(rulePath) && !rulePath.startsWith(`..${sep}`)) {
        const stat = fs.statSync(cfgPath.path, { bigint: true })
        ruleUrl.searchParams.set('v', `${stat.mtimeNs}_${stat.ctimeNs}_${stat.size}`)
      }
      cfg = await import(ruleUrl.href)
      let createdBy = cfg.createdBy || cfgPath.createdBy || '喵喵'
      createdBy = createdBy.slice(0, 15)
      return {
        createdBy,
        ruleVersion: ruleUrl.href,
        consDmgKey: cfg.consDmgKey || '',
        details: cfg.details || false, // 计算详情
        buffs: cfg.buffs || [], // 角色buff
        defParams: cfg.defParams || {}, // 默认参数，一般为空
        defDmgIdx: cfg.defDmgIdx || -1, // 默认详情index
        defDmgKey: cfg.defDmgKey || '',
        mainAttr: cfg.mainAttr || 'atk,cpct,cdmg', // 伤害属性
        enemyName: cfg.enemyName || (this.isGs ? '小宝' : '弱点敌人') // 敌人名称
      }
    }
    return false
  }

  async calcData ({ enemyLv = 103, mode = 'profile', dmgIdx = 0, idxIsInput = false, targetIdx, preloadedRule }) {
    if (!this.char || !this.profile) {
      return false
    }
    let { profile } = this
    let { game } = this.char
    const isolated = mode === 'target' || !!preloadedRule
    if (mode === 'target' && (!Number.isInteger(targetIdx) || targetIdx < 0)) {
      throw new MiaoError('计算目标序号无效')
    }
    let charCalcData = preloadedRule || await this.getCalcRule()
    // 正文与本次命座对比共用这一版规则，避免计算期间保存文件后混用版本
    this.ruleSnapshot = charCalcData

    if (!charCalcData) {
      return false
    }
    let { createdBy, buffs, details, defParams, mainAttr, defDmgIdx, defDmgKey, enemyName } = isolated ? lodash.cloneDeep(charCalcData) : charCalcData

    // 如果 lolomi 角色数据缺失则由 miao 兜底
    this.char.detail = LlmCharMeta.getDetail(this.char.name, this.isTraveler ? profile.elem : '')
    if (!this.char.detail) {
      return false
    }

    let talent = this.talent()

    let meta = {
      characterName: this.char?.name,
      uid: profile.uid,
      level: profile.level,
      cons: profile.cons * 1,
      talent,
      trees: this.trees(),
      weapon: profile.weapon
    }

    let { id, weapon, attr, artis } = profile

    defDmgKey = lodash.isFunction(defDmgKey) ? defDmgKey(meta) : defDmgKey
    defDmgIdx = lodash.isFunction(defDmgIdx) ? defDmgIdx(meta) : defDmgIdx
    defParams = lodash.isFunction(defParams) ? defParams(meta) : defParams || {}

    let originalAttr = DmgAttr.getAttr({ id, weapon, attr, char: this.char, game })

    // RealTeam：计算前一次性预载真实队友面板数据（未启用/无数据时为 null，走原有预设）
    const realTeamCtx = await RealTeam.prepare(this.profile, this.char)

    // RealTeam：仅在启用且有真实队友面板时扫组队条目，限定真实数值注入范围
    if (realTeamCtx) {
      const teamEngs = new Set()
      const scanTeamParams = (p) => {
        if (!p || typeof p !== 'object') return
        for (const k of Object.keys(p)) {
          const m = /_(best|mid|low)$/.exec(k)
          if (m) teamEngs.add(k.slice(0, m.index))
        }
      }
      scanTeamParams(defParams)
      lodash.forEach(details, (d) => {
        if (lodash.isFunction(d)) return
        try {
          scanTeamParams(lodash.isFunction(d?.params) ? d.params(meta) : d?.params)
        } catch (e) {
          logger.debug(`[RealTeam] 扫描组队条目参数失败(跳过该条): ${e.message}`)
        }
      })
      realTeamCtx.teamEngs = teamEngs
      await RealTeam.enrich(realTeamCtx)
    }

    buffs = this.getBuffs(buffs, isolated)

    let { msg } = DmgAttr.calcAttr({ originalAttr, buffs, artis, meta, params: defParams || {}, game })
    let msgList = []

    let ret = []
    let detailMap = []
    let dmgRet = []
    let dmgDetail = {}

    if (idxIsInput) {
      dmgIdx = --dmgIdx < 0 ? 0 : dmgIdx
    }

    if (mode === 'single') {
      dmgIdx = defDmgIdx > -1 ? defDmgIdx : 0
    }

    const defaultIdx = defDmgKey ? Object.entries(details || {}).find(([, detail]) => detail?.dmgKey === defDmgKey)?.[0] : defDmgIdx
    lodash.forEach(details, (detail, detailSysIdx) => {
      if (mode === 'target' && Number(detailSysIdx) !== targetIdx) return
      if (mode === 'single') {
        if (defDmgKey) {
          if (detail.dmgKey !== defDmgKey) {
            return true
          }
        } else if (detailSysIdx !== dmgIdx) {
          return true
        }
      }

      if (lodash.isFunction(detail)) {
        let { attr } = DmgAttr.calcAttr({ originalAttr, artis, buffs, meta })
        let ds = lodash.merge({ talent }, DmgAttr.getDs(attr, meta))
        detail = detail({ ...ds, attr, profile })
      }
      if (detail.isStatic) {
        return
      }
      if (detail.cons && meta.cons < detail.cons * 1) {
        return
      }

      // RealTeam：组队条目参数富化（有真实队友面板用真实数据，无则保持预设）
      let params = RealTeam.apply(
        lodash.merge({}, defParams, lodash.isFunction(detail?.params) ? detail?.params(meta) : detail?.params || {}),
        realTeamCtx
      )
      let { attr, msg } = DmgAttr.calcAttr({ originalAttr, buffs, artis, meta, params, talent: detail.talent || '', game })

      let ds = lodash.merge({ talent }, DmgAttr.getDs(attr, meta, params))
      ds.artis = artis
      if (detail.check && !detail.check(ds)) {
        return
      }

      let dmg = DmgCalc.getDmgFn({ ds, attr, level: profile.level, enemyLv, showDetail: detail.showDetail, game, params })
      let basicDmgRet

      if (detail.dmg) {
        basicDmgRet = detail.dmg(ds, dmg)
        detail.userIdx = detailMap.length
        detailMap.push(detail)
        let renderedTitle = typeof detail.title === 'function' ? detail.title(ds) : (detail.title || '')
        // 三队友都是真实面板时去掉预设前缀，直接显示队伍名（对比条目保留原标签）
        if (params._realTeam === 'all' && !params._isTierCompare) renderedTitle = renderedTitle.replace(/^(高配|中配|低配|标配)\s*/, '')
        ret.push({
          idx: detailSysIdx,
          title: renderedTitle,
          ...basicDmgRet
        })
      }
      msgList.push(msg)
    })

    if (mode === 'dmg') {
      let detail
      if (idxIsInput && detailMap[dmgIdx]) {
        detail = detailMap[dmgIdx]
      } else if (idxIsInput) {
        throw new MiaoError(`序号输入错误：${this.char.name}最多只支持${detailMap.length}种伤害计算哦`)
      } else if (!lodash.isUndefined(defDmgIdx) && details[defDmgIdx]) {
        detail = details[defDmgIdx]
      } else {
        detail = detailMap[0]
      }

      if (lodash.isFunction(detail)) {
        let { attr } = DmgAttr.calcAttr({ originalAttr, buffs, artis, meta })
        let ds = lodash.merge({ talent }, DmgAttr.getDs(attr, meta))
        detail = detail({ ...ds, attr, profile })
      }
      let basicRet = lodash.merge({}, ret[detail.userIdx] || ret[defDmgIdx])
      dmgDetail = {
        title: basicRet.title || detail.title,
        userIdx: detail.userIdx || defDmgIdx,
        basicRet,
        attr: []
      }

      let { attrMap } = LlmMeta.getMeta(game, 'arti')

      mainAttr = mainAttr.split(',')
      // RealTeam：伤害变换模式同样走真实队友参数富化
      let params = RealTeam.apply(
        lodash.merge({}, defParams, lodash.isFunction(detail.params) ? detail.params(meta) : detail.params || {}),
        realTeamCtx
      )
      let basicDmg = dmgDetail.basicRet
      lodash.forEach(mainAttr, (reduceAttr) => {
        dmgDetail.attr.push(attrMap[reduceAttr])
        let rowData = []
        lodash.forEach(mainAttr, (incAttr) => {
          if (incAttr === reduceAttr) {
            rowData.push({ type: 'na' })
            return
          }
          let { attr } = DmgAttr.calcAttr({
            originalAttr,
            buffs,
            artis,
            meta,
            params,
            incAttr,
            reduceAttr,
            talent: detail.talent || '',
            game
          })
          let ds = lodash.merge({ talent }, DmgAttr.getDs(attr, meta, params))
          ds.artis = artis
          let dmg = DmgCalc.getDmgFn({ ds, attr, level: profile.level, enemyLv, game, params })
          if (detail.dmg) {
            let dmgCalcRet = detail.dmg(ds, dmg)
            rowData.push({
              type: dmgCalcRet.avg === basicDmg.avg ? 'avg' : (dmgCalcRet.avg > basicDmg.avg ? 'gt' : 'lt'),
              ...dmgCalcRet
            })
          }
        })
        dmgRet.push(rowData)
      })
    }

    if (mode === 'single' || mode === 'target') {
      return ret[0] || false
    }
    return {
      defaultIdx: Number(defaultIdx) >= 0 ? Number(defaultIdx) : (ret[0]?.idx ?? -1),
      ret,
      msg: msgList[idxIsInput ? dmgIdx : (defDmgIdx > -1 ? defDmgIdx : dmgIdx)] || msg,
      msgList,
      dmgRet,
      enemyName,
      dmgCfg: dmgDetail,
      enemyLv,
      createdBy
    }
  }
}
