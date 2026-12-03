const BAR = '#B67B37'

/** 3 chuyên môn được đặt tư vấn nhiều nhất trong kỳ, thanh ngang so với chuyên môn đứng đầu. */
export function TopSpecializations({ items = [] }) {
  const list = items.filter((s) => s.bookingCountInPeriod > 0).slice(0, 3)
  if (!list.length) return null
  const max = list[0].bookingCountInPeriod
  return (
    <div className="flex flex-col gap-2 border-t pt-3" style={{ borderColor: '#F3ECEA' }}>
      <p className="text-xs font-semibold" style={{ color: '#6B5654' }}>Chuyên môn được đặt nhiều</p>
      {list.map((s) => (
        <div key={s.specializationId} className="text-xs">
          <div className="flex justify-between gap-2">
            <span className="truncate text-on-surface" title={s.name}>{s.name}</span>
            <span className="shrink-0 tabular-nums" style={{ color: '#6B5654' }}>{s.bookingCountInPeriod} ca</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full" style={{ background: '#F3ECEA' }}>
            <div
              className="h-full rounded-full"
              style={{ width: `${(s.bookingCountInPeriod / max) * 100}%`, background: BAR }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}
