import { Link } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { TEMP_OVERSEAS_PUBLIC_PATH } from '@/features/temp-overseas/public-path'

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
      <p className="text-display font-semibold text-foreground tabular">404</p>
      <h1 className="mt-3 text-section font-semibold text-foreground">找不到這個頁面</h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-subtle">
        您造訪的網址不存在或已移除。
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-2">
        <Button asChild variant="brand">
          <Link to={TEMP_OVERSEAS_PUBLIC_PATH}>返回首頁</Link>
        </Button>
      </div>
    </div>
  )
}
