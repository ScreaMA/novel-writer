import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { loadProject, saveProject, loadSettings, saveSettings, resetProject, uid, EMPTY_PROJECT } from './api/store.js'
import { DEFAULT_MODEL, normalizeModel } from './api/deepseek.js'
import StylePanel from './components/StylePanel.jsx'
import OutlinePanel from './components/OutlinePanel.jsx'
import ChapterPanel from './components/ChapterPanel.jsx'
import ExportPanel from './components/ExportPanel.jsx'
import StoryChatPanel from './components/StoryChatPanel.jsx'
import SettingsModal from './components/SettingsModal.jsx'

const TABS = [
  { id: 'style', label: '文风设定', icon: '🎨' },
  { id: 'outline', label: '大纲', icon: '🗺️' },
  { id: 'chat', label: '剧情讨论', icon: '💬' },
  { id: 'chapters', label: '章节写作', icon: '✍️' },
  { id: 'export', label: '导出打包', icon: '📦' }
]

export default function App() {
  const [project, setProjectState] = useState(() => loadProject())
  const [settings, setSettingsState] = useState(() => ({ ...loadSettings() }))
  const [activeTab, setActiveTab] = useState('style')
  const [showSettings, setShowSettings] = useState(false)
  const [toast, setToast] = useState(null)
  const toastTimer = useRef(null)

  const setProject = useCallback((updater) => {
    setProjectState(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      return saveProject(next)
    })
  }, [])

  const setSettings = useCallback((updater) => {
    setSettingsState(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      saveSettings(next)
      return next
    })
  }, [])

  const showToast = useCallback((msg, type = 'info') => {
    setToast({ msg, type, key: Date.now() })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 3500)
  }, [])

  // 同步项目设置到 settings（apiKey 独立存储，不随项目走）
  useEffect(() => {
    const merged = { ...project.settings, apiKey: settings.apiKey ?? project.settings.apiKey ?? '' }
    // apiKey 单独存，避免导出项目时泄露
  }, [project.settings, settings.apiKey])

  const apiKey = settings.apiKey ?? project.settings.apiKey ?? ''
  const mergedSettings = useMemo(() => ({
    ...project.settings,
    apiKey,
    model: normalizeModel(settings.model || project.settings.model || DEFAULT_MODEL),
    baseUrl: settings.baseUrl || project.settings.baseUrl || 'https://api.deepseek.com',
    temperature: settings.temperature ?? project.settings.temperature ?? 1.0,
    maxTokens: settings.maxTokens ?? project.settings.maxTokens ?? 4096,
    contextBudget: settings.contextBudget ?? project.settings.contextBudget ?? 24000
  }), [project.settings, settings, apiKey])

  const handleNewProject = () => {
    if (!confirm('确定要新建项目吗？当前项目数据将被清空（不可恢复）。')) return
    resetProject()
    setProjectState(loadProject())
    showToast('已新建项目', 'success')
  }

  const badge = project.outline.chapters.filter(c => c.id).length

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-icon">📖</span>
          <div>
            <h1>格调受难记</h1>
            <p className="brand-sub">{project.title}</p>
          </div>
        </div>
        <div className="topbar-actions">
          <button className="btn btn-ghost" onClick={handleNewProject}>新建项目</button>
          <button className="btn btn-ghost" onClick={() => setShowSettings(true)}>⚙️ 设置</button>
          {apiKey ? <span className="key-status ok">API Key 已配置</span> : <span className="key-status warn">未配置 API Key</span>}
        </div>
      </header>

      <nav className="tabs">
        {TABS.map(t => (
          <button
            key={t.id}
            className={`tab ${activeTab === t.id ? 'active' : ''}`}
            onClick={() => setActiveTab(t.id)}
          >
            <span className="tab-icon">{t.icon}</span>
            <span className="tab-label">{t.label}</span>
            {t.id === 'chapters' && badge > 0 && <span className="tab-badge">{badge}</span>}
          </button>
        ))}
      </nav>

      <main className="content">
        {activeTab === 'style' && <StylePanel project={project} setProject={setProject} showToast={showToast} />}
        {activeTab === 'outline' && (
          <OutlinePanel project={project} setProject={setProject} settings={mergedSettings} showToast={showToast} onNavigate={setActiveTab} />
        )}
        {activeTab === 'chapters' && (
          <ChapterPanel project={project} setProject={setProject} settings={mergedSettings} showToast={showToast} />
        )}
        {activeTab === 'chat' && (
          <StoryChatPanel project={project} setProject={setProject} settings={mergedSettings} showToast={showToast} />
        )}
        {activeTab === 'export' && (
          <ExportPanel project={project} setProject={setProject} showToast={showToast} />
        )}
      </main>

      {showSettings && (
        <SettingsModal
          settings={mergedSettings}
          setSettings={setSettings}
          project={project}
          setProject={setProject}
          onClose={() => setShowSettings(false)}
          showToast={showToast}
        />
      )}

      {toast && (
        <div key={toast.key} className={`toast ${toast.type}`}>
          {toast.msg}
        </div>
      )}
    </div>
  )
}
