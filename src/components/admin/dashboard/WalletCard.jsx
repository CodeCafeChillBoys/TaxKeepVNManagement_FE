import { Link } from 'react-router-dom'
import { formatMoneyVnd } from '@/utils/adminDashboardUtils'

export function WalletCard({ cashflow, escrowHeld }) {
  if (!cashflow) return null
  return (
    <div className="flex h-full flex-col gap-3">
      <div>
        <p className="text-[12px] font-semibold uppercase tracking-wide" style={{ color: '#6B5654' }}>
          Số dư khả dụng
        </p>
        <p className="mt-1 text-[20px] font-bold tabular-nums text-on-surface">
          {formatMoneyVnd(cashflow.totalAvailableBalance)}
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-3" style={{ borderColor: '#F3ECEA' }}>
        {[
          ['Đang tạm giữ', escrowHeld, 'Tiền khách đã trả, chờ chốt ca tư vấn'],
          ['Đã chi trả trong kỳ', cashflow.totalWithdrawnCompletedInPeriod, 'Lệnh rút của chuyên gia đã hoàn tất'],
          ['Chờ rút', cashflow.pendingWithdrawalAmount, `${cashflow.pendingWithdrawalCount ?? 0} lệnh`],
          ['Đang đóng băng', cashflow.totalFrozenBalance, 'Số dư ví bị khóa'],
        ].map(([label, amount, hint]) => (
          <div key={label}>
            <dt className="text-xs" style={{ color: '#6B5654' }}>{label}</dt>
            <dd className="text-[15px] font-semibold tabular-nums text-on-surface">
              {amount == null ? '—' : formatMoneyVnd(amount)}
            </dd>
            <dd className="text-[11px]" style={{ color: '#7A6563' }}>{hint}</dd>
          </div>
        ))}
      </dl>
      <Link to="/admin/quy-he-thong" className="mt-auto text-sm font-semibold" style={{ color: '#6D1619' }}>
        Mở Quỹ hệ thống →
      </Link>
    </div>
  )
}
