/**
 * 面板生僻字补字
 */

import fs from 'node:fs'
import MiaoRender from '../../miao-plugin/components/common/Render.js'

const FONT_URL = new URL('../resources/common/font/panel-fallback.woff', import.meta.url)

// 与 panel-fallback.woff 内容对应的码点清单
const UNICODES = [
  'U+4E42', 'U+4F23', 'U+50CA', 'U+52E0', 'U+53C4', 'U+547F', 'U+55F1', 'U+57DC',
  'U+5DC9', 'U+5EFB', 'U+66DA', 'U+670F', 'U+696F', 'U+6B48', 'U+6D11', 'U+6EC9',
  'U+712E', 'U+715F', 'U+7201', 'U+7268', 'U+72DB', 'U+72DD', 'U+7395', 'U+755F',
  'U+7560', 'U+791C', 'U+7950', 'U+798B', 'U+7B65', 'U+7B99', 'U+7BE0', 'U+7E20',
  'U+7EAE', 'U+7FFE', 'U+8429', 'U+8619', 'U+8675', 'U+8852', 'U+8BAC', 'U+8FF4',
  'U+90E4', 'U+91ED', 'U+94D3', 'U+96EB', 'U+9815', 'U+9E30', 'U+9E3B', 'U+9E4D', 'U+9E6E'
].join(',')

let styleCache
function glyphStyle () {
  if (styleCache !== undefined) return styleCache
  try {
    const buf = fs.readFileSync(FONT_URL)
    if (buf.toString('ascii', 0, 4) !== 'wOFF') throw new Error('补字字体不是有效的 WOFF 文件')
    const face = `@font-face{font-family:'YS';src:url("data:font/woff;base64,${buf.toString('base64')}")format("woff");unicode-range:${UNICODES}`
    styleCache = `<style data-lolomi-panel-font>${face}</style>`
    logger?.mark?.('[lolomi-calc] 生僻字补字已启用')
  } catch (e) {
    logger?.warn?.(`[lolomi-calc] 面板补字未启用，保留原渲染：${e.message}`)
    styleCache = ''
  }
  return styleCache
}

function injectGlyph (data) {
  const style = glyphStyle()
  if (!style || !data) return data
  if (typeof data.copyright === 'string') return { ...data, copyright: data.copyright + style }
  if (data.sys && typeof data.sys.copyright === 'string') {
    return { ...data, sys: { ...data.sys, copyright: data.sys.copyright + style } }
  }
  return { ...data, copyright: style }
}

let patched = false

/**
 * 有异常原样放行，不影响出图
 */
export function patchMiaoPanelFont () {
  if (patched || MiaoRender.render._lolomiGlyph) return
  patched = true
  const origRender = MiaoRender.render

  MiaoRender.render = async function (path, params, cfg) {
    const runtime = cfg?.e?.runtime
    if (!runtime || typeof runtime.render !== 'function') {
      return origRender.call(this, path, params, cfg)
    }
    const realRender = runtime.render.bind(runtime)
    const shell = Object.create(runtime)
    shell.render = function (plugin, p, prm, opts) {
      try {
        const origBefore = opts && opts.beforeRender
        if (typeof origBefore === 'function') {
          opts = {
            ...opts,
            beforeRender (ctx) {
              const result = origBefore.call(this, ctx)
              return result && typeof result.then === 'function' ? result.then(injectGlyph) : injectGlyph(result)
            }
          }
        }
      } catch (e) {
      }
      return realRender(plugin, p, prm, opts)
    }
    const e = Object.create(cfg.e, { runtime: { value: shell } })
    return origRender.call(this, path, params, { ...cfg, e })
  }
  MiaoRender.render._lolomiGlyph = true
}
