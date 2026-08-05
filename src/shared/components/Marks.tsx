export function TomatoMark({ className = '' }: { className?: string }) {
  return <svg className={className} viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M12 19c1-7 7-11 13-11s12 4 13 11c5 2 5 11 2 17-3 7-8 10-15 10S13 43 9 36c-3-6-2-15 3-17Z" fill="var(--accent)" stroke="var(--line)" strokeWidth="1.8" strokeLinejoin="round"/><path d="M24 9c-1-4 1-7 5-8-1 3-1 5 1 7 3-2 6-1 8 1-4 1-7 3-9 6-2-3-4-5-8-6 1 3 0 5-3 7-1-3 1-6 6-7Z" fill="var(--success)" stroke="var(--line)" strokeWidth="1.6" strokeLinejoin="round"/><path d="M15 24c-1 4-1 8 1 11" fill="none" stroke="#f8d8a9" strokeWidth="1.7" strokeLinecap="round" opacity=".8"/></svg>
}

export function CoffeeMark({ className = '' }: { className?: string }) {
  return <svg className={className} viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M11 19h25l-2 17c-1 5-5 8-10 8s-10-3-11-8l-2-17Z" fill="var(--surface)" stroke="var(--line)" strokeWidth="1.8" strokeLinejoin="round"/><path d="M36 23h3c5 0 6 7 1 10h-4" fill="none" stroke="var(--line)" strokeWidth="1.8" strokeLinecap="round"/><path d="M17 14c-3-3 2-5-1-9M25 14c-3-3 2-5-1-9M33 14c-3-3 2-5-1-9" fill="none" stroke="var(--line)" strokeWidth="1.6" strokeLinecap="round"/><path d="M8 41h32" fill="none" stroke="var(--line)" strokeWidth="1.8" strokeLinecap="round"/></svg>
}
