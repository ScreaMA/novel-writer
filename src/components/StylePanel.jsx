import React from 'react'

const GENRES = ['玄幻', '奇幻', '仙侠', '武侠', '都市', '科幻', '悬疑', '推理', '历史', '军事', '游戏', '体育', '言情', '青春', '现实', '轻小说', '其他']

export default function StylePanel({ project, setProject, showToast }) {
  const style = project.style

  const set = (key, value) => {
    setProject(p => ({ ...p, style: { ...p.style, [key]: value } }))
  }

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>🎨 文风设定</h2>
        <p className="hint">这里定义全书统一的文风。所有大纲生成、章节写作与修改都会严格遵守这里的设定，保证整部小说风格一致。</p>
      </div>

      <div className="form-grid">
        <label className="field">
          <span className="field-label">小说标题</span>
          <input
            type="text"
            value={project.title}
            placeholder="例如：长安十二时辰之后"
            onChange={e => setProject(p => ({ ...p, title: e.target.value }))}
          />
        </label>

        <label className="field">
          <span className="field-label">类型题材</span>
          <select value={style.genre} onChange={e => set('genre', e.target.value)}>
            {GENRES.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>

        <label className="field">
          <span className="field-label">整体基调</span>
          <input
            type="text"
            value={style.tone}
            placeholder="例如：热血激昂 / 悬疑压抑 / 轻松搞笑 / 温馨治愈"
            onChange={e => set('tone', e.target.value)}
          />
        </label>

        <label className="field">
          <span className="field-label">叙述视角</span>
          <select value={style.pov} onChange={e => set('pov', e.target.value)}>
            <option value="第三人称">第三人称</option>
            <option value="第一人称">第一人称</option>
            <option value="第二人称">第二人称</option>
            <option value="多人称切换">多人称切换</option>
          </select>
        </label>
      </div>

      <label className="field">
        <span className="field-label">文风要求 <em>（最重要，详细描述你想要的文风）</em></span>
        <textarea
          rows={5}
          value={style.stylePrompt}
          placeholder={'例如：\n· 语言精炼凝练，多用短句，少用成语堆砌\n· 对话鲜活有生活气息，人物语言各有特点\n· 环境描写克制，用动作和细节带出氛围\n· 节奏明快，每章结尾留钩子'}
          onChange={e => set('stylePrompt', e.target.value)}
        />
      </label>

      <label className="field">
        <span className="field-label">写作规则 <em>（结构、节奏、人称、时态等硬性规则）</em></span>
        <textarea
          rows={4}
          value={style.rules}
          placeholder={'例如：\n· 每章 2500~4000 字\n· 每章至少 3 次场景转换或冲突\n· 不使用第一人称内心独白超过 200 字\n· 主角团每人每 5 章内至少出场一次'}
          onChange={e => set('rules', e.target.value)}
        />
      </label>

      <label className="field">
        <span className="field-label">禁止事项 <em>（绝对不能出现的内容）</em></span>
        <textarea
          rows={3}
          value={style.forbidden}
          placeholder="例如：不出现现实地名/人名、不出现现代网络用语、不出现政治敏感内容、不使用'忽然''突然'等词"
          onChange={e => set('forbidden', e.target.value)}
        />
      </label>

      <label className="field">
        <span className="field-label">风格范例 <em>（一段你喜欢的范文，AI 会模仿其语言风格）</em></span>
        <textarea
          rows={6}
          value={style.sampleText}
          placeholder="粘贴一段你认可的文风范例……"
          onChange={e => set('sampleText', e.target.value)}
        />
      </label>

      <div className="panel-foot">
        <button className="btn btn-primary" onClick={() => showToast('文风设定已保存（自动保存）', 'success')}>
          保存设定
        </button>
        <span className="hint">所有修改都会自动保存到本地，无需手动点击。</span>
      </div>
    </div>
  )
}
