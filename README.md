# 📖 格调受难记

接入 **DeepSeek API** 的小说写作工具。四大核心能力：

1. **🎨 文风设定区** —— 集中定义类型、基调、视角、文风要求、写作规则、禁止事项、风格范例。所有大纲与章节生成都会严格遵守这些设定，保证整部小说风格统一。
2. **🗺️ 大纲区** —— 输入故事创意，AI 生成完整章节大纲。大纲可自由编辑、增删、排序，**章节写作区实时跟随大纲联动**（大纲改了标题/摘要，章节区同步更新并提示"大纲已修改"）。
3. **💬 剧情讨论区** —— 和 AI 剧情写手自由讨论。AI 预设为**专业剧情写手，专精 H（成人向亲密剧情）与 TSF（性转换/身体转化）题材**，主动给出 2~4 个风格各异的剧情走向与桥段灵感。讨论结合当前文风与大纲，历史自动保存；看中的灵感可一键**「采纳为大纲章节」**。
4. **✍️ 章节写作区** —— 按大纲自动生成每章正文（自动携带文风 + 大纲 + 前文上下文）。生成后可随时**提出修改意见，AI 按意见修改**，每次修改保留版本历史，可随时回滚。
5. **📦 导出打包** —— 支持 **TXT / EPUB** 两种格式，**整章成书 / 每章一个文件（ZIP）** 两种方式，EPUB 带标准目录结构，可导入手机阅读器。

**运行形态**：浏览器 / PWA / **Electron PC 客户端** / **Android APK**（Capacitor）。

---

## 🚀 快速开始（Web 版）

```bash
npm install
npm run dev        # 开发模式，浏览器打开 http://localhost:5173
npm run build      # 生产构建，产物在 dist/
npm run preview    # 预览生产构建
```

打开应用后，先点右上角 **⚙️ 设置**，填入你的 DeepSeek API Key（可在 https://platform.deepseek.com 获取）。

> 数据全部保存在本地浏览器（localStorage），API Key 不会上传到任何服务器，导出文件由你自己保存。

**模型说明**：默认内置 **DeepSeek V4 系列**（`deepseek-v4-flash` 快速 / `deepseek-v4-pro` 高质量）。
若官方新增或改名了模型，可在设置中点 **「🔄 从 API 刷新模型列表」** 实时拉取最新可用模型。
旧版本保存的 `deepseek-chat` / `deepseek-reasoner` 会自动迁移到对应的 V4 模型。

---

## 🖥️ PC 本地客户端（Electron）

```bash
npm run electron:dev          # 开发运行（先构建 web，再启动 Electron）

# 一键打包（推荐，自动处理国内网络镜像与符号链接权限问题）
npm run electron:oneclick     # 生成 NSIS 安装器 + 便携版（release/）
npm run electron:oneclick:dir # 仅生成免安装目录（更快）

# 手动打包（网络良好且有管理员权限时可用）
npm run electron:pack         # 免安装目录（release/win-unpacked/）
npm run electron:dist         # NSIS 安装器 + 便携版
```

生成的安装包在 `release/` 目录：
- `格调受难记 Setup x.x.x.exe` —— 安装版
- `格调受难记 x.x.x.exe` —— 免安装便携版

> 一键脚本 `scripts/electron-pack.ps1` 做了什么：把 electron-builder 需要下载的
> winCodeSign / NSIS 工具改为从 npmmirror 镜像下载并做本地缓存（GitHub 在国内常不可达），
> 并自动在解压时排除 winCodeSign 中的 macOS 工具目录（其符号链接在无管理员权限时会解压失败）。
> 首次运行会自动下载工具包（约 8MB），之后秒级完成。

Electron 版导出文件时调用系统"另存为"对话框，可自由选择保存位置。

---

## 📱 Android APK（手机版）

需要一台装有 **Android Studio**（含 JDK 17+ 与 Android SDK）的电脑。

```bash
npm run android:apk      # 构建 web → 同步到 android 工程 → 编译 debug APK
```

- APK 产物：`android/app/build/outputs/apk/debug/app-debug.apk`
- 也可以 `npm run android:build` 用 Android Studio 打开工程，点击 Run 直接装到手机/模拟器。
- 发布版（release APK，签名后）：在 Android Studio 中 Build → Generate Signed Bundle / APK。

**手机上的文件保存**：导出时通过 Capacitor 原生文件系统写入设备"文档"目录，并调起系统分享面板，可选择保存到网盘、发送到微信等。

> 没有 Android Studio 也能用手机：部署 `dist/` 到任意静态托管（如 GitHub Pages / Vercel），手机浏览器打开即为 PWA，可"添加到主屏幕"当 App 用。

---

## 🧭 使用流程

```
① 文风设定 ──► ② 设置 API Key ──► ③ 大纲区填创意、生成大纲 ──► ④ 剧情讨论区头脑风暴
      ▲                                    │                              │
      │           大纲可编辑，章节实时联动    ▼              灵感可一键采纳为大纲章节
      │                              ⑤ 章节区逐章生成                        │
      │                                    │                                ▼
      │                   生成后可提意见修改，版本可回滚                    回到 ③
      │                                    ▼
      └────────────── ⑥ 导出 TXT/EPUB（整章/分章）
```

**小贴士**
- 文风设定越具体，生成效果越好；风格范例对文风统一帮助最大。
- 生成新章节时会自动携带前文（上下文预算可在设置中调整，默认 24000 token）。
- 大纲修改后，已写章节会标记"⚠️ 大纲已修改"，用"按意见修改"或"重新生成"同步。
- 导出前未写的章节会被跳过（有提示确认）。

---

## 🧪 测试

```bash
node scripts/test-export.mjs   # 导出逻辑冒烟测试（EPUB 结构 / TXT BOM 等）
```

---

## 📁 项目结构

```
novel-studio/
├── src/
│   ├── api/            # deepseek.js（API 客户端，流式）、store.js（本地持久化）
│   ├── components/     # StylePanel / OutlinePanel / StoryChatPanel / ChapterPanel / ExportPanel / SettingsModal
│   ├── utils/          # prompts.js（提示词构建）、export.js（TXT/EPUB）、saveAs.js（跨端保存）
│   ├── App.jsx         # 主框架
│   └── styles.css      # 样式（深色主题，响应式）
├── electron/           # PC 客户端壳（main.cjs / preload.cjs）
├── android/            # Capacitor Android 工程（APK 源码）
├── scripts/            # 打包脚本 + 测试脚本
├── public/             # PWA manifest
└── capacitor.config.json
```

## ⚙️ 技术栈

- 前端：React 18 + Vite 5
- AI：DeepSeek Chat Completions API（OpenAI 兼容，流式输出）
- 导出：JSZip（EPUB3 标准结构 + ZIP 打包）
- 桌面：Electron 31 + electron-builder
- 移动：Capacitor 6（Android）
