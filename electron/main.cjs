// Electron 主进程：加载本地构建产物，提供文件保存对话框
const { app, BrowserWindow, ipcMain, dialog } = require('electron')
const path = require('path')
const fs = require('fs')

const isDev = !app.isPackaged

// 修复 Windows 上窗口首次激活/焦点异常（原生窗口遮挡计算导致输入框需切换窗口后才能聚焦）
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 940,
    minHeight: 600,
    title: '格调受难记',
    autoHideMenuBar: true,
    backgroundColor: '#14161c',
    show: false, // 先隐藏，待内容就绪后再显示并聚焦，避免输入框焦点丢失
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  // 内容渲染完成后显示窗口并主动聚焦，确保输入框可直接使用
  win.once('ready-to-show', () => {
    win.show()
    win.focus()
  })

  // 渲染进程通知：页面 DOM 已就绪，再次确认窗口聚焦（兜底）
  ipcMain.on('renderer-focused', (event) => {
    const w = BrowserWindow.fromWebContents(event.sender)
    if (w && !w.isDestroyed() && !w.isFocused()) w.focus()
  })

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL)
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  }
}

app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

// 保存文件：弹窗选择路径，写入 buffer
ipcMain.handle('save-file', async (event, { filename, data }) => {
  const win = BrowserWindow.fromWebContents(event.sender)
  const result = await dialog.showSaveDialog(win, {
    defaultPath: path.join(app.getPath('documents'), filename),
    filters: [{ name: '文件', extensions: [filename.split('.').pop()] }]
  })
  if (result.canceled || !result.filePath) return { saved: false }
  const buf = Buffer.from(data)
  fs.writeFileSync(result.filePath, buf)
  return { saved: true, filePath: result.filePath }
})
