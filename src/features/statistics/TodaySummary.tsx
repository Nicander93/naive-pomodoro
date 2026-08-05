import type { DailyStatistics } from '../../tauri/contracts'
import { TomatoMark } from '../../shared/components/Marks'

export function TodaySummary({ statistics }: { statistics: DailyStatistics }) {
  return <footer className="today-summary"><div><TomatoMark className="summary-mark"/><span>今日番茄</span><strong>{statistics.completedFocusCount} 个</strong></div><i aria-hidden="true"/><div><span className="summary-mark clock-mark" aria-hidden="true">◷</span><span>今日专注</span><strong>{statistics.focusedMinutes} 分钟</strong></div><span className="summary-legacy">今日 {statistics.completedFocusCount} 个 · {statistics.focusedMinutes} 分钟</span></footer>
}
