// 项目数据持久化（localStorage）
// 数据结构：
// {
//   id, title, createdAt, updatedAt,
//   style: { genre, tone, pov, stylePrompt, rules, forbidden, sampleText },
//   outline: { premise, chapters: [{id, title, summary, status}], generatedAt },
//   chapters: [{ id, outlineId, title, content, versions: [{content, note, ts}], feedback, status, updatedAt }],
//   chat: [{ id, role: 'user'|'assistant', content, ts }],   // 剧情讨论区历史
//   settings: { apiKey, model, baseUrl, temperature, maxTokens, contextBudget }
// }

const LS_KEY = 'novel-studio-data-v1'
const LS_SETTINGS_KEY = 'novel-studio-settings-v1'

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

export const EMPTY_PROJECT = () => ({
  id: uid(),
  title: '未命名小说',
  createdAt: Date.now(),
  updatedAt: Date.now(),
  style: {
    genre: '玄幻',
    tone: '',
    pov: '第三人称',
    stylePrompt: '',
    rules: '',
    forbidden: '',
    sampleText: ''
  },
  outline: {
    premise: '',
    chapters: [],
    generatedAt: null
  },
  chapters: [],
  chat: [],
  settings: {
    apiKey: '',
    model: 'deepseek-v4-flash',
    baseUrl: 'https://api.deepseek.com',
    temperature: 1.0,
    maxTokens: 4096,
    contextBudget: 24000
  }
})

let cache = null

export function loadProject() {
  if (cache) return cache
  try {
    const raw = localStorage.getItem(LS_KEY)
    if (raw) {
      const data = JSON.parse(raw)
      cache = normalize(mergeDeep(EMPTY_PROJECT(), data))
      return cache
    }
  } catch (e) {
    console.warn('加载项目数据失败', e)
  }
  cache = EMPTY_PROJECT()
  return cache
}

export function saveProject(project) {
  cache = project
  project.updatedAt = Date.now()
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(project))
  } catch (e) {
    console.warn('保存项目数据失败', e)
  }
  return project
}

export function resetProject() {
  cache = null
  localStorage.removeItem(LS_KEY)
}

// ---- 设置（全局，独立于项目） ----
export function loadSettings() {
  try {
    const raw = localStorage.getItem(LS_SETTINGS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      // 迁移旧模型 ID（V3/R1 → V4）
      if (parsed.model === 'deepseek-chat') parsed.model = 'deepseek-v4-flash'
      if (parsed.model === 'deepseek-reasoner') parsed.model = 'deepseek-v4-pro'
      return parsed
    }
  } catch { /* ignore */ }
  return {}
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(settings))
  } catch (e) {
    console.warn('保存设置失败', e)
  }
}

function mergeDeep(base, extra) {
  if (Array.isArray(base) || Array.isArray(extra)) return extra ?? base
  if (typeof base === 'object' && base && typeof extra === 'object' && extra) {
    const out = { ...base }
    for (const k of Object.keys(extra)) {
      out[k] = mergeDeep(base[k], extra[k])
    }
    return out
  }
  return extra ?? base
}

function normalize(p) {
  if (!p.outline) p.outline = EMPTY_PROJECT().outline
  if (!p.outline.chapters) p.outline.chapters = []
  if (!p.chapters) p.chapters = []
  if (!p.style) p.style = EMPTY_PROJECT().style
  if (!p.chat) p.chat = []
  return p
}
