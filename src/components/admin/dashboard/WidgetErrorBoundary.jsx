import { Component } from 'react'
import { Button } from '@/components/ui/button'

export class WidgetErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, errorInfo) {
    const { title } = this.props
    console.error(`[WidgetErrorBoundary] Khối «${title}»:`, error, errorInfo)
  }

  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false })
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false })
  }

  render() {
    const { title, children, minHeight = 'min-h-[140px]' } = this.props

    if (this.state.hasError) {
      return (
        <div
          className={`${minHeight} flex flex-col items-center justify-center gap-2 rounded-xl border border-error/30 bg-error/5 px-4 py-6 text-center`}
        >
          <p className="text-sm text-on-surface">Khối «{title}» gặp lỗi hiển thị.</p>
          <Button type="button" variant="outline" size="sm" onClick={this.handleRetry}>
            Thử lại
          </Button>
        </div>
      )
    }

    return children
  }
}