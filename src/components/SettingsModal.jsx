import React, { useState } from 'react'
import { MODELS, DEFAULT_MODEL, normalizeModel, fetchModels } from '../api/deepseek.js'

export default function SettingsModal({ settings, setSettings, project, setProject, onClose, showToast }) {
  const [apiKey, setApiKey] = useState(settings.apiKey || '')
  const [model, setModel] = useState(normalizeModel(settings.model || DEFAULT_MODEL))
  const [baseUrl, setBaseUrl] = useState(settings.baseUrl || 'https://api.deepseek.com')
  const [temperature, setTemperature] = useState(settings.temperature ?? 1.0)
  const [maxTokens, setMaxTokens] = useState(settings.maxTokens ?? 4096)
  const [contextBudget, setContextBudget] = useState(settings.contextBudget ?? 24000)
  const [showKey, setShowKey] = useState(false)
  const [models, setModels] = useState(MODELS)
  const [refreshing, setRefreshing] = useState(false)

  const save = () => {
    if (!apiKey.trim()) {
      showToast('API Key 不能为空', 'warn')
      return
    }
    setSettings(s => ({ ...s, apiKey: apiKey.trim(), model, baseUrl: baseUrl.trim() }))
    setProject(p => ({ ...p, settings: { ...p.settings, temperature, maxTokens, contextBudget } }))
    showToast('设置已保存', 'success')
    onClose()
  }

  // 从 API 实时刷新可用模型列表
  const refreshModels = async () => {
    if (!apiKey.trim()) {
      showToast('请先填写 API Key 再刷新模型列表', 'warn')
      return
    }
    setRefreshing(true)
    try {
      const list = await fetchModels({ apiKey: apiKey.trim(), baseUrl: baseUrl.trim() })
      if (list.length === 0) {
        showToast('接口未返回模型，已保留默认列表', 'warn')
        return
      }
      setModels(list)
      // 若当前选中的模型不在新列表里，自动切到第一个
      if (!list.some(m => m.id === model)) {
        setModel(list[0].id)
      }
      showToast(`已从 API 获取 ${list.length} 个模型`, 'success')
    } catch (e) {
      showToast(e.message || '刷新失败，已保留默认列表', 'error')
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <div className="modal-mask" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h3>⚙️ 设置</h3>
          <button className="icon-btn" onClick={onClose}>✕</button>
        </div>

        <div className="modal-body">
          <label className="field">
            <span className="field-label">DeepSeek API Key <em>（必填，仅保存在本机浏览器/设备，不会上传到任何服务器）</em></span>
            <div className="key-input">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                placeholder="sk-..."
                onChange={e => setApiKey(e.target.value)}
              />
              <button className="btn btn-small" onClick={() => setShowKey(s => !s)}>{showKey ? '隐藏' : '显示'}</button>
            </div>
          </label>

          <div className="form-grid">
            <label className="field">
              <span className="field-label">模型</span>
              <select value={model} onChange={e => setModel(e.target.value)}>
                {models.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
              <span className="hint">默认 DeepSeek V4 系列；点击右侧按钮可从 API 实时获取最新模型。</span>
            </label>
            <label className="field">
              <span className="field-label">API 地址</span>
              <input type="text" value={baseUrl} onChange={e => setBaseUrl(e.target.value)} />
            </label>
          </div>

          <div className="form-row-inline" style={{ marginTop: -8 }}>
            <button className="btn btn-small" onClick={refreshModels} disabled={refreshing}>
              {refreshing ? '⏳ 刷新中…' : '🔄 从 API 刷新模型列表'}
            </button>
            <span className="hint">适用于官方新增/改名模型时。</span>
          </div>

          <div className="form-grid" style={{ marginTop: 14 }}>
            <label className="field">
              <span className="field-label">温度（创造性）</span>
              <input
                type="number"
                min={0} max={2} step={0.1}
                value={temperature}
                onChange={e => setTemperature(parseFloat(e.target.value) || 1.0)}
              />
              <span className="hint">0=严谨稳定，2=天马行空，默认 1.0</span>
            </label>
            <label className="field">
              <span className="field-label">单次最大输出（token）</span>
              <input
                type="number"
                min={512} max={8192} step={256}
                value={maxTokens}
                onChange={e => setMaxTokens(parseInt(e.target.value) || 4096)}
              />
            </label>
          </div>

          <label className="field">
            <span className="field-label">前文上下文预算（token） <em>生成新章时携带多少前文</em></span>
            <input
              type="number"
              min={2000} max={64000} step={1000}
              value={contextBudget}
              onChange={e => setContextBudget(parseInt(e.target.value) || 24000)}
            />
            <span className="hint">预算越大 AI 越了解前文，但费用和耗时更高。默认 24000。</span>
          </label>
        </div>

        <div className="modal-foot">
          <button className="btn btn-ghost" onClick={onClose}>取消</button>
          <button className="btn btn-primary" onClick={save}>保存</button>
        </div>
      </div>
    </div>
  )
}
