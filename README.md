# 番茄钟

一个以 Windows 为主要发布平台、正在适配 iOS 的轻量番茄钟。应用使用 Rust 保存唯一计时状态，React 负责界面显示。

## 截图

> 待正式安装包完成 Windows 10/11 手工验收后补充截图。

## 功能

- 专注、短休息、长休息三个阶段，支持开始、暂停、继续、重置、跳过和延长 5 分钟
- 绝对结束时间计时，支持休眠恢复和 Session 完成去重
- Windows 托盘、关闭到托盘和单实例运行
- 自定义提醒窗口、Windows 通知和原生系统提示音
- 可配置时长、提醒、开机启动和启动显示行为
- 本地保存设置、运行状态与今日专注统计

## 技术栈

Tauri 2、Rust、React 19、TypeScript、Vite、原生 CSS、Vitest 和 React Testing Library。项目不使用路由、状态库或 UI 组件库。

## 开发环境

需要 Windows 10/11 x64、Microsoft C++ Build Tools、WebView2、Rust stable、Node.js 和 pnpm 10。

```powershell
pnpm install
pnpm tauri dev
```

如果 PowerShell 执行策略阻止 `pnpm.ps1`，可使用：

```powershell
pnpm.cmd install
pnpm.cmd tauri dev
```

iOS 目标必须在 macOS、完整 Xcode 和 CocoaPods 环境中初始化与签名。仓库已经隔离桌面专属代码并准备了移动端配置，后续步骤见 [IOS-BUILD.md](./IOS-BUILD.md)。

## 测试与构建

```powershell
pnpm test
pnpm build
cd src-tauri
cargo test
cd ..
pnpm tauri build
```

安装包输出到 `src-tauri/target/release/bundle/nsis/`。

## 计时可靠性

React 只显示 Rust 广播的只读快照。Rust 使用绝对 `endAtMs` 判断剩余时间，不依赖前端递减值；状态变化立即保存，后台 Worker 每秒检查一次完成状态，同一 Session 只完成和统计一次。

## 托盘与提醒

关闭主窗口默认只会隐藏到托盘。托盘左键恢复窗口，菜单可控制计时、进入设置或真正退出。计时完成后，各提醒方式独立执行，一种失败不会阻止其他提醒。

## 本地数据

数据保存在 Windows 应用数据目录的 `com.naive.pomodoro` 目录中：`settings.json`、`session.json` 和 `statistics.json`。JSON 损坏时会改名备份为 `.broken-时间戳` 并使用默认值恢复。

## 已知限制

- Windows x64 是当前已验证发布目标；iOS 代码路径已准备，但仍需在 macOS 上完成初始化、签名和真机验收。
- Windows 通知和开机启动需在安装后的 NSIS 应用中最终验证。
- 三种提示音由应用在内存中合成并通过 Windows WinMM 播放，不依赖 WebView 或外部音频文件。
- iOS 前台提示音使用 Web Audio，后台提醒使用系统定时通知；两者仍需在真机上完成验收。
- V1 不包含任务管理、账号同步、复杂统计和自动更新。

## License

MIT
