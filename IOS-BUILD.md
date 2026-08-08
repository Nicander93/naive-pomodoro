# iOS 初始化与打包清单

仓库已经完成可在 Windows 侧准备的跨平台改造，包括桌面插件隔离、Apple 本地日期、移动端界面、前台提示音、通知权限调用、iOS 配置以及 Vite 真机开发地址。

以下步骤必须在 macOS 上完成。

## 1. 准备环境

安装并至少启动一次完整 Xcode，然后执行：

```bash
xcode-select --install
rustup target add aarch64-apple-ios x86_64-apple-ios aarch64-apple-ios-sim
brew install cocoapods
corepack enable
pnpm install
```

确认环境：

```bash
pnpm tauri info
```

## 2. 初始化 Apple 工程

在仓库根目录执行：

```bash
pnpm tauri ios init
```

该命令会生成 `src-tauri/gen/apple/`，同时生成移动端 capability schema。生成目录应由 Tauri CLI 管理，不要手工复制 Windows 生成物。

## 3. 首次模拟器验证

```bash
pnpm tauri ios dev
```

也可以指定模拟器或打开 Xcode：

```bash
pnpm tauri ios dev "iPhone 17 Pro"
pnpm tauri ios dev --open
```

至少验证：

- 启动、暂停、恢复、重置、跳过和延长计时；
- 应用切到后台再回到前台后，剩余时间按绝对结束时间恢复；
- 设置保存、主题切换和每日统计日期；
- 首次通知授权、前台通知和三种提示音；
- 刘海、灵动岛、Home Indicator、安全区和横竖屏布局。

## 4. 必须在 Apple 平台验证的后台提醒

当前代码已经使用 Tauri 官方通知插件安排 iOS 本地定时通知：开始或恢复时按照 `endAtMs` 调度，暂停、重置、跳过时取消旧通知。由于 Rust 每秒线程在 iOS 后台会被系统挂起，必须重点验证系统负责触发的这条通知：

1. 锁屏和切到后台后是否准时出现通知；
2. 暂停、重置或跳过后旧通知是否确实被取消；
3. 自动开始下一阶段时是否正确安排下一条通知；
4. 前台运行时是否只出现一次系统通知，并正常播放 Web Audio 提示音；
5. 系统默认提示音在静音模式、专注模式和通知摘要设置下的表现。

如果官方插件在目标 iOS/Xcode 版本上不能满足取消或声音要求，再使用生成后的 Swift 工程封装 `UNUserNotificationCenter`，不需要在首次初始化前提前编写插件。

## 5. 签名

在 Apple Developer 与 App Store Connect 中注册 App ID。Bundle ID 必须与 `src-tauri/tauri.conf.json` 中的 `com.naive.pomodoro` 一致；如果该 ID 不属于你的团队，需要先改成唯一标识，并同步 App Store Connect。

在 Xcode 的 Signing & Capabilities 中：

1. 选择开发团队；
2. 启用 Automatically manage signing；
3. 确认通知能力和 Provisioning Profile；
4. 配置应用图标、隐私说明和出口合规信息。

生成 iOS 图标：

```bash
pnpm tauri icon ./app-icon.png --ios-color "#fffaf0"
```

## 6. TestFlight / App Store 构建

```bash
pnpm tauri ios build --export-method app-store-connect
```

IPA 默认输出到：

```text
src-tauri/gen/apple/build/arm64/番茄钟.ipa
```

也可以执行以下命令并通过 Xcode Organizer 完成 Archive、Validate 和 Distribute：

```bash
pnpm tauri ios build --open
```

首次发布建议先上传 TestFlight，完成后台通知、锁屏提醒、时区变化、系统重启和不同屏幕尺寸的真机验收后再提交审核。
