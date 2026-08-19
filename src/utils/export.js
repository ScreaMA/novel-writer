// 小说导出工具：TXT / EPUB（整章、分章）
import JSZip from 'jszip'
import { saveAs } from './saveAs.js'

function sanitizeFileName(name) {
  return (name || '')
    .replace(/[\\/:*?"<>|\n\r\t]/g, '_')
    .replace(/\s+/g, ' ')
    .trim() || '未命名'
}

function xmlEscape(s = '') {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function paragraphsToHtml(text = '') {
  const paras = String(text)
    .replace(/\r\n/g, '\n')
    .split(/\n{1,}/)
    .map(s => s.trim())
    .filter(Boolean)
  if (paras.length === 0) return '<p></p>'
  return paras.map(p => `<p>${xmlEscape(p)}</p>`).join('\n')
}

// ---------------- TXT ----------------
export async function exportTxt({ title, author = '', chapters, mode = 'whole', onProgress }) {
  const meta = `书名：${title}\n作者：${author || '佚名'}\n章节数：${chapters.length}\n${'='.repeat(40)}\n\n`
  const fullText = chapters.map((ch, i) => {
    const heading = `第${i + 1}章 ${ch.title}`.trim()
    return `${heading}\n\n${ch.content?.trim() || ''}`
  }).join('\n\n\n')

  if (mode === 'whole') {
    const content = meta + fullText
    const blob = new Blob(['\ufeff' + content], { type: 'text/plain;charset=utf-8' })
    saveAs(blob, `${sanitizeFileName(title)}_整本.txt`)
  } else {
    // 分章：每章一个 txt + 目录，打包 zip
    const zip = new JSZip()
    const tocLines = chapters.map((ch, i) => `第${i + 1}章 ${ch.title}`)
    zip.file('00_目录.txt', '\ufeff' + meta + tocLines.join('\n'))
    chapters.forEach((ch, i) => {
      const heading = `第${i + 1}章 ${ch.title}`.trim()
      zip.file(`${String(i + 1).padStart(3, '0')}_${sanitizeFileName(ch.title || `第${i + 1}章`)}.txt`,
        '\ufeff' + `${heading}\n\n${ch.content?.trim() || ''}`)
      onProgress?.((i + 1) / chapters.length)
    })
    const blob = await zip.generateAsync({ type: 'blob' })
    saveAs(blob, `${sanitizeFileName(title)}_分章TXT.zip`)
  }
}

// ---------------- EPUB ----------------
export async function exportEpub({ title, author = '', chapters, mode = 'whole', onProgress }) {
  if (mode === 'whole') {
    const blob = await buildEpubBlob({ title, author, chapters })
    saveAs(blob, `${sanitizeFileName(title)}_整本.epub`)
  } else {
    const zip = new JSZip()
    for (let i = 0; i < chapters.length; i++) {
      const ch = chapters[i]
      const one = await buildEpubBlob({
        title,
        author,
        chapters: [ch],
        subtitle: `第${i + 1}章 ${ch.title}`
      })
      zip.file(`${String(i + 1).padStart(3, '0')}_${sanitizeFileName(ch.title || `第${i + 1}章`)}.epub`, one)
      onProgress?.((i + 1) / chapters.length)
    }
    const blob = await zip.generateAsync({ type: 'blob' })
    saveAs(blob, `${sanitizeFileName(title)}_分章EPUB.zip`)
  }
}

async function buildEpubBlob({ title, author = '', chapters, subtitle = '' }) {
  const zip = new JSZip()
  // mimetype 必须第一个、无压缩
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' })
  zip.file('META-INF/container.xml', `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`)

  const chapterFiles = chapters.map((ch, i) => ({
    id: `ch${i + 1}`,
    href: `chapter${i + 1}.xhtml`,
    title: ch.title || `第${i + 1}章`
  }))

  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="zh-CN">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">urn:uuid:${crypto.randomUUID()}</dc:identifier>
    <dc:title>${xmlEscape(title)}${subtitle ? '（' + xmlEscape(subtitle) + '）' : ''}</dc:title>
    <dc:creator>${xmlEscape(author || '佚名')}</dc:creator>
    <dc:language>zh-CN</dc:language>
    <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="css" href="style.css" media-type="text/css"/>
    ${chapterFiles.map(f => `<item id="${f.id}" href="${f.href}" media-type="application/xhtml+xml"/>`).join('\n    ')}
  </manifest>
  <spine>
    ${chapterFiles.map(f => `<itemref idref="${f.id}"/>`).join('\n    ')}
  </spine>
</package>`

  const nav = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="zh-CN">
<head><title>目录</title></head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>目录</h1>
    <ol>
      ${chapterFiles.map(f => `<li><a href="${f.href}">${xmlEscape(f.title)}</a></li>`).join('\n      ')}
    </ol>
  </nav>
</body>
</html>`

  const css = `body { font-family: serif; line-height: 1.9; margin: 5% 6%; }
h1.book-title { text-align: center; font-size: 1.6em; margin-bottom: 0.2em; }
p.book-sub { text-align: center; color: #666; margin-top: 0; }
h2.chapter-title { text-align: center; margin: 1.5em 0 1em; }
p { text-indent: 2em; margin: 0.6em 0; }
`

  zip.file('OEBPS/content.opf', opf)
  zip.file('OEBPS/nav.xhtml', nav)
  zip.file('OEBPS/style.css', css)

  const total = chapters.length
  chapters.forEach((ch, i) => {
    const html = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="zh-CN">
<head>
  <title>${xmlEscape(ch.title || '')}</title>
  <link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body>
  ${i === 0 && subtitle ? `<h1 class="book-title">${xmlEscape(title)}</h1><p class="book-sub">${xmlEscape(subtitle)}</p>` : ''}
  <h2 class="chapter-title">${xmlEscape(ch.title || `第${i + 1}章`)}</h2>
${paragraphsToHtml(ch.content)}
</body>
</html>`
    zip.file(`OEBPS/${chapterFiles[i].href}`, html)
  })

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/epub+zip',
    compression: 'DEFLATE'
  })
}

export function downloadBlob(blob, filename) {
  saveAs(blob, filename)
}

export { buildEpubBlob }
