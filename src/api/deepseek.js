// DeepSeek API 客户端（OpenAI 兼容格式）
// 支持流式输出、超时、错误分类

const DEFAULT_BASE_URL = 'https://api.deepseek.com'
// 默认模型列表（DeepSeek V4 系列）。若官方更新，可在「设置」中点击「从 API 刷新模型列表」实时获取。
const DEFAULT_MODEL = 'deepseek-v4-flash'
const MODELS = [
  { id: 'deepseek-v4-flash', name: 'DeepSeek V4 Flash（快速，日常写作推荐）' },
  { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro（更强，长文质量高）' }
]

// 旧的模型 ID（V3/R1 时代），用于兼容历史数据自动迁移到新列表
const LEGACY_MODELS = ['deepseek-chat', 'deepseek-reasoner']

/**
 * 从 API 实时拉取可用模型列表（OpenAI 兼容 /models 接口）
 * @param {object} opts { apiKey, baseUrl }
 * @returns {Promise<Array<{id:string,name:string}>>}
 */
export async function fetchModels({ apiKey, baseUrl = DEFAULT_BASE_URL }) {
  if (!apiKey) throw new ApiError('请先填写 DeepSeek API Key', 'NO_KEY')
  const url = `${baseUrl.replace(/\/+$/, '')}/models`
  const res = await fetch(url, {
    method: 'GET',
    headers: { 'Authorization': `Bearer ${apiKey}` }
  })
  if (!res.ok) {
    if (res.status === 401) throw new ApiError('API Key 无效（401）', 'AUTH', res.status)
    throw new ApiError(`获取模型列表失败（HTTP ${res.status}）`, 'HTTP', res.status)
  }
  const json = await res.json()
  const data = Array.isArray(json?.data) ? json.data : []
  return data
    .map(m => ({ id: m.id, name: m.id }))
    .filter(m => typeof m.id === 'string' && m.id.trim())
}

/**
 * 规范化模型 ID：旧模型（deepseek-chat / deepseek-reasoner）自动映射到 V4 新模型
 */
export function normalizeModel(model) {
  if (!model) return DEFAULT_MODEL
  if (model === 'deepseek-chat') return 'deepseek-v4-flash'
  if (model === 'deepseek-reasoner') return 'deepseek-v4-pro'
  return model
}

export { DEFAULT_BASE_URL, DEFAULT_MODEL, MODELS, LEGACY_MODELS }

export class ApiError extends Error {
  constructor(message, code, status) {
    super(message)
    this.code = code
    this.status = status
  }
}

/**
 * 调用 DeepSeek Chat Completions（流式）
 * @param {object} opts
 * @param {string} opts.apiKey
 * @param {Array<{role:string,content:string}>} opts.messages
 * @param {string} [opts.model]
 * @param {string} [opts.baseUrl]
 * @param {number} [opts.temperature]
 * @param {number} [opts.maxTokens]
 * @param {(delta:string)=>void} [opts.onDelta] 流式增量回调
 * @param {AbortSignal} [opts.signal]
 * @returns {Promise<string>} 完整文本
 */
export async function chatStream({
  apiKey, messages, model = DEFAULT_MODEL, baseUrl = DEFAULT_BASE_URL,
  temperature = 1.0, maxTokens = 8192, onDelta, signal
}) {
  if (!apiKey) throw new ApiError('请先在“设置”中填写 DeepSeek API Key', 'NO_KEY')
  const url = `${baseUrl.replace(/\/+$/, '')}/chat/completions`
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 300000)
  const onAbort = () => controller.abort()
  signal?.addEventListener('abort', onAbort)

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
        stream: true
      }),
      signal: controller.signal
    })

    if (!res.ok) {
      let detail = ''
      try {
        const j = await res.json()
        detail = j?.error?.message || JSON.stringify(j)
      } catch { /* ignore */ }
      if (res.status === 401) {
        throw new ApiError(`API Key 无效或额度不足（401）：${detail}`, 'AUTH', res.status)
      }
      if (res.status === 429) {
        throw new ApiError(`请求过于频繁或余额不足（429）：${detail}`, 'RATE', res.status)
      }
      throw new ApiError(`请求失败（HTTP ${res.status}）：${detail}`, 'HTTP', res.status)
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''
    let full = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      // 按行解析 SSE
      const lines = buffer.split('\n')
      buffer = lines.pop()
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed.startsWith('data:')) continue
        const data = trimmed.slice(5).trim()
        if (data === '[DONE]') continue
        try {
          const json = JSON.parse(data)
          const delta = json?.choices?.[0]?.delta?.content
          if (delta) {
            full += delta
            onDelta?.(delta)
          }
        } catch { /* 忽略不完整 JSON */ }
      }
    }
    if (buffer.trim()) {
      const data = buffer.trim().slice(5).trim()
      if (data && data !== '[DONE]') {
        try {
          const json = JSON.parse(data)
          const delta = json?.choices?.[0]?.delta?.content
          if (delta) { full += delta; onDelta?.(delta) }
        } catch { /* ignore */ }
      }
    }
    return full
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new ApiError('请求超时或被取消', 'ABORT')
    }
    if (err instanceof ApiError) throw err
    if (err instanceof TypeError) {
      throw new ApiError('网络错误：无法连接 DeepSeek API，请检查网络或代理设置', 'NET')
    }
    throw err
  } finally {
    clearTimeout(timeoutId)
    signal?.removeEventListener('abort', onAbort)
  }
}

/**
 * 估算文本的 token 数（中英文混合近似：1 汉字 ≈ 1 token，1 英文词 ≈ 1.3 token）
 */
export function estimateTokens(text) {
  if (!text) return 0
  const cjk = (text.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length
  const other = text.length - cjk
  return Math.ceil(cjk * 1.0 + other / 2.2)
}

/**
 * 把文本截断到指定 token 预算（从尾部截断，保留开头完整信息）
 */
export function truncateToTokens(text, budget) {
  if (!text) return ''
  if (estimateTokens(text) <= budget) return text
  let lo = 0, hi = text.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (estimateTokens(text.slice(0, mid)) <= budget) lo = mid
    else hi = mid - 1
  }
  return text.slice(0, lo)
}

/**
 * 把一组文本按预算拼接（按优先级从高到低保留）
 */
export function packContext(parts, budget) {
  let used = 0
  const out = []
  for (const p of parts) {
    if (!p?.text) continue
    const remain = budget - used
    if (remain <= 0) break
    const t = truncateToTokens(p.text, remain)
    if (t) {
      out.push({ label: p.label, text: t })
      used += estimateTokens(t)
    }
  }
  return out
}
