import type { DailyStatistics } from '../../tauri/contracts'

export function TodaySummary({ statistics }: { statistics: DailyStatistics }) {
  return <footer>今日 <strong>{statistics.completedFocusCount}</strong> 个 · {statistics.focusedMinutes} 分钟</footer>
}
