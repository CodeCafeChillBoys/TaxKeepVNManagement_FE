import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  mapActionQueuePath,
  topActionItems,
  visibleActionItems,
} from '@/utils/adminDashboardUtils'

function formatItemText(item) {
  let text = `${item.label} ${item.pendingCount}`
  if (Number(item.overdueSlaCount) > 0) {
    text += ` (${item.overdueSlaCount} quá hạn)`
  }
  if (Number(item.highValueCount) > 0) {
    text += ` (${item.highValueCount} lệnh lớn)`
  }
  return text
}

function ActionItemRow({ item, onNavigate }) {
  const path = mapActionQueuePath(item.key)
  const inner = <span className="min-w-0 flex-1 text-sm">{formatItemText(item)}</span>
  if (path) {
    return (
      <button
        type="button"
        onClick={() => onNavigate(path)}
        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/70"
      >
        {inner}
        <span className="shrink-0 text-sm" style={{ color: '#6D1619' }}>
          →
        </span>
      </button>
    )
  }
  return <div className="flex items-center gap-2 px-2 py-1.5">{inner}</div>
}

function CountPill({ item, onNavigate }) {
  const path = mapActionQueuePath(item.key)
  const className =
    'inline-flex max-w-full items-center gap-2 rounded-full border bg-white py-1 pl-1 pr-3 text-sm text-on-surface'
  const inner = (
    <>
      <span
        className="inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold text-white tabular-nums"
        style={{ background: '#B67B37' }}
      >
        {item.pendingCount}
      </span>
      <span className="truncate">{item.label}</span>
    </>
  )
  if (!path) {
    return (
      <span className={className} style={{ borderColor: '#EFE3E1' }}>
        {inner}
      </span>
    )
  }
  return (
    <button type="button" onClick={() => onNavigate(path)} className={className} style={{ borderColor: '#EFE3E1' }}>
      {inner}
    </button>
  )
}

export function AlertStrip({ data }) {
  const navigate = useNavigate()
  const [expanded, setExpanded] = useState(false)

  if (!data) return null

  const items = Array.isArray(data.items) ? data.items : []
  const visible = visibleActionItems(items)
  const top = topActionItems(items)
  const critical = data.overallSeverity === 'CRITICAL'
  const total = data.totalPendingItems ?? 0

  if (visible.length === 0) {
    return (
      <div
        className="flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm"
        style={{ background: '#FFF6E8', borderColor: '#F0D2A8', color: '#146C3A' }}
      >
        <span className="material-symbols-outlined text-[20px]">check_circle</span>
        <span className="font-medium">Không có việc tồn đọng</span>
      </div>
    )
  }

  return (
    <div
      className="rounded-xl border"
      style={{
        background: critical ? '#FDECEC' : '#FFF6E8',
        borderColor: critical ? '#F3B9B9' : '#F0D2A8',
      }}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
        <div className="flex shrink-0 items-center gap-2">
          <span
            className="material-symbols-outlined text-[20px]"
            style={{ color: critical ? '#9B1C1C' : '#B67B37' }}
          >
            assignment_late
          </span>
          <span className="whitespace-nowrap text-sm font-bold text-on-surface">{total} việc cần xử lý</span>
        </div>

        {!expanded && top.length > 0 && (
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            {top.map((item) => (
              <CountPill key={item.key || item.label} item={item} onNavigate={navigate} />
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="ml-auto shrink-0 text-sm font-semibold"
          style={{ color: '#6D1619' }}
        >
          {expanded ? 'Thu gọn' : 'Xem tất cả →'}
        </button>
      </div>

      {expanded && visible.length > 0 && (
        <ul className="border-t" style={{ borderColor: critical ? '#F3B9B9' : '#F0D2A8' }}>
          {visible.map((item) => (
            <li key={item.key || item.label} className="px-2 py-0.5">
              <ActionItemRow item={item} onNavigate={navigate} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
