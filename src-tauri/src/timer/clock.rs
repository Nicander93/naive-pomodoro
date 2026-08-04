use std::time::{SystemTime, UNIX_EPOCH};

/// 为计时逻辑提供当前时间，便于测试中精确推进时间。
pub trait Clock {
    fn now_ms(&self) -> i64;
}

/// 使用系统时钟的生产实现。
pub struct SystemClock;

impl Clock for SystemClock {
    fn now_ms(&self) -> i64 {
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as i64
    }
}
