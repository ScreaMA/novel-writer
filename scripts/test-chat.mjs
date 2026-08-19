// 剧情讨论区逻辑冒烟测试
// 运行：node scripts/test-chat.mjs
import { buildChatMessages, CHAT_SYSTEM_ROLE, parseInspirationToChapter } from '../src/utils/prompts.js'

let pass = 0, fail = 0
function check(name, cond) {
  if (cond) { pass++; console.log('  ✅', name) }
  else { fail++; console.log('  ❌', name) }
}

const style = {
  genre: '都市异能',
  tone: '暧昧',
  pov: '第三人称',
  stylePrompt: '细腻的心理描写',
  rules: '',
  forbidden: '',
  sampleText: ''
}

console.log('系统角色设定：')
check('预设专业剧情写手', CHAT_SYSTEM_ROLE.includes('剧情策划') || CHAT_SYSTEM_ROLE.includes('剧情写手'))
check('专精 H 题材', CHAT_SYSTEM_ROLE.includes('H') && CHAT_SYSTEM_ROLE.includes('亲密剧情'))
check('专精 TSF 题材', CHAT_SYSTEM_ROLE.includes('TSF') && CHAT_SYSTEM_ROLE.includes('性转换'))
check('提供灵感导向', CHAT_SYSTEM_ROLE.includes('灵感'))

console.log('讨论消息构建：')
const msgs = buildChatMessages({
  style,
  premise: '男高中生某天醒来变成青梅竹马的样子',
  outline: { chapters: [{ title: '第一章', summary: '开场' }] },
  history: [
    { role: 'user', content: '想写TSF' },
    { role: 'assistant', content: '好的，给你几个方向…' }
  ],
  userText: '继续深入第一个方向',
  contextBudget: 8000
})
check('system 含写手设定', msgs[0].role === 'system' && msgs[0].content.includes('文风设定'))
check('历史消息保留', msgs.length >= 3)
check('user 消息含当前提问', msgs[msgs.length - 1].content.includes('继续深入第一个方向'))
check('user 消息含故事设定背景', msgs[msgs.length - 1].content.includes('男高中生'))

console.log('上下文截断（历史超出预算时）：')
const longHistory = Array.from({ length: 30 }, (_, i) => ({
  role: i % 2 === 0 ? 'user' : 'assistant',
  content: '讨论内容'.repeat(200)
}))
const msgs2 = buildChatMessages({
  style, outline: {}, history: longHistory,
  userText: '新问题', contextBudget: 3000
})
check('历史被截断到预算内', msgs2.length < longHistory.length + 2)
check('最近一条历史保留', msgs2[msgs2.length - 2]?.content === longHistory[longHistory.length - 1].content)

console.log('灵感采纳解析：')
const parsed = parseInspirationToChapter('第一章 变身之夜\n男主在雨夜被神秘光芒击中，第二天发现自己变成了同桌的样子，前两章的冲突围绕身份隐瞒展开。')
check('解析出标题', parsed.title.includes('变身之夜'))
check('解析出摘要', parsed.summary.includes('身份隐瞒'))
const parsed2 = parseInspirationToChapter('')
check('空内容返回 null', parsed2 === null)

console.log(`\n结果：${pass} 通过，${fail} 失败`)
process.exit(fail > 0 ? 1 : 0)
