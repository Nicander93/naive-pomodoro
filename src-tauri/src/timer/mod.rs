mod clock;
mod model;
mod service;
mod state_machine;
#[cfg(test)]
mod tests;

pub use clock::{Clock, SystemClock};
pub use model::{AppSettings, TimerPhase, TimerSettings, TimerSnapshot, TimerState, TimerStatus};
pub use service::TimerService;
pub use state_machine::{Completion, TimerError, TimerStateMachine};
