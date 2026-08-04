# Windows 极简番茄钟 V1 实施文档

> 技术方案：**Tauri 2 + React + TypeScript + Rust**
>
> 本文用于交给编码 Agent 直接执行。目标是在 Windows 上完成一个体积较小、常驻托盘、计时准确、到点提醒可靠的极简番茄钟。
>
> 文档修订日期：2026-08-04

---

## 1. 项目定位

开发一个仅面向 Windows 的轻量级番茄钟。

核心体验：

- 平时安静驻留在系统托盘。
- 用户可以快速开始、暂停、继续、重置或跳过计时。
- 主窗口隐藏后，计时仍继续运行。
- 时间结束后通过弹窗、声音和 Windows 通知提醒用户。
- 界面采用极简、轻手绘风格。
- 第一版不加入任务管理、账号、同步和复杂统计。

产品原则：

1. **提醒可靠性优先于视觉效果。**
2. **简单优先于功能完整。**
3. **Rust 核心层是计时状态的唯一可信来源。**
4. **React 只负责展示和交互，不承担后台计时。**
5. **主窗口可以隐藏，但计时服务不能依赖窗口是否可见。**
6. **不为了架构完整引入不必要的框架和抽象。**
7. **所有核心功能离线可用。**

---

## 2. 技术选型

### 2.1 最终技术栈

```text
Tauri 2
Rust
React
TypeScript
Vite
原生 CSS
本地 SVG
Vitest
React Testing Library
Cargo Test
pnpm
```

Tauri 插件和特性：

```text
Tauri tray-icon feature
tauri-plugin-notification
tauri-plugin-autostart
tauri-plugin-single-instance
tauri-plugin-log（可选但推荐）
```

Rust 依赖建议：

```text
serde
serde_json
uuid
chrono 或 time
rodio（用于原生声音播放）
```

具体版本使用项目初始化时与 Tauri 2 兼容的稳定版本，并统一锁定在：

```text
pnpm-lock.yaml
Cargo.lock
```

### 2.2 明确不引入

V1 不使用：

```text
Electron
Node.js 桌面运行时
Next.js
Redux
Zustand
MobX
React Router
Tailwind CSS
Ant Design
Material UI
大型图标库
数据库
tauri-plugin-store
```

说明：

- 当前只有主计时页和设置页，不需要路由框架。
- React 内部使用 Hooks 和少量 Context 即可。
- 所有持久化由 Rust 统一处理，不让前端直接读写本地文件。
- 所有图标使用项目内置 SVG，不安装完整图标库。
- 不使用 UI 组件库，避免风格受限和体积增加。

### 2.3 选择 Tauri 2 + React 的原因

- Tauri 在 Windows 上使用系统 WebView2，不随应用打包完整 Chromium。
- React 适合实现计时状态、设置表单和提醒窗口等交互。
- Rust 可稳定承载计时状态、托盘、通知、窗口和本地持久化。
- 前端与系统能力边界明确。
- 相比 Electron，更符合“小型常驻工具”的体积和资源占用目标。

### 2.4 Windows 支持范围

V1 支持：

```text
Windows 10 64 位
Windows 11 64 位
```

暂不支持：

```text
Windows 7
Windows 8
Windows ARM64
32 位 Windows
macOS
Linux
```

首版只构建：

```text
x86_64-pc-windows-msvc
```

---

## 3. V1 功能范围

### 3.1 计时阶段

| 阶段 | 默认时长 | 说明 |
|---|---:|---|
| 专注 | 25 分钟 | 完成后进入短休息或长休息 |
| 短休息 | 5 分钟 | 普通休息阶段 |
| 长休息 | 15 分钟 | 每完成若干个专注阶段后出现 |

默认规则：

- 每完成 4 个专注阶段，下一次进入长休息。
- 其他专注阶段结束后进入短休息。
- 三种时长和长休息间隔可配置。
- 阶段结束后先提醒用户，不默认静默切换。
- 设置中允许开启“自动开始下一个阶段”，默认关闭。

### 3.2 计时操作

必须支持：

- 开始
- 暂停
- 继续
- 重置当前阶段
- 跳过当前阶段
- 延长当前阶段 5 分钟
- 从托盘执行主要操作

### 3.3 到点提醒

时间结束时，根据设置分别执行：

1. 播放提示音。
2. 发送 Windows 系统通知。
3. 打开应用自定义提醒窗口。

规则：

- 三种方式可分别启用或关闭。
- 至少保留一种提醒方式。
- 单种提醒失败不得阻止其他提醒。
- 同一计时 Session 只能提醒一次。
- 系统通知只是补充，不能作为唯一可靠提醒机制。

### 3.4 自定义提醒窗口

专注结束时：

```text
标题：专注完成
提示：休息一下吧

[开始休息]
[再专注 5 分钟]
[稍后处理]
```

休息结束时：

```text
标题：休息结束
提示：可以继续了

[开始专注]
[再休息 5 分钟]
[稍后处理]
```

行为：

- `开始休息` / `开始专注`
  - 切换到下一阶段。
  - 立即开始计时。
  - 关闭提醒窗口。

- `再专注 5 分钟` / `再休息 5 分钟`
  - 保留当前阶段。
  - 创建新的 5 分钟 Session。
  - 关闭提醒窗口。

- `稍后处理`
  - 关闭提醒窗口。
  - 计时器保持 `completed` 状态。
  - 不自动开始下一阶段。

窗口要求：

- 独立 Tauri WebviewWindow。
- 使用固定 label：`reminder`。
- 全局最多存在一个提醒窗口。
- 窗口显示期间置顶。
- 无需出现在任务栏。
- 禁止最大化和调整大小。
- 完成操作后关闭或隐藏。
- 不重复创建相同提醒窗口。

建议尺寸：

```text
宽度：380 px
高度：260 px
```

### 3.5 Windows 系统托盘

关闭主窗口时：

- 隐藏到托盘。
- 不退出应用。
- 计时继续。

托盘交互：

- 左键单击：显示并聚焦主窗口。
- 右键单击：显示托盘菜单。
- 不要求双击行为，避免重复触发。

托盘菜单：

```text
🍅 专注中 · 18:24

打开番茄钟
暂停 / 继续
重新开始
跳过当前阶段
────────────
设置
退出
```

托盘 tooltip：

```text
番茄钟 · 专注中 · 18:24
```

更新策略：

- 状态发生变化时立即更新托盘菜单。
- 运行中每 5 秒更新一次 tooltip。
- 不需要每秒重建整个托盘菜单。
- 菜单状态行可以按 10 秒粒度更新。

真正退出只允许通过：

- 托盘菜单“退出”
- 设置页“退出应用”
- Windows 系统关闭或注销

### 3.6 基础设置

#### 计时设置

- 专注时长
- 短休息时长
- 长休息时长
- 每几个专注进入长休息
- 自动开始下一个阶段

#### 提醒设置

- 启用自定义提醒窗口
- 启用 Windows 通知
- 启用提示音
- 提示音类型
- 提示音音量
- 提示音播放次数

#### 应用设置

- 开机启动
- 关闭主窗口时隐藏到托盘
- 启动时显示主窗口

输入限制：

| 设置 | 范围 |
|---|---|
| 专注时长 | 1～180 分钟 |
| 短休息 | 1～60 分钟 |
| 长休息 | 1～120 分钟 |
| 长休息间隔 | 1～12 |
| 音量 | 0～100 |
| 播放次数 | 1～5 |

规则：

- 运行中修改阶段时长，只影响下一轮。
- 至少保留一种提醒方式。
- 设置由 Rust 校验，前端校验仅用于即时反馈。

### 3.7 简单统计

主界面只展示：

- 今日完成番茄数
- 今日累计专注分钟数

不做：

- 周报
- 月报
- 图表
- 标签
- 任务统计
- 云同步

统计按 Windows 本地日期归档。

---

## 4. 明确不做的功能

V1 不实现：

- 任务列表
- Todo
- 项目管理
- 登录
- 云同步
- 多设备同步
- 团队协作
- 排行榜
- 白噪音
- 网站屏蔽
- 复杂统计
- 插件系统
- 多语言
- 自动更新
- Microsoft Store 发布
- macOS 和 Linux 适配

Agent 不得自行添加以上功能。

---

## 5. 总体架构

```text
┌────────────────────────────────────┐
│          React + TypeScript         │
│                                    │
│  MainApp                           │
│  ├─ TimerView                      │
│  ├─ SettingsView                   │
│  └─ SoundPreview                   │
│                                    │
│  ReminderApp                       │
│  └─ ReminderActions                │
└────────────────┬───────────────────┘
                 │
       Tauri Command / Event
                 │
┌────────────────▼───────────────────┐
│             Rust Core              │
│                                    │
│  TimerService                      │
│  TimerStateMachine                 │
│  ReminderService                   │
│  TrayService                       │
│  WindowService                     │
│  SettingsRepository               │
│  SessionRepository                │
│  StatisticsRepository             │
└────────────────┬───────────────────┘
                 │
┌────────────────▼───────────────────┐
│          Windows / Local OS        │
│                                    │
│  WebView2                          │
│  System Tray                      │
│  Toast Notification               │
│  Autostart                         │
│  Local App Data                    │
└────────────────────────────────────┘
```

核心约束：

- Rust 保存完整计时状态。
- React 不使用 `setInterval` 递减真实剩余时间。
- React 只能通过 Tauri Command 修改计时状态。
- Rust 通过 Tauri Event 广播只读快照。
- React 刷新、窗口隐藏或重新创建，不影响计时。
- 持久化只由 Rust Repository 层负责。

---

## 6. 推荐目录结构

```text
pomodoro/
├─ package.json
├─ pnpm-lock.yaml
├─ vite.config.ts
├─ tsconfig.json
├─ index.html
│
├─ src/
│  ├─ main.tsx
│  ├─ app/
│  │  ├─ AppEntry.tsx
│  │  ├─ MainApp.tsx
│  │  └─ ReminderApp.tsx
│  │
│  ├─ features/
│  │  ├─ timer/
│  │  │  ├─ TimerView.tsx
│  │  │  ├─ TimerDisplay.tsx
│  │  │  ├─ TimerControls.tsx
│  │  │  ├─ HandDrawnProgress.tsx
│  │  │  ├─ useTimerSnapshot.ts
│  │  │  └─ timer.types.ts
│  │  │
│  │  ├─ settings/
│  │  │  ├─ SettingsView.tsx
│  │  │  ├─ TimerSettings.tsx
│  │  │  ├─ ReminderSettings.tsx
│  │  │  ├─ AppSettings.tsx
│  │  │  └─ settings.types.ts
│  │  │
│  │  ├─ reminder/
│  │  │  ├─ ReminderContent.tsx
│  │  │  └─ ReminderActions.tsx
│  │  │
│  │  └─ statistics/
│  │     └─ TodaySummary.tsx
│  │
│  ├─ tauri/
│  │  ├─ commands.ts
│  │  ├─ events.ts
│  │  └─ contracts.ts
│  │
│  ├─ shared/
│  │  ├─ components/
│  │  ├─ hooks/
│  │  ├─ utils/
│  │  └─ styles/
│  │     ├─ tokens.css
│  │     ├─ base.css
│  │     ├─ layout.css
│  │     └─ hand-drawn.css
│  │
│  └─ assets/
│     ├─ icons/
│     └─ sounds/
│
└─ src-tauri/
   ├─ Cargo.toml
   ├─ Cargo.lock
   ├─ build.rs
   ├─ tauri.conf.json
   ├─ capabilities/
   │  ├─ main.json
   │  └─ reminder.json
   │
   ├─ icons/
   │  ├─ icon.ico
   │  └─ tray.ico
   │
   └─ src/
      ├─ main.rs
      ├─ lib.rs
      │
      ├─ app/
      │  ├─ mod.rs
      │  ├─ bootstrap.rs
      │  ├─ lifecycle.rs
      │  └─ shared_state.rs
      │
      ├─ timer/
      │  ├─ mod.rs
      │  ├─ model.rs
      │  ├─ state_machine.rs
      │  ├─ service.rs
      │  ├─ worker.rs
      │  └─ snapshot.rs
      │
      ├─ reminder/
      │  ├─ mod.rs
      │  ├─ service.rs
      │  ├─ notification.rs
      │  └─ sound.rs
      │
      ├─ tray/
      │  ├─ mod.rs
      │  ├─ service.rs
      │  └─ menu.rs
      │
      ├─ windows/
      │  ├─ mod.rs
      │  ├─ main_window.rs
      │  └─ reminder_window.rs
      │
      ├─ storage/
      │  ├─ mod.rs
      │  ├─ atomic_json.rs
      │  ├─ settings_repository.rs
      │  ├─ session_repository.rs
      │  └─ statistics_repository.rs
      │
      ├─ commands/
      │  ├─ mod.rs
      │  ├─ timer_commands.rs
      │  ├─ settings_commands.rs
      │  ├─ statistics_commands.rs
      │  └─ app_commands.rs
      │
      ├─ events/
      │  ├─ mod.rs
      │  └─ event_names.rs
      │
      └─ error.rs
```

要求：

- 不要机械创建没有内容的文件。
- 同一模块代码较少时可以合并。
- 不得把领域逻辑写进 `lib.rs`。
- Tauri Command 只做协议适配。
- React 组件不得直接拼写 command 和 event 名称。
- 前后端共享契约需保持命名一致。

---

## 7. React 前端设计

### 7.1 窗口入口

主窗口和提醒窗口使用同一个前端构建结果。

根据当前 Tauri 窗口 label 决定渲染内容：

```ts
const label = getCurrentWebviewWindow().label

if (label === 'reminder') {
  return <ReminderApp />
}

return <MainApp />
```

不引入 React Router。

主窗口内部页面切换：

```ts
type MainPage = 'timer' | 'settings'
```

使用本地状态控制：

```ts
const [page, setPage] = useState<MainPage>('timer')
```

### 7.2 React 状态边界

React 只保存：

- 当前只读 `TimerSnapshot`
- 当前只读设置
- 页面切换状态
- 表单草稿
- 加载和错误状态

React 不保存：

- 真正的 `endAt`
- 计时器后台任务
- Session 完成去重状态
- 系统托盘状态
- 统计写入状态

### 7.3 Tauri API 封装

所有调用集中在：

```text
src/tauri/commands.ts
src/tauri/events.ts
src/tauri/contracts.ts
```

禁止在组件中直接使用字符串：

```ts
invoke('timer_start')
listen('timer://state-changed')
```

推荐封装：

```ts
export const timerCommands = {
  getState: () => invoke<TimerSnapshot>('timer_get_state'),
  start: () => invoke<TimerSnapshot>('timer_start'),
  pause: () => invoke<TimerSnapshot>('timer_pause'),
  resume: () => invoke<TimerSnapshot>('timer_resume'),
  reset: () => invoke<TimerSnapshot>('timer_reset'),
  skip: () => invoke<TimerSnapshot>('timer_skip'),
}
```

### 7.4 事件监听 Hook

```ts
export function useTimerSnapshot() {
  // 1. 初始化时调用 timer_get_state
  // 2. 监听 timer://state-changed
  // 3. 组件卸载时取消监听
  // 4. 不自行修改领域状态
}
```

事件监听必须清理，避免 React Strict Mode 下重复注册。

### 7.5 UI 刷新策略

Rust 每秒广播一次快照并非必须。

推荐：

- Rust 在状态变化时立即广播完整快照。
- Rust 运行中每 1 秒广播一次快照。
- React 直接显示 `remainingMs`。
- 如果视觉上需要更平滑，可在前端短暂插值，但不能改变真实状态。

---

## 8. Rust 应用状态

### 8.1 共享状态

```rust
pub struct AppState {
    pub timer: Arc<Mutex<TimerService>>,
    pub settings: Arc<RwLock<AppSettings>>,
    pub repositories: Repositories,
    pub is_quitting: AtomicBool,
}
```

要求：

- 临界区尽量短。
- 不在持锁状态下创建窗口、播放声音或写磁盘。
- 先更新状态并生成快照，再释放锁，然后执行副作用。
- 所有完成操作必须经过统一入口。

### 8.2 阶段类型

```rust
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum TimerPhase {
    Focus,
    ShortBreak,
    LongBreak,
}
```

### 8.3 运行状态

```rust
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum TimerStatus {
    Idle,
    Running,
    Paused,
    Completed,
}
```

### 8.4 核心状态

```rust
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimerState {
    pub phase: TimerPhase,
    pub status: TimerStatus,

    pub duration_ms: u64,
    pub started_at_ms: Option<i64>,
    pub end_at_ms: Option<i64>,

    pub remaining_when_paused_ms: Option<u64>,

    pub completed_focus_count: u32,
    pub current_session_id: Option<String>,
    pub last_handled_session_id: Option<String>,
}
```

### 8.5 前端快照

```rust
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TimerSnapshot {
    pub phase: TimerPhase,
    pub status: TimerStatus,
    pub duration_ms: u64,
    pub remaining_ms: u64,
    pub end_at_ms: Option<i64>,
    pub completed_focus_count: u32,
    pub next_phase: TimerPhase,
}
```

前端只能接收快照，不直接接收内部状态对象。

---

## 9. 计时状态机

### 9.1 开始

```text
idle / completed
  → 创建新的 sessionId
  → startedAt = now
  → endAt = now + duration
  → status = running
```

### 9.2 暂停

```text
running
  → remainingWhenPaused = max(0, endAt - now)
  → endAt = null
  → status = paused
```

### 9.3 继续

```text
paused
  → startedAt = now
  → endAt = now + remainingWhenPaused
  → status = running
```

继续不得创建新的 Session。

### 9.4 重置

```text
任意状态
  → 当前阶段恢复默认时长
  → status = idle
  → 清空时间字段
  → 清空 currentSessionId
```

重置不写入完成统计。

### 9.5 跳过

- 跳过专注：进入短休息或长休息。
- 跳过休息：进入专注。
- 跳过不计入统计。
- 新阶段默认 `idle`。
- 开启自动开始时，新阶段立即 `running`。

### 9.6 延长 5 分钟

在提醒窗口中执行延长：

```text
当前 completed
  → 保持当前 phase
  → duration = 5 分钟
  → 创建新 sessionId
  → status = running
```

该 5 分钟专注完成后：

- 可计为一次独立完成 Session。
- 但默认不增加“完整番茄数”。
- 专注分钟数可以累计 5 分钟。

为简化 V1，建议统计规则：

```text
只有正常完成配置时长的 Focus Session 才增加番茄数。
所有完成的 Focus Session 都累计实际专注分钟数。
```

### 9.7 下一阶段

```rust
fn resolve_next_phase(
    phase: TimerPhase,
    completed_focus_count: u32,
    long_break_interval: u32,
) -> TimerPhase {
    if phase != TimerPhase::Focus {
        return TimerPhase::Focus;
    }

    if completed_focus_count % long_break_interval == 0 {
        TimerPhase::LongBreak
    } else {
        TimerPhase::ShortBreak
    }
}
```

注意：

- Focus 完成时先增加 `completed_focus_count`。
- 再根据更新后的数量计算下一阶段。

---

## 10. 计时准确性

### 10.1 禁止递减值作为真实时间

禁止：

```ts
setInterval(() => {
  remainingSeconds -= 1
}, 1000)
```

真实剩余时间必须由绝对结束时间计算：

```text
remainingMs = max(0, endAtMs - currentTimeMs)
```

### 10.2 Rust 后台 Worker

应用启动时创建一个后台 Worker：

```rust
tauri::async_runtime::spawn(async move {
    loop {
        // 读取最小必要状态
        // 判断是否完成
        // 生成快照
        // 广播事件
        // 更新托盘
        // sleep
    }
});
```

建议周期：

```text
完成检测：250～500 ms
前端状态广播：1000 ms
托盘 tooltip 更新：5000 ms
```

不得：

- 每个开始操作创建一个新循环。
- 为暂停和继续重复启动 Worker。
- 每秒写入磁盘。
- 每秒写入日志。

### 10.3 休眠恢复

不要求第一版接入 Windows 专用电源事件。

原因：

- Windows 休眠时后台 Worker 一并暂停。
- 恢复后下一次 Worker Tick 会重新读取系统时间。
- 如果 `now >= endAt`，立即执行完成流程。

因此只要使用绝对时间，休眠恢复即可自然校准。

仍需手工验证：

- 计时中休眠。
- 休眠期间跨过结束时间。
- 恢复后只提醒一次。
- 统计只增加一次。

### 10.4 完成去重

每次开始生成唯一 `sessionId`。

完成处理时检查：

```text
currentSessionId == lastHandledSessionId
```

若相同，立即返回，不再执行：

- 写统计
- 播放声音
- 发送通知
- 创建提醒窗口

完成处理顺序：

```text
1. 锁定计时状态
2. 验证状态和 sessionId
3. 标记 completed
4. 设置 lastHandledSessionId
5. 生成完成上下文
6. 释放锁
7. 持久化状态
8. 写统计
9. 广播状态
10. 执行提醒
```

---

## 11. 应用重启恢复

### 11.1 需要持久化的运行状态

```text
phase
status
durationMs
startedAtMs
endAtMs
remainingWhenPausedMs
completedFocusCount
currentSessionId
lastHandledSessionId
```

### 11.2 启动恢复规则

#### Running 且尚未结束

```text
endAt > now
→ 恢复 running
→ Worker 继续检测
```

#### Running 且已经结束

```text
endAt <= now
→ 执行统一完成流程
→ 只提醒一次
```

#### Paused

```text
→ 恢复 paused
→ 使用 remainingWhenPausedMs
```

#### Idle / Completed

```text
→ 直接恢复
```

### 11.3 异常退出

如果应用被强制终止：

- 最近一次状态变化必须已持久化。
- 重启后根据 `endAt` 恢复。
- 通过 sessionId 防止重复统计。

状态变化后立即保存：

- 开始
- 暂停
- 继续
- 重置
- 跳过
- 完成
- 设置更新
- 真正退出

不需要每秒保存剩余时间。

---

## 12. 本地持久化

### 12.1 存储位置

使用 Tauri 的应用数据目录。

逻辑文件：

```text
settings.json
session.json
statistics.json
```

所有读写仅由 Rust 执行。

### 12.2 原子写入

保存流程：

```text
1. 序列化到临时文件
2. flush
3. 用临时文件替换目标文件
```

避免应用崩溃时留下半个 JSON 文件。

### 12.3 Settings

```rust
pub struct AppSettings {
    pub focus_minutes: u32,
    pub short_break_minutes: u32,
    pub long_break_minutes: u32,
    pub long_break_interval: u32,

    pub auto_start_next_phase: bool,

    pub reminder_window_enabled: bool,
    pub native_notification_enabled: bool,
    pub sound_enabled: bool,
    pub sound_id: String,
    pub sound_volume: u8,
    pub sound_repeat_count: u8,

    pub launch_at_login: bool,
    pub close_to_tray: bool,
    pub show_window_on_launch: bool,
}
```

### 12.4 Statistics

```rust
pub struct DailyStatistics {
    pub date: String,
    pub completed_focus_count: u32,
    pub focused_minutes: u32,
    pub completed_session_ids: Vec<String>,
}
```

要求：

- 日期使用 Windows 本地日期。
- 统计写入通过 sessionId 去重。
- `completed_session_ids` 可定期清理，只保留必要历史。
- V1 数据量很小，不需要数据库。

### 12.5 数据损坏处理

读取失败时：

1. 记录错误。
2. 将损坏文件重命名为 `.broken-{timestamp}`。
3. 使用默认配置或空统计恢复。
4. 不让应用崩溃或白屏。

---

## 13. Tauri Command 设计

### 13.1 命名规范

```text
timer_get_state
timer_start
timer_pause
timer_resume
timer_reset
timer_skip
timer_snooze
timer_start_next_phase

settings_get
settings_update

statistics_get_today

window_show_main
window_close_reminder

app_quit
```

### 13.2 返回类型

所有修改命令返回最新 `TimerSnapshot`。

错误统一返回可序列化类型：

```rust
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppErrorPayload {
    pub code: String,
    pub message: String,
}
```

禁止直接把 Rust Debug Error 暴露给前端。

### 13.3 Command 职责

Command 只负责：

- 反序列化参数
- 调用 Service
- 返回结果
- 转换错误

Command 不负责：

- 计算下一阶段
- 直接写 JSON
- 创建计时 Worker
- 直接维护 React 状态

---

## 14. Tauri Event 设计

事件名称：

```text
timer://state-changed
timer://completed
settings://changed
app://show-settings
```

用途：

### `timer://state-changed`

Payload：

```ts
type TimerSnapshot
```

发送时机：

- 开始
- 暂停
- 继续
- 重置
- 跳过
- 完成
- 运行中每秒一次

### `timer://completed`

Payload：

```ts
interface TimerCompletedEvent {
  sessionId: string
  phase: TimerPhase
  nextPhase: TimerPhase
}
```

用途：

- 提醒窗口刷新内容。
- 主窗口更新辅助状态。
- 不用于决定是否写统计。

### `settings://changed`

用于多窗口同步设置。

事件系统不是领域真值。窗口错过事件后必须能通过 Command 重新获取完整状态。

---

## 15. 托盘实现

### 15.1 创建位置

托盘必须在 Rust `setup` 中创建。

启用：

```toml
tauri = { version = "2", features = ["tray-icon"] }
```

托盘不得由 React 创建。

### 15.2 菜单 ID

```text
status
open
toggle_pause
reset
skip
settings
quit
```

菜单事件由 Rust 统一处理。

### 15.3 左键行为

左键松开时：

```text
unminimize main
show main
set_focus main
```

右键显示菜单。

### 15.4 动态更新

状态改变时更新：

- 状态文字
- 暂停/继续文字
- reset 和 skip 是否可用
- tooltip

不要销毁并重新创建托盘图标。

---

## 16. 窗口生命周期

### 16.1 主窗口

建议配置：

```text
label: main
width: 360
height: 480
minWidth: 340
minHeight: 440
resizable: false
center: true
```

第一版建议固定尺寸，减少布局和缩放问题。

### 16.2 关闭到托盘

监听主窗口 CloseRequested：

```text
如果 isQuitting == false 且 closeToTray == true：
  prevent_close
  hide main
```

如果用户关闭了“关闭到托盘”：

- 可显示确认弹窗。
- V1 也可以直接真正退出。
- 默认设置必须开启关闭到托盘。

### 16.3 提醒窗口

提醒窗口按需创建：

```text
label: reminder
width: 380
height: 260
resizable: false
decorations: false
alwaysOnTop: true
skipTaskbar: true
center: true
visible: false
```

流程：

```text
计时完成
→ 获取或创建 reminder 窗口
→ emit 完成上下文
→ show
→ set_focus
```

如果窗口已存在：

- 不重复创建。
- 更新内容。
- 重新显示并聚焦。

### 16.4 真正退出

维护：

```rust
AtomicBool is_quitting
```

退出流程：

```text
1. isQuitting = true
2. 保存当前状态
3. 停止后台 Worker
4. 销毁托盘
5. 关闭窗口
6. app.exit(0)
```

---

## 17. 单实例

使用：

```text
tauri-plugin-single-instance
```

第二次启动时：

- 不创建新的计时器。
- 不创建新的托盘。
- 显示现有主窗口。
- 解除最小化。
- 聚焦现有主窗口。

单实例插件应尽早注册。

---

## 18. 开机启动

使用：

```text
tauri-plugin-autostart
```

规则：

- 设置变更后立即调用启用或禁用。
- 启动时检查真实系统状态。
- 若设置和真实系统状态不一致，以用户设置重新同步。
- 开机启动时默认隐藏主窗口。
- 用户启用“启动时显示主窗口”后才显示。

建议为开机启动添加参数：

```text
--autostart
```

启动时根据参数决定是否隐藏主窗口。

---

## 19. 提醒系统

### 19.1 ReminderService

统一入口：

```rust
pub async fn notify_timer_completed(
    &self,
    app: &AppHandle,
    context: ReminderContext,
) -> Result<(), AppError>
```

内部独立执行：

```text
play_sound
show_native_notification
show_reminder_window
```

每个子提醒自行捕获错误。

### 19.2 Windows 通知

使用：

```text
tauri-plugin-notification
```

内容：

专注结束：

```text
标题：专注完成
正文：休息一下吧
```

休息结束：

```text
标题：休息结束
正文：可以继续专注了
```

V1 不把“点击通知打开应用”作为阻塞验收项。

原因：

- 不同 Windows 版本和安装状态可能存在差异。
- 核心提醒已有声音和自定义窗口。
- 后续可单独增强通知点击行为。

### 19.3 声音

推荐在 Rust 使用 `rodio` 播放内置音效。

原因：

- 不依赖主 Webview 是否可见。
- 不受 React 生命周期影响。
- 支持音量和重复次数。
- 声音失败不会影响弹窗和通知。

音效要求：

- 内置 3 个。
- 单个 1～4 秒。
- 明确可商用或自行制作。
- 默认音量适中。
- 支持试听。
- 播放使用独立线程或异步任务，不阻塞主线程。

建议音效：

```text
soft-bell
wood-tap
simple-chime
```

### 19.4 提醒可靠性

完成后顺序：

```text
1. 状态标记 completed
2. 持久化 Session
3. 写入统计
4. 广播快照
5. 播放声音
6. 发送 Windows 通知
7. 显示提醒窗口
```

不要先提醒再持久化，以免提醒过程中崩溃导致重复完成。

---

## 20. 权限与安全

### 20.1 Tauri Capability

使用最小权限。

主窗口仅允许：

- 调用自定义 Command。
- 监听指定事件。
- 使用必要窗口 API。

提醒窗口仅允许：

- 获取自身窗口。
- 调用提醒操作相关 Command。
- 监听计时完成和设置事件。

禁止授予：

```text
shell
filesystem
process execution
http
clipboard（V1 无需）
global shortcut（V1 无需）
```

### 20.2 前端安全

- 不加载远程页面。
- 不使用 CDN。
- 不执行动态脚本。
- 不在前端保存敏感信息。
- 不将 Rust 内部路径返回给 UI。
- 不允许前端传入任意文件路径。

---

## 21. UI 与视觉规范

### 21.1 设计方向

关键词：

```text
极简
轻手绘
纸张感
安静
友好
克制
不幼稚
```

避免：

- 大量拟物纹理
- 复杂插画背景
- 高饱和大红色
- 过度圆角
- 大阴影
- 后台管理系统风格
- 大型组件库默认样式
- 复杂动画

### 21.2 色彩

```css
:root {
  --bg: #f7f3e9;
  --surface: #fffdf7;
  --text-primary: #2f302d;
  --text-secondary: #77766f;
  --accent: #d95c4f;
  --accent-soft: #f2c6be;
  --line: #55564f;
  --line-soft: #d9d3c6;
  --success: #678c70;
}
```

规则：

- 米白背景。
- 正文深灰，不使用纯黑。
- 番茄红仅用于主要按钮和进度。
- 字体对比度优先。
- 手绘风不得影响可读性。

### 21.3 字体

- 正文使用 Windows 系统无衬线字体。
- 时间数字使用等宽数字特性。
- 手写字体仅用于标题或短提示语。
- 不打包体积过大的字体文件。
- 优先使用系统字体和少量本地子集字体。

```css
.timer-value {
  font-variant-numeric: tabular-nums;
}
```

### 21.4 手绘效果

使用：

- 本地 SVG。
- 轻微不规则圆角。
- 1～2 px 深灰描边。
- 轻微不对称进度圈。
- 简单番茄线稿。

不要使用：

- 每次随机变化的路径。
- 大量噪点纹理。
- CSS 无限抖动。
- 模糊到难以辨认的图标。
- 影响点击区域的视觉偏移。

### 21.5 主界面

```text
┌─────────────────────────┐
│  🍅 专注时间        ⚙   │
│                         │
│       手绘进度区域       │
│          24:36          │
│      保持一点专注       │
│                         │
│      [  暂停一下  ]     │
│                         │
│       重置      跳过    │
│                         │
│  今日 3 个 · 75 分钟    │
└─────────────────────────┘
```

### 21.6 状态文案

| 状态 | 文案 |
|---|---|
| 专注 idle | 准备好后开始 |
| 专注 running | 保持一点专注 |
| 专注 paused | 暂停一下也没关系 |
| 专注 completed | 这一轮完成了 |
| 休息 running | 放松一会儿 |
| 休息 completed | 可以继续了 |

### 21.7 动画

只保留：

- 进度平滑变化
- 按钮按压反馈
- 设置页淡入
- 提醒窗口轻微出现动画

禁止：

- 循环装饰动画
- 大幅缩放
- 长时间过渡
- 影响计时数字读取的动画

---

## 22. 安装包与体积控制

### 22.1 安装包

V1 默认输出：

```text
NSIS setup.exe
```

暂不要求 MSI。

构建命令：

```bash
pnpm tauri build
```

Tauri Windows 安装程序默认可在缺少 WebView2 时下载 bootstrapper。为了保持安装包较小，使用：

```json
{
  "bundle": {
    "targets": ["nsis"],
    "windows": {
      "webviewInstallMode": {
        "type": "downloadBootstrapper"
      }
    }
  }
}
```

说明：

- 该模式保持安装包较小。
- 安装时若系统缺少 WebView2，需要联网。
- Windows 10 新版和 Windows 11 通常已有 WebView2。
- 不打包 fixed WebView2 Runtime。
- 不制作离线大安装包。

### 22.2 Rust Release 配置

```toml
[profile.release]
panic = "abort"
codegen-units = 1
lto = true
opt-level = "s"
strip = true
```

Agent 应分别记录：

```text
可执行文件大小
NSIS 安装包大小
安装后目录大小
空闲内存占用
计时运行内存占用
```

不要先设定虚假的绝对体积目标。应与同功能 Electron 版本相比明显更小。

### 22.3 前端体积控制

- 不引入组件库。
- 不引入路由。
- 不引入状态库。
- 不引入完整图标包。
- 音效压缩后随包发布。
- SVG 手工维护。
- Vite 生产构建开启压缩。
- 删除模板示例资源。

---

## 23. 异常场景

Agent 必须处理：

### 23.1 主窗口关闭

- 隐藏到托盘。
- 计时继续。
- 到点仍提醒。

### 23.2 主窗口最小化

- 不改变计时状态。

### 23.3 Windows 休眠恢复

- 未结束：剩余时间正确。
- 已结束：恢复后提醒一次。
- 不重复写统计。

### 23.4 再次启动应用

- 唤起已有实例。
- 不创建重复托盘。
- 不创建第二个 Worker。

### 23.5 异常退出后重启

- 恢复运行或暂停状态。
- 已过期 Session 执行一次完成流程。
- 不重复统计。

### 23.6 快速连续点击

- `start` 幂等。
- `pause` 幂等。
- `resume` 幂等。
- 完成流程去重。
- 前端按钮请求中可短暂禁用。

### 23.7 修改设置

- 运行中的时长不改变。
- 下一轮生效。
- 非法设置由 Rust 拒绝。
- 至少保留一种提醒。

### 23.8 提醒窗口已存在

- 更新已有窗口。
- 不创建第二个。
- 重新显示并聚焦。

### 23.9 声音失败

- 记录错误。
- 继续通知和弹窗。

### 23.10 JSON 文件损坏

- 备份损坏文件。
- 使用默认数据恢复。
- 应用仍可启动。

---

## 24. 日志

建议使用：

```text
log
tauri-plugin-log
```

记录：

- 应用启动和退出
- 单实例回调
- 计时开始、暂停、继续、重置、跳过、完成
- Session 恢复
- 提醒触发和失败
- 数据读取和写入失败
- 未捕获错误

禁止：

- 每秒记录 Tick。
- 记录完整配置文件内容。
- 无限增长日志。

建议：

- 按文件大小轮转。
- 默认 Info 级别。
- 开发环境允许 Debug。
- 发布环境关闭高频 Debug。

---

## 25. 测试方案

### 25.1 Rust 单元测试

重点测试：

- 下一阶段计算
- 长休息触发
- 开始
- 暂停
- 继续
- 重置
- 跳过
- 延长 5 分钟
- 完成判断
- Session 去重
- 统计去重
- 设置校验
- 重启恢复
- 跨午夜统计日期

计时逻辑测试不得依赖真实等待 25 分钟。

必须抽象 Clock：

```rust
pub trait Clock {
    fn now_ms(&self) -> i64;
}
```

生产使用 `SystemClock`，测试使用 `FakeClock`。

### 25.2 Rust 集成测试

覆盖：

1. 创建 2 秒 Session。
2. 推进 FakeClock 到结束时间。
3. 完成一次。
4. 重复 Tick 不再次完成。
5. 状态持久化后重新加载。
6. 过期状态恢复后完成一次。
7. 统计只增加一次。

### 25.3 React 测试

使用：

```text
Vitest
React Testing Library
```

覆盖：

- 不同状态显示正确文案。
- 开始、暂停、继续按钮正确。
- 设置校验提示。
- 提醒窗口显示正确按钮。
- Tauri Command 失败时显示错误。
- Event listener 卸载时被清理。

不要测试 Rust 领域逻辑的重复实现。

### 25.4 Windows 手工测试

必须在安装后的应用中验证：

- 托盘图标。
- 主窗口关闭到托盘。
- 计时继续。
- 系统通知。
- 提示音。
- 提醒窗口置顶。
- 休眠恢复。
- 锁屏和解锁。
- 开机启动。
- 第二次启动。
- 卸载。
- Windows 缩放 100%、125%、150%。
- 多显示器。
- Windows 10。
- Windows 11。

注意：

- 通知必须测试正式安装包。
- 不得只测试 `pnpm tauri dev`。

---

## 26. 验收标准

### 26.1 计时

- [ ] 开始、暂停、继续、重置、跳过正常。
- [ ] Rust 是计时唯一可信来源。
- [ ] 使用绝对结束时间。
- [ ] 主窗口隐藏后计时继续。
- [ ] 休眠恢复后时间正确。
- [ ] 同一 Session 不重复完成。
- [ ] 异常退出后可恢复。

### 26.2 提醒

- [ ] 原生声音可播放。
- [ ] Windows 通知可发送。
- [ ] 独立提醒窗口可显示。
- [ ] 三种提醒分别可配置。
- [ ] 至少保留一种提醒。
- [ ] 单种提醒失败不影响其他方式。
- [ ] 提醒窗口不会重复创建。

### 26.3 托盘与窗口

- [ ] 关闭主窗口后驻留托盘。
- [ ] 托盘可控制计时。
- [ ] 托盘状态正确。
- [ ] 托盘可真正退出。
- [ ] 第二次启动只唤起原实例。
- [ ] 提醒窗口置顶且不进入任务栏。

### 26.4 设置与统计

- [ ] 时长可配置。
- [ ] 提醒可配置。
- [ ] 开机启动可配置。
- [ ] 设置重启后保留。
- [ ] 今日统计正确。
- [ ] 统计通过 Session 去重。

### 26.5 UI

- [ ] 界面紧凑。
- [ ] 风格为米白、深灰和低饱和番茄红。
- [ ] 手绘效果不影响可读性。
- [ ] 不存在组件库默认风格。
- [ ] 125% 和 150% 缩放下布局正常。
- [ ] 主窗口和提醒窗口风格统一。

### 26.6 工程质量

- [ ] TypeScript Strict 开启。
- [ ] Rust 核心逻辑与 Tauri Command 解耦。
- [ ] React 不直接维护真实计时。
- [ ] Command 和 Event 名统一管理。
- [ ] Capability 权限最小化。
- [ ] Rust 核心状态机有单元测试。
- [ ] 前端核心组件有测试。
- [ ] 可生成 NSIS 安装包。
- [ ] README 完整。

---

## 27. 实施顺序

### 阶段 1：初始化工程

任务：

- 使用 Tauri 2 React TypeScript 模板创建项目。
- 使用 pnpm。
- 配置 TypeScript Strict。
- 配置 Vitest、React Testing Library。
- 配置 Rust 模块结构。
- 配置 NSIS。
- 删除模板示例代码。

完成标准：

- `pnpm tauri dev` 正常启动。
- `pnpm build` 正常。
- `cargo test` 正常。
- 可生成基础 NSIS 安装包。

### 阶段 2：计时领域模型

任务：

- 实现 TimerPhase。
- 实现 TimerStatus。
- 实现 TimerState。
- 实现 TimerStateMachine。
- 抽象 Clock。
- 编写 Rust 单元测试。

完成标准：

- 不依赖 Tauri 窗口即可测试。
- 所有状态转换有测试。

### 阶段 3：TimerService 和 Worker

任务：

- 实现 TimerService。
- 实现唯一后台 Worker。
- 使用绝对时间。
- 实现 Session 去重。
- 实现状态快照。

完成标准：

- Worker 不重复创建。
- FakeClock 可测试完成流程。
- 重复 Tick 不重复完成。

### 阶段 4：持久化和恢复

任务：

- 实现原子 JSON。
- 实现 SettingsRepository。
- 实现 SessionRepository。
- 实现 StatisticsRepository。
- 实现启动恢复。

完成标准：

- 关闭重启后恢复状态。
- 过期 Session 只完成一次。
- 损坏文件不导致应用无法启动。

### 阶段 5：Command 和 React 主界面

任务：

- 定义 Command。
- 定义 Event。
- 编写前端封装。
- 实现 useTimerSnapshot。
- 实现主计时页面。
- 实现基础控制。

完成标准：

- React 可以控制 Rust TimerService。
- React 刷新不影响计时。
- Strict Mode 不产生重复监听。

### 阶段 6：系统托盘和窗口生命周期

任务：

- 创建托盘。
- 创建菜单。
- 动态更新状态。
- 实现关闭到托盘。
- 实现真正退出。
- 实现单实例。

完成标准：

- 无主窗口时计时正常。
- 第二次启动不会创建第二个实例。
- 托盘控制和主界面一致。

### 阶段 7：提醒系统

任务：

- 集成 notification 插件。
- 实现 Rust 原生声音。
- 实现 reminder 窗口。
- 实现提醒操作。
- 实现失败隔离。

完成标准：

- 安装包中三种提醒正常。
- 提醒窗口不重复。
- 声音失败不阻断其他提醒。

### 阶段 8：设置和开机启动

任务：

- 实现设置页。
- 实现 Rust 校验。
- 集成 autostart 插件。
- 实现启动隐藏逻辑。
- 实现声音试听。

完成标准：

- 设置重启后保留。
- 开机启动可开启和关闭。
- 至少保留一种提醒。

### 阶段 9：视觉完善

任务：

- 建立设计 Token。
- 实现手绘进度圈。
- 绘制本地图标。
- 统一提醒窗口风格。
- 优化高 DPI。
- 控制动画。

完成标准：

- 不依赖 UI 组件库。
- 手绘风克制。
- 100%、125%、150% 缩放正常。

### 阶段 10：测试与发布

任务：

- 补齐 Rust 测试。
- 补齐 React 测试。
- 执行 Windows 手工测试。
- 构建 NSIS。
- 记录体积和内存。
- 编写 README。
- 输出已知问题。

完成标准：

- 验收项通过。
- 普通 Windows 用户可以安装和使用。

---

## 28. Agent 执行约束

1. 按阶段执行，不要一次生成全部代码。
2. 每阶段完成后先测试和构建。
3. 不要把 TimerService 写进 React。
4. 不要用前端 `setInterval` 作为真实时间。
5. 不要每次开始创建新后台循环。
6. 不要引入 Redux、Router 或组件库。
7. 不要让 React 直接读写 JSON 文件。
8. 不要让窗口生命周期影响计时。
9. 不要只依赖 Windows 通知。
10. 不要为了抽象创建大量空接口。
11. 不要添加 V1 范围之外的功能。
12. 必须在安装包环境测试通知和开机启动。

每阶段结束时输出：

```text
1. 本阶段完成内容
2. 新增和修改文件
3. 关键实现决策
4. 已运行的命令和测试
5. 当前已知问题
6. 下一阶段计划
```

---

## 29. README 最低要求

README 至少包含：

- 项目简介
- 功能范围
- 截图占位
- 技术栈
- Windows 支持范围
- 开发环境要求
- 安装依赖
- 开发命令
- 前端测试命令
- Rust 测试命令
- NSIS 构建命令
- 目录结构
- 计时可靠性说明
- 托盘和提醒说明
- 数据存储位置
- 已知限制
- License

建议命令：

```bash
pnpm install
pnpm tauri dev
pnpm test
pnpm build
cd src-tauri && cargo test
pnpm tauri build
```

---

## 30. 最终交付物

Agent 最终应交付：

```text
可运行源码
NSIS 安装包
应用图标
托盘图标
3 个合法来源提示音
Rust 单元测试
React 组件测试
README
Windows 手工测试记录
已知问题清单
体积和内存记录
```

最终报告必须说明：

- Tauri、Rust、React、Node.js 和 pnpm 版本。
- NSIS 安装包大小。
- 安装后目录大小。
- 空闲和运行内存占用。
- 已验证的 Windows 版本。
- 通知、托盘、声音、休眠恢复和开机启动测试结果。
- 尚未覆盖的边界情况。

---

## 31. 官方资料依据

实现过程中优先参考 Tauri 2 官方文档：

- Create a Project
- Frontend Configuration
- Calling Rust from the Frontend
- System Tray
- Notification Plugin
- Autostart Plugin
- Single Instance Plugin
- WebviewWindow API
- Windows Installer
- Capabilities and Permissions

不要直接复制旧版 Tauri 1 的配置或 API 示例。
