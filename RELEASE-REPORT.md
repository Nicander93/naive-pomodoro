# V1 发布验证报告

日期：2026-08-05

## 工具版本

- Windows 11 专业版 64 位，10.0.26200
- Node.js v24.11.0
- pnpm 10.15.0（项目锁定版本）
- Rust/Cargo 1.96.0
- Tauri CLI 2.11.4
- React 19.1.1

## 已完成验证

- TypeScript strict 编译通过。
- Vitest：3 个测试文件、5 个测试全部通过。
- Vite production build 通过，前端产物约 222 KB，gzip 后主脚本约 68 KB。
- `cargo fmt --check` 通过。
- `cargo metadata --no-deps --offline` 通过。
- Rust 计时与持久化真实源码通过离线核心测试：14 个测试全部通过。

## 待依赖恢复后验证

当前机器访问 crates.io 和 rsproxy 均出现 Schannel TLS 握手失败，以下项目不能据此宣称通过：

- `cargo test`
- `pnpm tauri dev`
- `pnpm tauri build`
- NSIS 安装包大小、安装后目录大小
- 空闲和计时运行内存
- Windows 通知、托盘、声音、休眠恢复、单实例和开机启动的安装包手工测试

依赖网络恢复后，按 [WINDOWS-TESTING.md](WINDOWS-TESTING.md) 逐项执行并记录结果。
