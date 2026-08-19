import React, { useEffect, useRef, useState } from 'react'
import { chatStream } from '../api/deepseek.js'
import { buildChatMessages, parseInspirationToChapter } from '../utils/prompts.js'
import { uid } from '../api/store.js'

export default function StoryChatPanel({ project, setProject, settings, showToast }) {
  const chat = project.chat || []
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [streamText, setStreamText] = useState('')
  const abortRef = useRef(null)
  const bottomRef = useRef(null)
  const inputRef = useRef(null)

  const send = async (text) => {
    const content = (text ?? input).trim()
    if (!content) return
    if (!settings.apiKey) {
      showToast('请先在“设置”中配置 DeepSeek API Key', 'warn')
      return
    }
    setInput('')
    setStreaming(true)
    setStreamText('')
    const controller = new AbortController()
    abortRef.current = controller

    // 把用户消息追加进历史
    setProject(p => ({ ...p, chat: [...(p.chat || []), { id: uid(), role: 'user', content, ts: Date.now() }] }))

    try {
      const history = [...chat, { role: 'user', content }]
      const messages = buildChatMessages({
        style: project.style,
        outline: project.outline,
        premise: project.outline.premise,
        history,
        userText: content,
        contextBudget: settings.contextBudget ?? 24000
      })
      const reply = await chatStream({
        apiKey: settings.apiKey,
        model: settings.model,
        baseUrl: settings.baseUrl,
        temperature: settings.temperature ?? 1.0,
        maxTokens: settings.maxTokens ?? 4096,
        messages,
        onDelta: d => setStreamText(t => t + d),
        signal: controller.signal
      })
      const finalText = (streamText + reply).trim()
      if (finalText) {
        setProject(p => ({ ...p, chat: [...(p.chat || []), { id: uid(), role: 'assistant', content: finalText, ts: Date.now() }] }))
      }
      setStreamText('')
    } catch (e) {
      // 流式中断时保留已生成的部分
      if (streamText.trim()) {
        setProject(p => ({ ...p, chat: [...(p.chat || []), { id: uid(), role: 'assistant', content: streamText.trim(), ts: Date.now() }] }))
        setStreamText('')
      }
      showToast(e.message || '发送失败', 'error')
    } finally {
      setStreaming(false)
      abortRef.current = null
    }
  }

  const stop = () => {
    abortRef.current?.abort()
  }

  const clearChat = () => {
    if (!confirm('确定清空全部讨论记录吗？')) return
    setProject(p => ({ ...p, chat: [] }))
    showToast('讨论记录已清空', 'success')
  }

  // 把一条灵感采纳进大纲（追加为新章节）
  const adoptToOutline = (content) => {
    const ch = parseInspirationToChapter(content)
    if (!ch) { showToast('没有可采纳的内容', 'warn'); return }
    const oc = { id: uid(), title: ch.title, summary: ch.summary }
    setProject(p => ({
      ...p,
      outline: { ...p.outline, chapters: [...p.outline.chapters, oc] },
      chapters: [...p.chapters, {
        id: uid(), outlineId: oc.id, title: oc.title, summary: oc.summary,
        content: '', versions: [], feedback: '', status: 'pending', updatedAt: null
      }]
    }))
    showToast('已采纳为大纲新章节，可到大纲区编辑', 'success')
  }

  const quickPrompts = [
    '给我 3 个 TSF 题材的剧情灵感',
    '帮我设计一段张力十足的 H 剧情',
    '把当前故事设定扩展出 5 个可能走向',
    '设计一个反差感强烈的主角转换桥段'
  ]

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [chat.length, streamText])

  const displayMessages = streamText ? [...chat, { id: 'streaming', role: 'assistant', content: streamText }] : chat

  return (
    <div className="panel chat-panel">
      <div className="panel-head chat-head">
        <h2>💬 剧情讨论</h2>
        <div className="chat-head-right">
          <span className="hint">AI 预设为专业剧情写手，专精 H / TSF 题材，可随时提供灵感与剧情构思。</span>
          <button className="btn btn-small" onClick={clearChat} disabled={chat.length === 0}>🗑️ 清空讨论</button>
        </div>
      </div>

      <div className="chat-window">
        {displayMessages.length === 0 ? (
          <div className="chat-empty">
            <p>👋 在这里和剧情写手聊聊你的构思</p>
            <p className="hint">它会结合你的文风设定与当前大纲，主动给出灵感。可以试试下面的快捷提问：</p>
            <div className="quick-prompts">
              {quickPrompts.map(q => (
                <button key={q} className="btn btn-small" onClick={() => send(q)} disabled={streaming}>{q}</button>
              ))}
            </div>
          </div>
        ) : (
          displayMessages.map(m => (
            <div key={m.id} className={`chat-msg ${m.role}`}>
              <div className="chat-bubble">
                <div className="chat-role">{m.role === 'user' ? '🧑 我' : '🤖 剧情写手'}</div>
                <div className="chat-text">
                  {m.content.split('\n').filter(l => l.trim()).map((line, i) => <p key={i}>{line}</p>)}
                </div>
                {m.role === 'assistant' && m.id !== 'streaming' && m.content.trim() && (
                  <div className="chat-actions">
                    <button className="btn btn-small btn-primary" onClick={() => adoptToOutline(m.content)}>
                      📌 采纳为大纲章节
                    </button>
                    <button className="btn btn-small" onClick={() => navigator.clipboard?.writeText(m.content).then(() => showToast('已复制', 'success')).catch(() => {})}>
                      📋 复制
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      <div className="chat-input-bar">
        <textarea
          ref={inputRef}
          rows={3}
          value={input}
          placeholder={'聊聊你的剧情想法……\n例如：想写一个「男高中生某天醒来变成青梅竹马的样子」的开局，帮我设计前 3 章的冲突'}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              send()
            }
          }}
          disabled={streaming}
        />
        <div className="chat-input-actions">
          <span className="hint">Enter 发送，Shift+Enter 换行</span>
          <div className="row-actions">
            {streaming && <button className="btn btn-danger" onClick={stop}>■ 停止</button>}
            <button className="btn btn-primary" onClick={() => send()} disabled={streaming || !input.trim()}>
              {streaming ? '⏳ 思考中…' : '➤ 发送'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
