// 提示词构建冒烟测试：验证文风注入、大纲解析、上下文截断
// 运行：node scripts/test-prompts.mjs
import {
  buildStyleBlock, buildChapterMessages, buildReviseMessages,
  buildOutlineMessages, parseOutlineText, fitPrevChapters
} from '../src/utils/prompts.js'
import { estimateTokens } from '../src/api/deepseek.js'

let pass = 0, fail = 0
function check(name, cond) {
  if (cond) { pass++; console.log('  ✅', name) }
  else { fail++; console.log('  ❌', name) }
}

const style = {
  genre: '玄幻',
  tone: '热血',
  pov: '第三人称',
  stylePrompt: '短句、节奏快',
  rules: '每章3000字',
  forbidden: '不出现现代词汇',
  sampleText: '风起，云涌。'
}

console.log('文风块：')
const sb = buildStyleBlock(style)
check('包含类型', sb.includes('类型题材：玄幻'))
check('包含文风要求', sb.includes('短句、节奏快'))
check('包含禁止事项', sb.includes('不出现现代词汇'))
check('包含风格范例', sb.includes('风起，云涌。'))

console.log('大纲解析：')
const parsed = parseOutlineText('第1章|风起之地|主角林默在边境觉醒异能\n第2章|暗流涌动|异能者组织找上门来\n第3章：孤城|林默被迫入城')
check('解析出 3 章', parsed.length === 3)
check('标题正确', parsed[0].title === '风起之地' && parsed[1].title === '暗流涌动')
check('摘要正确', parsed[0].summary === '主角林默在边境觉醒异能')
check('冒号格式解析', parsed[2].title === '孤城' && parsed[2].summary === '林默被迫入城')

console.log('章节消息：')
const msgs = buildChapterMessages({
  style,
  outline: { premise: '都市异能', chapters: parsed },
  prevChapters: [{ title: '风起', content: 'x'.repeat(100) }],
  current: { index: 1, title: '暗流涌动', summary: '异能者组织找上门来' },
  total: 3
})
check('system 含文风', msgs[0].content.includes('文风设定'))
check('user 含大纲', msgs[1].content.includes('全书大纲'))
check('user 含前文', msgs[1].content.includes('前文内容'))
check('user 含当前任务', msgs[1].content.includes('第2章 暗流涌动'))

console.log('修改消息：')
const rmsgs = buildReviseMessages({
  style,
  outline: { chapters: parsed },
  chapter: { content: '原文内容' },
  feedback: '节奏太慢，加快'
})
check('含原章节', rmsgs[1].content.includes('原文内容'))
check('含修改意见', rmsgs[1].content.includes('节奏太慢，加快'))

console.log('大纲生成消息：')
const omsgs = buildOutlineMessages({ premise: '创意', style, chapterCount: 20, extras: '结局开放式' })
check('含章节数', omsgs[1].content.includes('共 20 章'))
check('含补充要求', omsgs[1].content.includes('结局开放式'))

console.log('上下文截断：')
const prevs = [
  { title: 'A', content: '甲'.repeat(10000) },
  { title: 'B', content: '乙'.repeat(10000) }
]
const fitted = fitPrevChapters(prevs, 5000)
check('截断后 token 在预算内', fitted.reduce((s, c) => s + estimateTokens(c.content), 0) <= 5000 + 300)

console.log(`\n结果：${pass} 通过，${fail} 失败`)
process.exit(fail > 0 ? 1 : 0)
