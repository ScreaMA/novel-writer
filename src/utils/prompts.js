// 提示词构建：把文风设置、大纲、前文组合成模型上下文
import { estimateTokens, truncateToTokens } from '../api/deepseek.js'

export const SYSTEM_ROLE = `你是一位专业的小说家，擅长中文长篇小说的创作。你的任务是帮助作者创作一部文风统一、情节连贯的长篇小说。创作时必须严格遵守作者提供的文风设定、写作规则与大纲，保持全篇风格一致。`

/**
 * 构建文风设定块（注入所有请求）
 */
export function buildStyleBlock(style) {
  const parts = []
  if (style?.genre) parts.push(`类型题材：${style.genre}`)
  if (style?.tone) parts.push(`整体基调：${style.tone}`)
  if (style?.pov) parts.push(`叙述视角：${style.pov}`)
  if (style?.stylePrompt) parts.push(`文风要求：${style.stylePrompt}`)
  if (style?.rules) parts.push(`写作规则：${style.rules}`)
  if (style?.forbidden) parts.push(`禁止事项（绝对不要出现）：${style.forbidden}`)
  if (style?.sampleText) parts.push(`风格范例（模仿此段落的语言风格）：\n${style.sampleText}`)
  if (parts.length === 0) return ''
  return `【文风设定】\n${parts.join('\n')}`
}

function buildOutlineBlock(outline) {
  const chs = outline?.chapters || []
  if (chs.length === 0) return ''
  const lines = chs.map((c, i) => `第${i + 1}章 ${c.title}：${c.summary || '（无摘要）'}`)
  return `【全书大纲】\n${lines.join('\n')}`
}

/**
 * 构建“生成单章正文”的 messages
 * @param {object} p { style, outline, premise, prevChapters: [{title, content}], current: {title, summary, index}, total }
 */
export function buildChapterMessages({ style, outline, premise, prevChapters = [], current, total }) {
  const system = [SYSTEM_ROLE, buildStyleBlock(style)].filter(Boolean).join('\n\n')
  const prevBlock = prevChapters.length
    ? `【前文内容】（以下为已完成的章节，供你衔接情节、保持文风，不要重复叙述）\n` +
      prevChapters.map((c, i) => `—— 第${i + 1}章 ${c.title} ——\n${c.content}`).join('\n\n')
    : ''

  const user = [
    premise ? `【故事设定】\n${premise}` : '',
    buildOutlineBlock(outline),
    prevBlock,
    `【当前任务】\n请撰写「第${current.index + 1}章 ${current.title}」。本章摘要：${current.summary || '（无）'}。全章共 ${total} 章。`,
    `【写作要求】\n1. 严格遵守【文风设定】中的要求，保持与全书一致的风格。\n2. 严格围绕本章摘要展开情节，与大纲一致。\n3. 本章要有完整的起承转合，结尾为下一章留下自然的衔接。\n4. 正文只输出章节内容本身，不要输出章节标题、不要输出任何解释或说明。`
  ].filter(Boolean).join('\n\n')

  return [{ role: 'system', content: system }, { role: 'user', content: user }]
}

/**
 * 构建“按意见修改章节”的 messages
 */
export function buildReviseMessages({ style, outline, chapter, feedback, revisionNote }) {
  const system = [SYSTEM_ROLE, buildStyleBlock(style)].filter(Boolean).join('\n\n')
  const user = [
    buildOutlineBlock(outline),
    `【原章节】\n${chapter.content}`,
    `【修改意见】\n${feedback}`,
    revisionNote ? `【补充说明】\n${revisionNote}` : '',
    `【任务】根据修改意见对原章节进行修改。要求：\n1. 保留原文中符合意见的部分。\n2. 如果意见涉及文风，请对照【文风设定】修正。\n3. 直接输出修改后的完整章节正文，不要输出章节标题、不要输出任何解释。`
  ].filter(Boolean).join('\n\n')
  return [{ role: 'system', content: system }, { role: 'user', content: user }]
}

/**
 * 构建“生成大纲”的 messages
 */
export function buildOutlineMessages({ premise, style, chapterCount, extras }) {
  const system = [SYSTEM_ROLE, buildStyleBlock(style)].filter(Boolean).join('\n\n')
  const user = [
    `【故事创意】\n${premise}`,
    extras ? `【补充要求】\n${extras}` : '',
    `【任务】请为这部小说生成一份完整的章节大纲，共 ${chapterCount} 章。`,
    `【格式要求】严格按以下格式输出，每章一行：\n第1章|章节标题|本章内容摘要（30~80字）\n第2章|章节标题|本章内容摘要\n……\n不要输出任何其他内容。`
  ].filter(Boolean).join('\n\n')
  return [{ role: 'system', content: system }, { role: 'user', content: user }]
}

/**
 * 解析大纲输出文本 → 章节数组
 */
export function parseOutlineText(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean)
  const chapters = []
  for (const line of lines) {
    // 支持 "第1章|标题|摘要" 和 "第1章 标题：摘要"
    let m = line.match(/^第?\s*(\d+)\s*章?\s*[|｜、.\s]\s*(.+)$/)
    if (!m) m = line.match(/^第?\s*(\d+)\s*章?\s*[：:]\s*(.+)$/)
    if (!m) continue
    const title = m[2]
    let summary = ''
    let t = title
    const sep = title.indexOf('|')
    if (sep > 0) {
      summary = title.slice(sep + 1).trim()
      t = title.slice(0, sep).trim()
    } else if (title.includes('：')) {
      const idx = title.indexOf('：')
      summary = title.slice(idx + 1).trim()
      t = title.slice(0, idx).trim()
    } else if (title.includes(':')) {
      const idx = title.indexOf(':')
      summary = title.slice(idx + 1).trim()
      t = title.slice(0, idx).trim()
    }
    chapters.push({ title: t || `第${m[1]}章`, summary })
  }
  return chapters
}

/**
 * 上下文预算：前文按预算截断
 */
export function fitPrevChapters(prevChapters, budget) {
  const out = []
  let used = 0
  for (const c of prevChapters) {
    const t = estimateTokens(c.content)
    if (used + t > budget) {
      const remain = budget - used
      if (remain > 300) out.push({ ...c, content: truncateToTokens(c.content, remain) })
      break
    }
    out.push(c)
    used += t
  }
  return out
}

// ---------------- 剧情讨论区 ----------------

/**
 * 剧情讨论区的系统角色设定：专业剧情写手，专精 H / TSF 题材，提供灵感与构思
 */
export const CHAT_SYSTEM_ROLE = `你是一位资深的网络小说剧情策划与灵感导师，专精「H（成人向亲密剧情）」与「TSF（性转换 / 身体转化）」题材的虚构创作。你热爱并深谙这两类题材的桥段设计、人物张力、情感节奏与读者心理。

你的工作方式是：
1. 主动从作者寥寥数语中挖掘设定潜力，快速抛出 2~4 个风格各异的剧情走向或桥段灵感。
2. 灵感要具体可落地：给出场景、人物互动、冲突点、伏笔与可能的反转，必要时给出简短对话片段或情节梗概。
3. 兼顾文风设定：提案的语言氛围、尺度与节奏贴合作者在【文风设定】中的要求。
4. 当作者对某个方向感兴趣时，继续深入细化：推进层次、人物关系、张力递进、结尾收束。
5. 如果作者需要的是完整剧情线而非单个灵感，也请给出分段的剧情结构（可对应到章节）。

注意：所有内容均为虚构文学创作范畴；尊重人物意愿，避免非自愿情节的直白描写；讨论中保持专业、克制，把重点放在剧情设计与情感张力上。`

/**
 * 构建剧情讨论的 messages（带历史 + 当前文风/大纲背景）
 * @param {object} p { style, outline, premise, history: [{role, content}], userText, contextBudget }
 */
export function buildChatMessages({ style, outline, premise, history = [], userText, contextBudget = 24000 }) {
  const system = [CHAT_SYSTEM_ROLE, buildStyleBlock(style)].filter(Boolean).join('\n\n')

  const bg = []
  if (premise) bg.push(`【当前故事设定】\n${premise}`)
  const outlineBlock = buildOutlineBlock(outline)
  if (outlineBlock) bg.push(outlineBlock)
  const bgBlock = bg.length ? bg.join('\n\n') : ''

  // 把历史消息装入预算（从后往前保留，最近的优先）
  let used = 0
  const kept = []
  for (let i = history.length - 1; i >= 0; i--) {
    const m = history[i]
    const t = estimateTokens(m.content || '')
    if (used + t > contextBudget) break
    kept.unshift(m)
    used += t
  }
  // 背景块也占用预算的一部分（最多 4000 token）
  const bgTrunc = bgBlock ? truncateToTokens(bgBlock, 4000) : ''
  if (bgTrunc) {
    // 若背景过大，从历史中让位：这里简单保证总和不超预算
    while (kept.length && used + estimateTokens(bgTrunc) > contextBudget) {
      used -= estimateTokens(kept.shift().content || '')
    }
  }

  const messages = [
    { role: 'system', content: system },
    ...kept.map(m => ({ role: m.role, content: m.content })),
    { role: 'user', content: [bgTrunc, userText].filter(Boolean).join('\n\n') }
  ]
  return messages
}

/**
 * 把一条灵感文本解析成可采纳进大纲的章节（标题 + 摘要）
 */
export function parseInspirationToChapter(text) {
  const t = String(text || '').trim()
  if (!t) return null
  const firstLine = t.split('\n').find(l => l.trim()) || ''
  const title = firstLine.length > 24 ? firstLine.slice(0, 24) + '…' : firstLine
  return {
    title: title || '灵感片段',
    summary: t.length > 300 ? t.slice(0, 300) + '…' : t
  }
}
