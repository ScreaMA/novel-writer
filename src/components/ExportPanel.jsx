import React, { useState } from 'react'
import { exportTxt, exportEpub } from '../utils/export.js'

export default function ExportPanel({ project, showToast }) {
  const [format, setFormat] = useState('txt')
  const [mode, setMode] = useState('whole')
  const [author, setAuthor] = useState('')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)

  const writtenChapters = project.chapters.filter(c => c.content && c.content.trim())
  const pendingChapters = project.chapters.filter(c => !(c.content && c.content.trim()))

  const doExport = async () => {
    if (writtenChapters.length === 0) {
      showToast('还没有已写好的章节，无法导出', 'warn')
      return
    }
    if (pendingChapters.length > 0) {
      if (!confirm(`还有 ${pendingChapters.length} 章未写，导出将只包含已写章节。继续？`)) return
    }
    setBusy(true)
    setProgress(0)
    try {
      const opts = {
        title: project.title,
        author,
        chapters: writtenChapters,
        mode,
        onProgress: p => setProgress(Math.round(p * 100))
      }
      if (format === 'txt') {
        await exportTxt(opts)
      } else {
        await exportEpub(opts)
      }
      setProgress(100)
      showToast('导出完成', 'success')
    } catch (e) {
      console.error(e)
      showToast('导出失败：' + (e.message || e), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>📦 导出打包</h2>
        <p className="hint">把写好的小说导出为 TXT 或 EPUB 电子书，支持「整章成书」与「每章一个文件」两种方式。</p>
      </div>

      <div className="export-grid">
        <div className="export-card">
          <h3>1. 选择格式</h3>
          <div className="radio-cards">
            <label className={`radio-card ${format === 'txt' ? 'active' : ''}`}>
              <input type="radio" name="format" checked={format === 'txt'} onChange={() => setFormat('txt')} />
              <span className="rc-icon">📄</span>
              <span className="rc-title">TXT 纯文本</span>
              <span className="rc-desc">通用性最强，任何设备都能打开</span>
            </label>
            <label className={`radio-card ${format === 'epub' ? 'active' : ''}`}>
              <input type="radio" name="format" checked={format === 'epub'} onChange={() => setFormat('epub')} />
              <span className="rc-icon">📚</span>
              <span className="rc-title">EPUB 电子书</span>
              <span className="rc-desc">适合阅读器 / 手机阅读 App，带目录</span>
            </label>
          </div>
        </div>

        <div className="export-card">
          <h3>2. 打包方式</h3>
          <div className="radio-cards">
            <label className={`radio-card ${mode === 'whole' ? 'active' : ''}`}>
              <input type="radio" name="mode" checked={mode === 'whole'} onChange={() => setMode('whole')} />
              <span className="rc-icon">📖</span>
              <span className="rc-title">整章成书</span>
              <span className="rc-desc">全部章节合为一个文件</span>
            </label>
            <label className={`radio-card ${mode === 'split' ? 'active' : ''}`}>
              <input type="radio" name="mode" checked={mode === 'split'} onChange={() => setMode('split')} />
              <span className="rc-icon">🗂️</span>
              <span className="rc-title">每章一个文件</span>
              <span className="rc-desc">压缩为 ZIP 包，内含目录+各章</span>
            </label>
          </div>
        </div>

        <div className="export-card">
          <h3>3. 图书信息</h3>
          <label className="field">
            <span className="field-label">作者署名</span>
            <input type="text" value={author} placeholder="笔名（可选）" onChange={e => setAuthor(e.target.value)} />
          </label>
          <div className="export-stats">
            <div><strong>{writtenChapters.length}</strong><span>已写章节</span></div>
            <div><strong>{project.chapters.length - writtenChapters.length}</strong><span>未写章节</span></div>
            <div><strong>{(writtenChapters.reduce((s, c) => s + (c.content?.length || 0), 0) / 10000).toFixed(1)}</strong><span>万字</span></div>
          </div>
        </div>
      </div>

      {busy && (
        <div className="progress-bar">
          <div className="progress-fill" style={{ width: `${progress}%` }} />
          <span>{progress}%</span>
        </div>
      )}

      <div className="export-actions">
        <button className="btn btn-primary btn-lg" onClick={doExport} disabled={busy}>
          {busy ? `⏳ 正在打包… ${progress}%` : '⬇️ 开始导出'}
        </button>
        <span className="hint">
          {format === 'txt' && (mode === 'whole' ? '输出：书名_整本.txt' : '输出：书名_分章TXT.zip')}
          {format === 'epub' && (mode === 'whole' ? '输出：书名_整本.epub' : '输出：书名_分章EPUB.zip')}
        </span>
      </div>
    </div>
  )
}
