"use client"

import * as React from "react"
import Link from "next/link"
import { IconAlertTriangle, IconHome, IconRefresh } from "@tabler/icons-react"
import { Button } from "@/components/ui/button"

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  React.useEffect(() => {
    console.error("[ERP-AM Runtime Error]", error)
  }, [error])

  return (
    <div className="flex flex-1 flex-col items-center justify-center min-h-[75vh] px-6 py-12 text-center bg-slate-50">
      <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-8 shadow-sm space-y-5">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-red-50 border border-red-200/70 text-red-600">
          <IconAlertTriangle className="size-7" stroke={1.8} />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-semibold text-slate-900">
            Đã xảy ra sự cố hiển thị
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Trang này vừa gặp lỗi ngoài ý muốn trong quá trình xử lý dữ liệu. Dữ liệu của bạn trên hệ thống vẫn an toàn — vui lòng thử tải lại.
          </p>
          {error.digest && (
            <p className="pt-1 font-mono text-xs text-slate-400">
              Mã lỗi tham chiếu: {error.digest}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          <Button
            type="button"
            onClick={() => reset()}
            className="gap-1.5 bg-[#0f234a] hover:bg-[#163468] text-white"
          >
            <IconRefresh className="size-4" />
            Thử lại
          </Button>
          <Button asChild variant="outline" className="gap-1.5 border-slate-200">
            <Link href="/">
              <IconHome className="size-4" />
              Về trang chủ
            </Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
