# Windows 手工测试记录

## 自动验证

- [ ] `pnpm test`
- [ ] `pnpm build`
- [ ] `cargo test`
- [ ] `pnpm tauri build`

当前环境已通过直接调用本地二进制完成：TypeScript strict 编译、Vitest（3 个文件、5 个测试）和 Vite production build。Rust 核心模块通过临时离线测试壳运行真实源码，14 个测试全部通过。`pnpm` 自身因注册表签名校验网络失败未作为通过项勾选；Tauri 插件依赖也因 crates.io TLS 握手失败尚未下载，因此完整 Cargo 测试和 NSIS 构建保持未勾选。

## 安装后验证

- [ ] Windows 10 x64
- [ ] Windows 11 x64
- [ ] 100%、125%、150% 缩放
- [ ] 托盘图标、左键打开和菜单控制
- [ ] 关闭主窗口后计时继续
- [ ] Windows 通知
- [ ] 三种提示音
- [ ] 提醒窗口置顶且不进入任务栏
- [ ] 休眠、锁屏后恢复
- [ ] 开机启动和启动隐藏
- [ ] 第二次启动只唤醒原实例
- [ ] NSIS 安装与卸载

尚未实际执行的项目必须保持未勾选，不能用开发模式结果代替安装包验证。
