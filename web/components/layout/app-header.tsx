"use client"

import * as React from "react"
import Link from "next/link"
import { FastLink, navigateWorkspace, useFastPathname } from "@/lib/fast-nav"
import {
  IconBuilding,
  IconChevronRight,
  IconEye,
  IconEyeOff,
  IconFolder,
  IconHistory,
  IconKey,
  IconLogin,
  IconLogout,
  IconPlus,
  IconSearch,
  IconUsers,
} from "@tabler/icons-react"

import { cn } from "@/lib/utils"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useAuth } from "@/components/providers/auth-provider"
import { useWorkspaceUi } from "@/components/providers/workspace-ui-provider"
import { ChangePasswordModal } from "@/components/features/auth/ChangePasswordModal"
import { useGetApiV1CustomersOptions } from "@/lib/api/generated/customers/customers"
import { useGetApiV1DashboardSummary } from "@/lib/api/generated/dashboard/dashboard"
import {
  useWorkspaceContracts,
  useWorkspaceRole,
} from "@/lib/hooks/use-workspace-data"
import { ScreenTab } from "@/lib/mock/am-types"

const PRODUCTIVE_TABS: Array<{
  id: ScreenTab | "audit-logs"
  href: string
  label: string
  subtitle: string
  matchPaths: (pathname: string) => boolean
}> = [
  {
    id: "dashboard",
    href: "/",
    label: "Tổng quan",
    subtitle: "Tổng quan việc cần làm & Sổ cái ngân sách",
    matchPaths: (p) => p === "/" || p.startsWith("/tasks"),
  },
  {
    id: "contracts",
    href: "/contracts",
    label: "Dự án",
    subtitle: "Danh sách Dự án & Bảng 4 chỉ số theo Mốc bàn giao",
    matchPaths: (p) => p === "/contracts" || p.startsWith("/contracts/"),
  },
  {
    id: "billing-vat",
    href: "/billing-vat",
    label: "Tài chính & VAT",
    subtitle: "Thu tiền theo Mốc & Hóa đơn VAT",
    matchPaths: (p) => p.startsWith("/billing-vat"),
  },
  {
    id: "am-expenses",
    href: "/am-expenses",
    label: "Chi phí AM",
    subtitle: "Sổ Tạm ứng & Chi phí công tác AM (Taxi, Ship...)",
    matchPaths: (p) => p.startsWith("/am-expenses"),
  },
  {
    id: "customers",
    href: "/customers",
    label: "Khách hàng",
    subtitle: "Danh bạ Khách hàng & Đầu mối liên hệ",
    matchPaths: (p) => p.startsWith("/customers"),
  },
  {
    id: "audit-logs",
    href: "/audit-logs",
    label: "Lịch sử",
    subtitle: "Tra cứu Lịch sử hoạt động & thay đổi dữ liệu",
    matchPaths: (p) => p.startsWith("/audit-logs"),
  },
]

export function AppHeader() {
  const pathname = useFastPathname()
  const { user, isAuthenticated, logout } = useAuth()
  const { isAdmin, isPmRole, canManageUsers, canViewAuditLogs, userRoles } =
    useWorkspaceRole()
  const { hidePrice, togglePriceVisible } = useWorkspaceUi()
  const [changePwdOpen, setChangePwdOpen] = React.useState(false)
  const [searchOpen, setSearchOpen] = React.useState(false)
  const [searchQuery, setSearchQuery] = React.useState("")
  const [activeIndex, setActiveIndex] = React.useState(0)

  // Chỉ tải danh sách tóm tắt (1 request duy nhất, bỏ N+1 /contracts/:id trên mọi trang)
  const { contracts } = useWorkspaceContracts({ includeDetails: false })
  const dashboardSummaryQuery = useGetApiV1DashboardSummary({
    query: { enabled: isAuthenticated },
  })
  const customersOptionsQuery = useGetApiV1CustomersOptions({
    query: { enabled: isAuthenticated && searchOpen },
  })

  const handleSearchOpenChange = React.useCallback((nextOpen: boolean) => {
    if (nextOpen) {
      setSearchQuery("")
      setActiveIndex(0)
    }
    setSearchOpen(nextOpen)
  }, [])

  // Phím tắt toàn cục Ctrl + K / Cmd + K để nhảy thẳng tới dự án hoặc khách hàng
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setSearchOpen((prev) => {
          const next = !prev
          if (next) {
            setSearchQuery("")
            setActiveIndex(0)
          }
          return next
        })
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  const quickSearchItems = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const items: Array<{
      id: string
      group: "contract" | "customer" | "shortcut"
      title: string
      subtitle: string
      badge?: string
      href: string
    }> = []

    const matchedContracts = contracts
      .filter((c) => {
        if (!q) return true
        return (
          c.contractCode.toLowerCase().includes(q) ||
          c.projectName.toLowerCase().includes(q) ||
          c.customerName.toLowerCase().includes(q) ||
          c.pmOwner.toLowerCase().includes(q) ||
          c.amOwner.toLowerCase().includes(q)
        )
      })
      .slice(0, q ? 10 : 6)

    matchedContracts.forEach((c) => {
      const phaseLabel =
        c.phase === "PRE_PROJECT"
          ? "Chuẩn bị"
          : c.phase === "IN_PROJECT"
            ? "Đang chạy"
            : c.phase === "POST_PROJECT"
              ? "Bàn giao"
              : "Đã đóng"
      items.push({
        id: `contract-${c.id}`,
        group: "contract",
        title: `${c.contractCode} — ${c.projectName}`,
        subtitle: `${c.customerName} • PM: ${c.pmOwner.split("(")[0].trim()}`,
        badge: phaseLabel,
        href: `/contracts/${c.id}`,
      })
    })

    const customerList = customersOptionsQuery.data?.data || []
    const matchedCustomers = customerList
      .filter((cust) => {
        if (!q) return false
        return (
          (cust.name || "").toLowerCase().includes(q) ||
          (cust.code || "").toLowerCase().includes(q) ||
          (cust.tax_code || "").toLowerCase().includes(q)
        )
      })
      .slice(0, 5)

    matchedCustomers.forEach((cust) => {
      if (!cust.customer_id) return
      items.push({
        id: `customer-${cust.customer_id}`,
        group: "customer",
        title: cust.name || "Khách hàng",
        subtitle: [cust.code, cust.tax_code ? `MST: ${cust.tax_code}` : ""]
          .filter(Boolean)
          .join(" • "),
        badge: "Khách hàng",
        href: `/customers/${cust.customer_id}`,
      })
    })

    const shortcuts: Array<{
      id: string
      title: string
      subtitle: string
      href: string
      show: boolean
    }> = [
      {
        id: "sc-new",
        title: "Khởi tạo Hợp đồng / Dự án mới",
        subtitle: "Mở trình tạo dự án 3 bước (/contracts/new)",
        href: "/contracts/new",
        show: !isPmRole,
      },
      {
        id: "sc-billing",
        title: "Tài chính & Hóa đơn VAT",
        subtitle: "Theo dõi thu tiền theo Mốc & xuất hóa đơn (/billing-vat)",
        href: "/billing-vat",
        show: !isPmRole,
      },
      {
        id: "sc-expenses",
        title: "Sổ Tạm ứng & Chi phí công tác AM",
        subtitle: "Cấp tạm ứng, ghi nhận taxi/ship/hóa đơn (/am-expenses)",
        href: "/am-expenses",
        show: !isPmRole,
      },
      {
        id: "sc-customers",
        title: "Danh bạ Khách hàng & Đầu mối",
        subtitle: "Tra cứu doanh nghiệp, đầu mối kỹ thuật & kế toán (/customers)",
        href: "/customers",
        show: true,
      },
      {
        id: "sc-audit",
        title: "Lịch sử hoạt động hệ thống",
        subtitle: "Tra cứu lịch sử thay đổi dữ liệu (/audit-logs)",
        href: "/audit-logs",
        show: canViewAuditLogs,
      },
    ]

    shortcuts
      .filter((sc) => {
        if (!sc.show) return false
        if (!q) return true
        return (
          sc.title.toLowerCase().includes(q) ||
          sc.subtitle.toLowerCase().includes(q)
        )
      })
      .forEach((sc) => {
        items.push({
          id: sc.id,
          group: "shortcut",
          title: sc.title,
          subtitle: sc.subtitle,
          href: sc.href,
        })
      })

    return items
  }, [
    searchQuery,
    contracts,
    customersOptionsQuery.data,
    isPmRole,
    canViewAuditLogs,
  ])

  const handleSelectSearchItem = React.useCallback((href: string) => {
    setSearchOpen(false)
    navigateWorkspace(href)
  }, [])

  const urgentCount = React.useMemo(() => {
    let overLimitCount = 0
    contracts.forEach((c) => {
      const totalLimit = c.initialMaxMandays || 0
      const totalReal = c.actualConsumedMandays || 0
      if (totalLimit > 0 && totalReal > totalLimit) {
        overLimitCount += 1
      }
    })

    const summaryData = (
      dashboardSummaryQuery.data as
        | {
            data?: {
              financials?: {
                overdue_contracts_count?: number
                total_overdue_amount?: number
              } | null
            }
          }
        | undefined
    )?.data

    const overdueContractsCount = isPmRole
      ? 0
      : Number(
          summaryData?.financials?.overdue_contracts_count ??
            (Number(summaryData?.financials?.total_overdue_amount || 0) > 0
              ? 1
              : 0)
        )

    return overLimitCount + overdueContractsCount
  }, [contracts, dashboardSummaryQuery.data, isPmRole])

  return (
    <header className="sticky top-0 z-50 w-full border-b border-slate-200 bg-white text-slate-900">
      <div className="flex h-14 items-center justify-between px-6 lg:px-8 gap-4">
        {/* Left: Tên hệ thống + Menu Chính */}
        <div className="flex items-center gap-7 h-full overflow-x-auto">
          <FastLink
            href="/"
            className="flex items-center shrink-0 pr-4 border-r border-slate-200"
          >
            <div className="flex flex-col">
              <span className="font-semibold text-sm text-slate-900 tracking-tight leading-none">
                ERP-AM
              </span>
              <span className="text-[11px] font-medium text-slate-500 mt-0.5 leading-none">
                Quản trị Hợp đồng
              </span>
            </div>
          </FastLink>

          <nav className="flex items-center gap-6 h-full">
            {PRODUCTIVE_TABS.filter((tab) => {
              if (tab.id === "audit-logs") return canViewAuditLogs
              if (isPmRole && (tab.id === "billing-vat" || tab.id === "am-expenses")) {
                return false
              }
              return true
            }).map((tab) => {
              const isActive = tab.matchPaths(pathname || "/")
              return (
                <FastLink
                  key={tab.id}
                  href={tab.href}
                  title={tab.subtitle}
                  className={cn(
                    "relative h-full flex items-center gap-1.5 text-sm transition-colors whitespace-nowrap px-1",
                    isActive
                      ? "font-semibold text-primary"
                      : "font-medium text-slate-600 hover:text-slate-900"
                  )}
                >
                  <span>{tab.label}</span>
                  {tab.id === "dashboard" && urgentCount > 0 && (
                    <span className="inline-flex items-center justify-center rounded-full bg-red-100 text-red-700 text-[11px] font-semibold px-1.5 py-0.2 tabular-nums">
                      {urgentCount}
                    </span>
                  )}
                  {isActive && (
                    <span className="absolute bottom-0 inset-x-0 h-[2.5px] rounded-t bg-primary" />
                  )}
                </FastLink>
              )
            })}
          </nav>
        </div>

        {/* Right: Tìm nhanh (Ctrl+K) + Điều khiển & Tài khoản */}
        <div className="flex items-center gap-2 shrink-0">
          {isAuthenticated && (
            <button
              type="button"
              onClick={() => handleSearchOpenChange(true)}
              title="Tìm nhanh Mã HĐ, Tên dự án hoặc Khách hàng (Ctrl + K)"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1.5 text-[13px] text-slate-600 hover:text-slate-900 transition-colors"
            >
              <IconSearch className="size-4 text-slate-500 shrink-0" />
              <span className="hidden lg:inline text-slate-500">Tìm dự án...</span>
              <kbd className="hidden sm:inline-flex items-center rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500">
                Ctrl K
              </kbd>
            </button>
          )}

          <button
            type="button"
            onClick={togglePriceVisible}
            disabled={isPmRole}
            title={
              isPmRole
                ? "Quản lý Dự án (PM) luôn bị khóa ẩn số tiền"
                : "Bấm để Bật / Tắt hiển thị giá trị tiền trên toàn hệ thống"
            }
            className="inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] font-medium border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 transition-colors disabled:opacity-60"
          >
            {hidePrice ? (
              <>
                <IconEyeOff className="size-4 text-slate-500" />
                <span className="hidden xl:inline">Giá tiền: Đang ẩn</span>
              </>
            ) : (
              <>
                <IconEye className="size-4 text-slate-900" />
                <span className="hidden xl:inline">Giá tiền: Đang hiện</span>
              </>
            )}
          </button>

          {!isPmRole && (
            <FastLink
              href="/contracts/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground px-3 py-1.5 text-[13px] font-medium transition-colors"
              title="Khởi tạo Dự án / Hợp đồng mới"
            >
              <IconPlus className="size-4" />
              <span className="hidden sm:inline">Tạo dự án</span>
            </FastLink>
          )}

          {/* Menu Tài khoản */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-900 px-3 py-1.5 text-[13px] font-semibold transition-colors"
                title="Thông tin tài khoản & Vai trò"
              >
                <span className="inline-flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-white">
                  {isAuthenticated ? (user?.role || "U").slice(0, 2) : "?"}
                </span>
                <span className="hidden md:inline font-medium text-slate-800 max-w-[140px] truncate">
                  {isAuthenticated ? user?.full_name : "Chưa đăng nhập"}
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              {isAuthenticated && user ? (
                <>
                  <DropdownMenuLabel className="py-2">
                    <div className="font-semibold text-sm text-slate-900 truncate">
                      {user.full_name}
                    </div>
                    <div className="text-xs font-normal text-muted-foreground flex items-center justify-between gap-2 mt-0.5">
                      <span className="truncate">@{user.username}</span>
                      <div className="flex flex-wrap justify-end gap-1">
                        {(userRoles.length > 0 ? userRoles : [user.role]).map((r) => (
                          <span
                            key={r}
                            className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700"
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {canManageUsers && (
                    <DropdownMenuItem asChild className="cursor-pointer">
                      <FastLink href="/users" className="flex items-center gap-2">
                        <IconUsers className="size-4 text-slate-600" />
                        <span>Quản lý Tài khoản (/users)</span>
                      </FastLink>
                    </DropdownMenuItem>
                  )}
                  {canViewAuditLogs && (
                    <DropdownMenuItem asChild className="cursor-pointer">
                      <FastLink href="/audit-logs" className="flex items-center gap-2">
                        <IconHistory className="size-4 text-slate-600" />
                        <span>Lịch sử hệ thống (/audit-logs)</span>
                      </FastLink>
                    </DropdownMenuItem>
                  )}
                  {isAdmin && (
                    <DropdownMenuItem
                      className="cursor-pointer flex items-center gap-2"
                      onClick={() => setChangePwdOpen(true)}
                    >
                      <IconKey className="size-4 text-slate-600" />
                      <span>Đổi mật khẩu</span>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    className="cursor-pointer flex items-center gap-2 text-red-600 focus:text-red-600"
                    onClick={() => logout()}
                  >
                    <IconLogout className="size-4" />
                    <span>Đăng xuất</span>
                  </DropdownMenuItem>
                </>
              ) : (
                <DropdownMenuItem asChild className="cursor-pointer">
                  <Link href="/login" className="flex items-center gap-2 font-medium text-primary">
                    <IconLogin className="size-4" />
                    <span>Đăng nhập</span>
                  </Link>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {isAdmin && (
        <ChangePasswordModal open={changePwdOpen} onOpenChange={setChangePwdOpen} />
      )}

      {/* Hộp thoại Tìm kiếm nhanh toàn hệ thống (Ctrl + K) */}
      <Dialog open={searchOpen} onOpenChange={handleSearchOpenChange}>
        <DialogContent className="sm:max-w-xl p-0 overflow-hidden gap-0">
          <DialogHeader className="sr-only">
            <DialogTitle>Tìm kiếm nhanh dự án &amp; khách hàng</DialogTitle>
            <DialogDescription>
              Gõ mã hợp đồng, tên dự án, khách hàng hoặc PM để nhảy thẳng tới trang chi tiết.
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center gap-2.5 border-b border-slate-200 px-4 py-3 bg-white">
            <IconSearch className="size-4 text-slate-400 shrink-0" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setActiveIndex(0)
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault()
                  setActiveIndex((prev) =>
                    quickSearchItems.length === 0
                      ? 0
                      : (prev + 1) % quickSearchItems.length
                  )
                } else if (e.key === "ArrowUp") {
                  e.preventDefault()
                  setActiveIndex((prev) =>
                    quickSearchItems.length === 0
                      ? 0
                      : (prev - 1 + quickSearchItems.length) %
                        quickSearchItems.length
                  )
                } else if (e.key === "Enter") {
                  e.preventDefault()
                  const picked = quickSearchItems[activeIndex]
                  if (picked) handleSelectSearchItem(picked.href)
                }
              }}
              placeholder="Gõ mã HĐ, tên dự án, khách hàng, MST hoặc tên PM..."
              className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="text-xs text-slate-400 hover:text-slate-700 shrink-0"
              >
                Xóa
              </button>
            )}
          </div>

          <div className="max-h-[420px] overflow-y-auto py-2 divide-y divide-slate-100">
            {quickSearchItems.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-slate-500">
                Không tìm thấy dự án hoặc khách hàng khớp với &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              (["contract", "customer", "shortcut"] as const).map((groupKey) => {
                const groupItems = quickSearchItems
                  .map((item, globalIdx) => ({ ...item, globalIdx }))
                  .filter((item) => item.group === groupKey)
                if (groupItems.length === 0) return null

                const groupTitle =
                  groupKey === "contract"
                    ? "Dự án / Hợp đồng"
                    : groupKey === "customer"
                      ? "Khách hàng doanh nghiệp"
                      : "Lối tắt nhanh"

                return (
                  <div key={groupKey} className="py-1.5">
                    <div className="px-4 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {groupTitle}
                    </div>
                    <div className="space-y-0.5 px-2">
                      {groupItems.map((item) => {
                        const isSelected = item.globalIdx === activeIndex
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onMouseEnter={() => setActiveIndex(item.globalIdx)}
                            onClick={() => handleSelectSearchItem(item.href)}
                            className={cn(
                              "w-full flex items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors",
                              isSelected
                                ? "bg-[#0f234a] text-white"
                                : "text-slate-800 hover:bg-slate-100"
                            )}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={cn(
                                  "inline-flex size-7 items-center justify-center rounded-md shrink-0",
                                  isSelected
                                    ? "bg-white/15 text-white"
                                    : "bg-slate-100 text-slate-600"
                                )}
                              >
                                {item.group === "contract" ? (
                                  <IconFolder className="size-4" />
                                ) : item.group === "customer" ? (
                                  <IconBuilding className="size-4" />
                                ) : (
                                  <IconChevronRight className="size-4" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <div
                                  className={cn(
                                    "text-sm font-medium truncate",
                                    isSelected ? "text-white" : "text-slate-900"
                                  )}
                                >
                                  {item.title}
                                </div>
                                <div
                                  className={cn(
                                    "text-xs truncate",
                                    isSelected
                                      ? "text-blue-100"
                                      : "text-slate-500"
                                  )}
                                >
                                  {item.subtitle}
                                </div>
                              </div>
                            </div>

                            {item.badge && (
                              <span
                                className={cn(
                                  "rounded px-2 py-0.5 text-[11px] font-medium shrink-0",
                                  isSelected
                                    ? "bg-white/20 text-white"
                                    : "bg-slate-100 text-slate-600"
                                )}
                              >
                                {item.badge}
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })
            )}
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-500">
            <span>↑ ↓ để chọn • Enter để mở nhanh • Esc để đóng</span>
            <span className="tabular-nums">{contracts.length} dự án sẵn sàng</span>
          </div>
        </DialogContent>
      </Dialog>
    </header>
  )
}
