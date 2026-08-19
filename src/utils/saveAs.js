// 跨端文件保存：Electron 对话框 > Capacitor 原生文件系统 > 浏览器下载
export async function saveAs(blob, filename) {
  const win = window

  // 1) Electron：系统保存对话框
  if (win.electronAPI?.saveFile) {
    try {
      const r = await win.electronAPI.saveFile(filename, blob)
      if (r?.saved) return
    } catch (e) {
      console.warn('Electron 保存失败，回退浏览器下载', e)
    }
  }

  // 2) Capacitor（Android/iOS）：写入设备文档目录
  const cap = win.Capacitor?.Plugins
  if (cap?.Filesystem) {
    try {
      const base64 = await blobToBase64(blob)
      const dir = cap.Filesystem.Directory
      await cap.Filesystem.writeFile({
        path: filename,
        data: base64,
        directory: dir.Documents,
        recursive: true
      })
      // 尝试调起系统分享/查看
      if (cap.Share) {
        const uri = await cap.Filesystem.getUri({
          path: filename,
          directory: dir.Documents
        })
        await cap.Share.share({ title: '导出文件', url: uri.uri })
      }
      return
    } catch (e) {
      console.warn('Capacitor 文件保存失败，回退浏览器下载', e)
    }
  }

  // 3) 浏览器 / PWA：锚点下载
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = reader.result
      resolve(dataUrl.split(',')[1])
    }
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}
