// Preload：安全暴露保存文件能力 + 修复输入框焦点问题
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  // 把 Blob 转成 ArrayBuffer 后经 IPC 保存
  async saveFile(filename, blob) {
    const buf = await blob.arrayBuffer()
    return ipcRenderer.invoke('save-file', { filename, data: Array.from(new Uint8Array(buf)) })
  }
})

// 修复 Windows 上首次打开输入框无法直接输入的问题：
// 页面加载完成后主动请求窗口聚焦，并确保 document 获得焦点。
// （部分系统上 ready-to-show 触发时页面 JS 尚未就绪，这里补一次兜底）
window.addEventListener('DOMContentLoaded', () => {
  ipcRenderer.send('renderer-focused')
  if (document.body) document.body.focus()
})

// 监听主进程的聚焦请求
ipcRenderer.on('focus-window', () => {
  if (document.body) document.body.focus()
})
