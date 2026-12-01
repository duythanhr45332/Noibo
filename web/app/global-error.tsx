"use client"

import * as React from "react"

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  React.useEffect(() => {
    console.error("[ERP-AM Global Error]", error)
  }, [error])

  return (
    <html lang="vi">
      <body className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-6 font-sans antialiased">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-8 shadow-sm text-center space-y-5">
          <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-red-50 border border-red-200 text-red-600 text-2xl font-bold">
            !
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-semibold text-slate-900">
              Hệ thống ERP-AM gặp sự cố tạm thời
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Vui lòng bấm tải lại trang. Nếu sự cố vẫn lặp lại, hãy báo bộ phận kỹ thuật kèm mã lỗi bên dưới.
            </p>
            {error.digest && (
              <p className="pt-1 font-mono text-xs text-slate-400">
                Mã lỗi: {error.digest}
              </p>
            )}
          </div>
          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex items-center justify-center rounded-lg bg-[#0f234a] hover:bg-[#163468] px-4 py-2 text-sm font-medium text-white transition-colors cursor-pointer"
            >
              Tải lại hệ thống
            </button>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined") {
                  window.location.replace("/")
                }
              }}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 transition-colors cursor-pointer"
            >
              Về trang chủ
            </button>
          </div>
        </div>
      </body>
    </html>
  )
}
