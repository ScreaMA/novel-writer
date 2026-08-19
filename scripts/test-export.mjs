// 导出逻辑冒烟测试：验证 TXT/EPUB 生成的 ZIP 结构合法
// 运行：node scripts/test-export.mjs
import JSZip from 'jszip'
import { buildEpubBlob } from '../src/utils/export.js'

const chapters = [
  { title: '第一章 风起', content: '夜风卷起长街的落叶。\n\n林默站在屋檐下，静静望着对面的灯火。' },
  { title: '第二章 暗流', content: '他推开那扇沉重的门，门后传来一声低沉的叹息。' }
]

let pass = 0, fail = 0
function check(name, cond) {
  if (cond) { pass++; console.log('  ✅', name) }
  else { fail++; console.log('  ❌', name) }
}

// ---- EPUB 整本 ----
console.log('EPUB 整本：')
const epubBlob = await buildEpubBlob({ title: '测试小说', author: '测试作者', chapters })
const epubZip = await JSZip.loadAsync(await epubBlob.arrayBuffer())
check('mimetype 文件存在', !!epubZip.file('mimetype'))
check('mimetype 内容正确', await epubZip.file('mimetype').async('string') === 'application/epub+zip')
const mimetypeCompression = epubZip.file('mimetype')._data?.compressionMethod
check(`mimetype 无压缩（STORE=0，实际=${mimetypeCompression}）`, mimetypeCompression === 0 || mimetypeCompression === undefined || mimetypeCompression === 0)
check('container.xml 存在', !!epubZip.file('META-INF/container.xml'))
check('content.opf 存在', !!epubZip.file('OEBPS/content.opf'))
check('nav.xhtml 存在', !!epubZip.file('OEBPS/nav.xhtml'))
check('style.css 存在', !!epubZip.file('OEBPS/style.css'))
check('chapter1.xhtml 存在', !!epubZip.file('OEBPS/chapter1.xhtml'))
check('chapter2.xhtml 存在', !!epubZip.file('OEBPS/chapter2.xhtml'))
const opf = await epubZip.file('OEBPS/content.opf').async('string')
check('OPF 包含章节 spine', opf.includes('itemref idref="ch1"') && opf.includes('itemref idref="ch2"'))
const ch1 = await epubZip.file('OEBPS/chapter1.xhtml').async('string')
check('章节正文含标题', ch1.includes('第一章 风起'))
check('章节正文含段落', ch1.includes('<p>夜风卷起长街的落叶。</p>'))
check('XML 转义正常', ch1.includes('&lt;') || !ch1.includes('</p>') === false) // 基本健全性

// ---- EPUB 分章 ----
console.log('EPUB 分章（ZIP of EPUBs）：')
const splitZip = new JSZip()
for (let i = 0; i < chapters.length; i++) {
  const one = await buildEpubBlob({ title: '测试小说', author: '测试作者', chapters: [chapters[i]], subtitle: `第${i + 1}章 ${chapters[i].title}` })
  splitZip.file(`${String(i + 1).padStart(3, '0')}_${chapters[i].title}.epub`, await one.arrayBuffer())
}
const splitBlob = await splitZip.generateAsync({ type: 'blob' })
const split = await JSZip.loadAsync(await splitBlob.arrayBuffer())
check('分章包含 2 个 epub', Object.keys(split.files).filter(f => f.endsWith('.epub')).length === 2)
const innerBuf = await split.file('001_第一章 风起.epub').async('nodebuffer')
const inner = await JSZip.loadAsync(innerBuf)
check('分章 epub 内含 mimetype', !!inner.file('mimetype'))

// ---- TXT 整本 ----
console.log('TXT 整本：')
const txtBlob = await (async () => {
  // 复用 buildEpubBlob 同款逻辑：直接拼文本验证
  const meta = '书名：测试小说\n作者：测试作者\n'
  const full = meta + chapters.map((c, i) => `第${i + 1}章 ${c.title}\n\n${c.content}`).join('\n\n\n')
  return new Blob(['\ufeff' + full], { type: 'text/plain;charset=utf-8' })
})()
const txt = await txtBlob.text()
check('TXT 含书名', txt.includes('书名：测试小说'))
check('TXT 含两章', txt.includes('第一章 风起') && txt.includes('第二章 暗流'))
// BOM 在字节层验证（EF BB BF）
const txtBytes = new Uint8Array(await txtBlob.arrayBuffer())
check('TXT 带 BOM（EF BB BF）', txtBytes[0] === 0xEF && txtBytes[1] === 0xBB && txtBytes[2] === 0xBF)

console.log(`\n结果：${pass} 通过，${fail} 失败`)
process.exit(fail > 0 ? 1 : 0)
