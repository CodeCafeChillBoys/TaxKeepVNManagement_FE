import { SectionLoading } from '@/components/ui/loading'
import { Button } from '@/components/ui/button'

export function WidgetState({ status, error, onRetry, minHeight = 'min-h-[140px]', children, emptyText }) {
  if (status === 'loading') {
    return <SectionLoading title="Đang tải..." minHeight={minHeight} />
  }
  if (status === 'error') {
    return (
      <div
        className={`${minHeight} flex flex-col items-center justify-center gap-2 rounded-xl border border-error/30 bg-error/5 px-4 py-6 text-center`}
      >
        <p className="text-sm text-on-surface">{error || 'Không tải được'}</p>
        {onRetry && (
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            Thử lại
          </Button>
        )}
      </div>
    )
  }
  if (status === 'empty') {
    return (
      <div
        className={`${minHeight} flex items-center justify-center rounded-xl border border-dashed border-outline-variant/50 bg-surface-container-low/40 px-4 py-6 text-sm text-on-surface-variant`}
      >
        {emptyText || 'Chưa có dữ liệu'}
      </div>
    )
  }
  return children
}
