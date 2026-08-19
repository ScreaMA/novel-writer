import React, { useState } from 'react'
import { chatStream } from '../api/deepseek.js'
import { buildOutlineMessages, parseOutlineText } from '../utils/prompts.js'
import { uid } from '../api/store.js'

export default function OutlinePanel({ project, setProject, settings, showToast, onNavigate }) {
  const [premise, setPremise] = useState(project.outline.premise)
  const [chapterCount, setChapterCount] = useState(Math.max(project.outline.chapters.length, 20))
  const [extras, setExtras] = useState('')
  const [generating, setGenerating] = useState(false)
  const [editingIndex, setEditingIndex] = useState(null)
  const [editDraft, setEditDraft] = useState({ title: '', summary: '' })

  const chapters = project.outline.chapters

  const canGenerate = premise.trim().length > 0

  const generateOutline = async () => {
    if (!canGenerate) {
      showToast('请先填写故事创意', 'warn')
      return
    }
    if (!settings.apiKey) {
      showToast('请先在“设置”中配置 DeepSeek API Key', 'warn')
      return
    }
    setGenerating(true)
    try {
      const messages = buildOutlineMessages({
        premise,
        style: project.style,
        chapterCount,
        extras
      })
      const text = await chatStream({
        apiKey: settings.apiKey,
        model: settings.model,
        baseUrl: settings.baseUrl,
        temperature: 0.8,
        maxTokens: 4096,
        messages
      })
      const parsed = parseOutlineText(text)
      if (parsed.length === 0) {
        showToast('AI 返回的内容无法解析为大纲，请重试或调整创意描述', 'error')
        return
      }
      const newChapters = parsed.map(c => ({ ...c, id: uid() }))
      setProject(p => ({
        ...p,
        outline: {
          ...p.outline,
          premise,
          chapters: newChapters,
          generatedAt: Date.now()
        },
        chapters: syncChapters(p, newChapters)
      }))
      showToast(`大纲生成成功，共 ${newChapters.length} 章`, 'success')
      onNavigate('chapters')
    } catch (e) {
      showToast(e.message || '生成失败', 'error')
    } finally {
      setGenerating(false)
    }
  }

  // 章节与大纲联动：保留已写内容，新章节补充，多余大纲章节保留为未写
  const syncChapters = (p, newOutlineChapters) => {
    const existing = p.chapters
    const map = new Map(existing.map(c => [c.outlineId, c]))
    return newOutlineChapters.map(oc => {
      const old = map.get(oc.id)
      return old
        ? { ...old, title: oc.title, summary: oc.summary } // 大纲改了标题/摘要，章节同步更新
        : {
            id: uid(),
            outlineId: oc.id,
            title: oc.title,
            summary: oc.summary,
            content: '',
            versions: [],
            feedback: '',
            status: 'pending',
            updatedAt: null
          }
    })
  }

  const updateChapterAt = (index, field, value) => {
    setProject(p => {
      const oc = { ...p.outline.chapters[index], [field]: value }
      const newOutline = p.outline.chapters.map((c, i) => i === index ? oc : c)
      const newChapters = p.chapters.map((c, i) => {
        if (i === index) {
          return { ...c, [field]: value, status: c.status === 'written' ? 'outline-changed' : c.status }
        }
        return c
      })
      return { ...p, outline: { ...p.outline, chapters: newOutline }, chapters: newChapters }
    })
  }

  const addChapter = () => {
    setProject(p => {
      const oc = { id: uid(), title: '新章节', summary: '' }
      const newOutline = [...p.outline.chapters, oc]
      return {
        ...p,
        outline: { ...p.outline, chapters: newOutline },
        chapters: [...p.chapters, {
          id: uid(), outlineId: oc.id, title: oc.title, summary: oc.summary,
          content: '', versions: [], feedback: '', status: 'pending', updatedAt: null
        }]
      }
    })
  }

  const removeChapter = (index) => {
    if (!confirm('确定删除这一章吗？已写内容也会被删除。')) return
    setProject(p => ({
      ...p,
      outline: { ...p.outline, chapters: p.outline.chapters.filter((_, i) => i !== index) },
      chapters: p.chapters.filter((_, i) => i !== index)
    }))
  }

  const moveChapter = (index, dir) => {
    const target = index + dir
    if (target < 0 || target >= chapters.length) return
    setProject(p => {
      const oc = [...p.outline.chapters]
      const ch = [...p.chapters]
      ;[oc[index], oc[target]] = [oc[target], oc[index]]
      ;[ch[index], ch[target]] = [ch[target], ch[index]]
      return { ...p, outline: { ...p.outline, chapters: oc }, chapters: ch }
    })
  }

  const startEdit = (index) => {
    setEditingIndex(index)
    setEditDraft({ title: chapters[index].title, summary: chapters[index].summary })
  }

  const saveEdit = () => {
    if (editingIndex === null) return
    updateChapterAt(editingIndex, 'title', editDraft.title)
    updateChapterAt(editingIndex, 'summary', editDraft.summary)
    setEditingIndex(null)
    showToast('大纲已更新，章节区已同步', 'success')
  }

  const statusText = (s) => ({
    pending: '未写',
    written: '已写',
    'outline-changed': '大纲已改'
  })[s] || s

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>🗺️ 大纲生成</h2>
        <p className="hint">先填写故事创意，AI 会生成完整章节大纲；大纲可在右侧直接编辑，章节写作区会实时跟随大纲变化。</p>
      </div>

      <div className="outline-layout">
        <div className="outline-left">
          <label className="field">
            <span className="field-label">故事创意 <em>（题材、世界观、主角、核心冲突、目标读者等）</em></span>
            <textarea
              rows={8}
              value={premise}
              placeholder={'例如：\n· 题材：都市异能\n· 世界观：2035 年，全球觉醒超能力，普通人沦为少数\n· 主角：林默，一个没有超能力的普通人，却掌握着所有超能力者的弱点档案\n· 核心冲突：他被迫卷入异能者阵营战争，用智慧对抗暴力\n· 风格：节奏快、爽点密集、带一点黑色幽默'}
              onChange={e => setPremise(e.target.value)}
            />
          </label>

          <div className="form-row-inline">
            <label className="field small">
              <span className="field-label">章节数</span>
              <input
                type="number"
                min={5}
                max={300}
                value={chapterCount}
                onChange={e => setChapterCount(Math.max(5, Math.min(300, parseInt(e.target.value) || 20)))}
              />
            </label>
            <label className="field grow">
              <span className="field-label">补充要求 <em>（可选）</em></span>
              <input
                type="text"
                value={extras}
                placeholder="例如：前 5 章要完成第一个小高潮；结局要开放式"
                onChange={e => setExtras(e.target.value)}
              />
            </label>
          </div>

          <button
            className="btn btn-primary btn-lg"
            onClick={generateOutline}
            disabled={generating || !canGenerate}
          >
            {generating ? '⏳ 正在生成大纲…' : '🚀 生成大纲'}
          </button>

          <div className="tip-box">
            <strong>提示：</strong>生成后可以拖动调整章节顺序、点击章节直接编辑标题与摘要。任何修改都会实时同步到「章节写作」区。
          </div>
        </div>

        <div className="outline-right">
          <div className="outline-list-head">
            <h3>章节大纲 <span className="count">{chapters.length} 章</span></h3>
            <button className="btn btn-small" onClick={addChapter}>＋ 添加章节</button>
          </div>

          {chapters.length === 0 ? (
            <div className="empty-state">
              <p>还没有大纲。</p>
              <p>填写左侧创意后点击「生成大纲」。</p>
            </div>
          ) : (
            <div className="outline-list">
              {chapters.map((c, i) => {
                const ch = project.chapters[i]
                return (
                  <div className={`outline-item ${ch?.status === 'outline-changed' ? 'changed' : ''}`} key={c.id}>
                    <div className="outline-item-top">
                      <span className="outline-no">第{i + 1}章</span>
                      {editingIndex === i ? (
                        <input
                          className="outline-title-input"
                          value={editDraft.title}
                          onChange={e => setEditDraft(d => ({ ...d, title: e.target.value }))}
                          placeholder="章节标题"
                        />
                      ) : (
                        <span className="outline-title">{c.title || '未命名章节'}</span>
                      )}
                      <span className={`chapter-status st-${ch?.status || 'pending'}`}>{statusText(ch?.status)}</span>
                    </div>
                    {editingIndex === i ? (
                      <div className="outline-edit">
                        <textarea
                          rows={2}
                          value={editDraft.summary}
                          onChange={e => setEditDraft(d => ({ ...d, summary: e.target.value }))}
                          placeholder="本章内容摘要"
                        />
                        <div className="row-actions">
                          <button className="btn btn-small btn-primary" onClick={saveEdit}>保存</button>
                          <button className="btn btn-small" onClick={() => setEditingIndex(null)}>取消</button>
                        </div>
                      </div>
                    ) : (
                      <p className="outline-summary">{c.summary || '（无摘要）'}</p>
                    )}
                    <div className="outline-actions">
                      <button className="icon-btn" title="上移" onClick={() => moveChapter(i, -1)} disabled={i === 0}>↑</button>
                      <button className="icon-btn" title="下移" onClick={() => moveChapter(i, 1)} disabled={i === chapters.length - 1}>↓</button>
                      <button className="icon-btn" title="编辑" onClick={() => startEdit(i)}>✎</button>
                      <button className="icon-btn danger" title="删除" onClick={() => removeChapter(i)}>✕</button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
