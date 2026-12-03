import {
  activityDescription,
  formatMoneyVnd,
  formatRelativeTimeVi,
} from '@/utils/adminDashboardUtils'

// Dashboard chỉ cần liếc nhanh: 6 hoạt động mới nhất, khớp chiều cao khối Top chuyên gia
const MAX_ITEMS = 6
// Loại hoạt động admin cần để ý: chấm đỏ sẫm, còn lại chấm xám
const NEEDS_ATTENTION = new Set(['DISPUTE_OPENED', 'WITHDRAWAL_REQUEST'])

export function RecentActivities({ activities = [] }) {
  if (!activities.length) {
    return <p className="text-sm text-on-surface-variant py-6 text-center">Chưa có hoạt động gần đây</p>
  }

  return (
    <ul className="flex flex-col gap-0 divide-y divide-outline-variant/20">
      {activities.slice(0, MAX_ITEMS).map((a, i) => (
        <li key={`${a.entityId}-${a.occurredAt}-${i}`} className="flex gap-3 py-3">
          <span
            aria-hidden="true"
            className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ background: NEEDS_ATTENTION.has(a.activityType) ? '#9B1C1C' : '#C9BDBA' }}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold text-on-surface truncate">{a.title}</p>
              <span className="text-[11px] text-on-surface-variant shrink-0">
                {formatRelativeTimeVi(a.occurredAt)}
              </span>
            </div>
            {activityDescription(a) && (
              <p className="text-xs text-on-surface-variant mt-0.5 line-clamp-2">{activityDescription(a)}</p>
            )}
            {a.amountVnd != null && (
              <p className="text-xs font-medium text-primary mt-0.5">{formatMoneyVnd(a.amountVnd)}</p>
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}
