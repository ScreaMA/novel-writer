import React, { useEffect, useRef, useState } from 'react'
import { chatStream } from '../api/deepseek.js'
import { buildChapterMessages, buildReviseMessages, fitPrevChapters } from '../utils/prompts.js'
import { uid } from '../api/store.js'

export default function ChapterPanel({ project, setProject, settings, showToast }) {
  const chapters = project.chapters
  const [activeIndex, setActiveIndex] = useState(0)
  const [generating, setGenerating] = useState(false)
  const [revising, setRevising] = useState(false)
  const [streamText, setStreamText] = useState('')
  const [feedbackDraft, setFeedbackDraft] = useState('')
  const [showVersions, setShowVersions] = useState(false)
  const abortRef = useRef(null)
  const bottomRef = useRef(null)

  const active = chapters[activeIndex]

  // 当前章大纲内容变化时重置标题
  useEffect(() => {
    if (activeIndex >= chapters.length) {
      setActiveIndex(Math.max(0, chapters.length - 1))
    }
  }, [chapters.length, activeIndex])

  const updateActive = (patch) => {
    setProject(p => {
      const list = p.chapters.map((c, i) => i === activeIndex ? { ...c, ...patch } : c)
      return { ...p, chapters: list }
    })
  }

  const isWritten = active?.content && active.content.trim().length > 0
  const statusText = active?.status === 'outline-changed'
    ? '⚠️ 大纲已修改，建议重新生成或按意见修改'
    : isWritten ? '✅ 已写' : '未写'

  const buildPrev = () => {
    const prevs = chapters.slice(0, activeIndex)
      .filter(c => c.content && c.content.trim())
      .map(c => ({ title: c.title, content: c.content }))
    return fitPrevChapters(prevs, settings.contextBudget || 24000)
  }

  const generateChapter = async () => {
    if (!settings.apiKey) {
      showToast('请先在“设置”中配置 DeepSeek API Key', 'warn')
      return
    }
    const oc = project.outline.chapters[activeIndex]
    if (!oc) { showToast('没有对应的大纲章节', 'error'); return }
    if (!oc.summary && !oc.title) {
      showToast('本章大纲为空，请先在大纲区填写标题或摘要', 'warn')
      return
    }
    setGenerating(true)
    setStreamText('')
    const controller = new AbortController()
    abortRef.current = controller
    try {
      const messages = buildChapterMessages({
        style: project.style,
        outline: project.outline,
        premise: project.outline.premise,
        prevChapters: buildPrev(),
        current: { index: activeIndex, title: oc.title, summary: oc.summary },
        total: chapters.length
      })
      const text = await chatStream({
        apiKey: settings.apiKey,
        model: settings.model,
        baseUrl: settings.baseUrl,
        temperature: settings.temperature ?? 1.0,
        maxTokens: settings.maxTokens ?? 4096,
        messages,
        onDelta: d => setStreamText(t => t + d),
        signal: controller.signal
      })
      const finalText = (streamText + text).trim()
      updateActive({
        content: finalText,
        versions: [{ id: uid(), content: finalText, note: 'AI 生成', ts: Date.now() }],
        status: 'written',
        updatedAt: Date.now()
      })
      setStreamText('')
      showToast(`第 ${activeIndex + 1} 章生成完成`, 'success')
    } catch (e) {
      if (streamText) {
        // 保留已生成的部分
        updateActive({
          content: streamText.trim(),
          versions: [{ id: uid(), content: streamText.trim(), note: 'AI 生成（中断）', ts: Date.now() }],
          status: 'written',
          updatedAt: Date.now()
        })
      }
      showToast(e.message || '生成失败', 'error')
    } finally {
      setGenerating(false)
      abortRef.current = null
    }
  }

  const reviseChapter = async () => {
    const fb = feedbackDraft.trim()
    if (!fb) { showToast('请先填写修改意见', 'warn'); return }
    if (!settings.apiKey) { showToast('请先配置 API Key', 'warn'); return }
    if (!active?.content) { showToast('本章还没有内容', 'warn'); return }
    setRevising(true)
    setStreamText('')
    const controller = new AbortController()
    abortRef.current = controller
    try {
      const messages = buildReviseMessages({
        style: project.style,
        outline: project.outline,
        chapter: { content: active.content },
        feedback: fb,
        revisionNote: ''
      })
      const text = await chatStream({
        apiKey: settings.apiKey,
        model: settings.model,
        baseUrl: settings.baseUrl,
        temperature: settings.temperature ?? 1.0,
        maxTokens: settings.maxTokens ?? 4096,
        messages,
        onDelta: d => setStreamText(t => t + d),
        signal: controller.signal
      })
      const finalText = (streamText + text).trim()
      updateActive({
        content: finalText,
        versions: [...(active.versions || []), { id: uid(), content: finalText, note: `按意见修改：${fb.slice(0, 50)}`, ts: Date.now() }],
        status: 'written',
        updatedAt: Date.now()
      })
      setFeedbackDraft('')
      setStreamText('')
      showToast('已按意见修改完成', 'success')
    } catch (e) {
      showToast(e.message || '修改失败', 'error')
    } finally {
      setRevising(false)
      abortRef.current = null
    }
  }

  const restoreVersion = (v) => {
    updateActive({
      content: v.content,
      versions: [...(active.versions || []), { id: uid(), content: v.content, note: `回滚到 ${v.note}`, ts: Date.now() }],
      status: 'written',
      updatedAt: Date.now()
    })
    setShowVersions(false)
    showToast('已回滚到所选版本', 'success')
  }

  const stopGeneration = () => {
    abortRef.current?.abort()
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [streamText])

  const displayText = streamText || active?.content || ''

  return (
    <div className="panel chapter-panel">
      <div className="chapter-layout">
        <aside className="chapter-list">
          <div className="chapter-list-head">
            <h3>章节</h3>
            <span className="count">{chapters.length}</span>
          </div>
          {chapters.length === 0 ? (
            <div className="empty-state small">
              <p>暂无章节。</p>
              <p>请先到「大纲」区生成大纲。</p>
            </div>
          ) : (
            <div className="chapter-nav">
              {chapters.map((c, i) => (
                <button
                  key={c.id}
                  className={`chapter-nav-item ${i === activeIndex ? 'active' : ''} ${c.status === 'outline-changed' ? 'changed' : ''}`}
                  onClick={() => { setActiveIndex(i); setStreamText(''); setShowVersions(false) }}
                >
                  <span className="ch-no">{i + 1}</span>
                  <span className="ch-title">{c.title || '未命名'}</span>
                  <span className={`dot ${c.content?.trim() ? 'done' : ''}`} />
                </button>
              ))}
            </div>
          )}
        </aside>

        <section className="chapter-editor">
          {!active ? (
            <div className="empty-state">
              <p>请先到「大纲」区生成大纲。</p>
            </div>
          ) : (
            <>
              <div className="chapter-head">
                <div>
                  <h2>第 {activeIndex + 1} 章 · {active.title || '未命名章节'}</h2>
                  <p className="chapter-summary">{active.summary || '（本章无摘要）'}</p>
                </div>
                <span className={`chapter-status st-${active.status || 'pending'}`}>{statusText}</span>
              </div>

              <div className="chapter-toolbar">
                <button
                  className="btn btn-primary"
                  onClick={generateChapter}
                  disabled={generating || revising}
                >
                  {generating ? '⏳ 生成中…' : isWritten ? '🔁 重新生成' : '✍️ 生成本章'}
                </button>
                {(generating || revising) && (
                  <button className="btn btn-danger" onClick={stopGeneration}>■ 停止</button>
                )}
                <button
                  className="btn"
                  onClick={() => setShowVersions(v => !v)}
                  disabled={!active.versions?.length}
                >
                  🕘 版本历史（{active.versions?.length || 0}）
                </button>
                {isWritten && (
                  <button
                    className="btn"
                    onClick={() => navigator.clipboard?.writeText(active.content).then(() => showToast('已复制到剪贴板', 'success')).catch(() => {})}
                  >
                    📋 复制
                  </button>
                )}
              </div>

              {showVersions && active.versions?.length > 0 && (
                <div className="versions">
                  <h4>版本历史（点击回滚）</h4>
                  {active.versions.map((v, i) => (
                    <button key={v.id} className="version-item" onClick={() => restoreVersion(v)}>
                      <span className="v-note">{v.note}</span>
                      <span className="v-time">{new Date(v.ts).toLocaleString('zh-CN')}</span>
                      <span className="v-preview">{v.content.slice(0, 40)}…</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="chapter-content" onClick={() => { if (!generating && !revising) setShowVersions(false) }}>
                {displayText ? (
                  <div className="prose">
                    {displayText.split('\n').filter(l => l.trim()).map((line, i) => (
                      <p key={i}>{line}</p>
                    ))}
                  </div>
                ) : (
                  <div className="placeholder">
                    <p>📄 本章还没有内容</p>
                    <p>点击「生成本章」，AI 将结合文风设定、大纲与前文自动撰写。</p>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>

              <div className="feedback-box">
                <div className="feedback-head">
                  <h4>💬 提出修改意见</h4>
                  <span className="hint">生成后随时可以提出意见，AI 会据此修改本章</span>
                </div>
                <textarea
                  rows={3}
                  value={feedbackDraft}
                  placeholder={'例如：\n· 这段对话太拖沓，精简一半\n· 主角的反应不够果断，改成直接出手\n· 增加一个配角在窗外偷看的伏笔\n· 结尾改成悬念式收尾'}
                  onChange={e => setFeedbackDraft(e.target.value)}
                  disabled={revising}
                />
                <div className="feedback-actions">
                  <button
                    className="btn btn-secondary"
                    onClick={reviseChapter}
                    disabled={revising || generating || !isWritten || !feedbackDraft.trim()}
                  >
                    {revising ? '⏳ 修改中…' : '🛠️ 按意见修改'}
                  </button>
                  <span className="hint">每次修改都会保留一个版本，可在版本历史中回滚。</span>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
