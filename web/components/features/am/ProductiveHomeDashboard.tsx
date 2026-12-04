"use client"

import * as React from "react"
import {
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconCopy,
  IconFolder,
  IconPlus,
} from "@tabler/icons-react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAuth } from "@/components/providers/auth-provider"
import { useWorkspaceUi } from "@/components/providers/workspace-ui-provider"
import { useGetApiV1UsersOptions } from "@/lib/api/generated/users/users"
import { usePostApiV1ScopeItemsIdLogs } from "@/lib/api/generated/scope-items/scope-items"
import {
  AM_TASKS_QUERY_KEY,
  useDeleteApiV1AmTasksId,
  useGetApiV1AmTasks,
  usePatchApiV1AmTasksId,
  usePostApiV1AmTasks,
} from "@/lib/api/am-tasks"
import { isUuidString } from "@/lib/api/contract-mapper"
import {
  useWorkspaceContracts,
  useWorkspaceRole,
} from "@/lib/hooks/use-workspace-data"
import {
  calculateContractMetrics,
  ContractProject,
  getMilestoneFourMetrics,
} from "@/lib/mock/am-types"
import { formatDateVi } from "@/lib/utils/format-date"
import { cn } from "@/lib/utils"

/**
 * Vòng tròn tiến độ Donut Ring chuẩn Productive.io (20x20 SVG)
 */
export function ProductiveDonutRing({
  percent,
  isOverLimit = false,
  isWarning = false,
}: {
  percent: number
  isOverLimit?: boolean
  isWarning?: boolean
}) {
  const clamped = Math.max(0, Math.min(100, percent))
  const r = 7.5
  const c = 2 * Math.PI * r
  const offset = c - (clamped / 100) * c

  const strokeColor = isOverLimit
    ? "#DC2626" // red-600
    : isWarning
      ? "#D97706" // amber-600
      : "#10B981" // emerald-500

  return (
    <svg className="size-5 -rotate-90 shrink-0" viewBox="0 0 20 20">
      <circle
        cx="10"
        cy="10"
        r={r}
        fill="transparent"
        stroke="#E2E8F0"
        strokeWidth="2.5"
      />
      <circle
        cx="10"
        cy="10"
        r={r}
        fill="transparent"
        stroke={strokeColor}
        strokeWidth="2.5"
        strokeDasharray={c}
        strokeDashoffset={offset}
        strokeLinecap="round"
      />
    </svg>
  )
}

/**
 * Thanh thước nhiệt Bullet-Chart chuẩn Swiss Financial Triage Cockpit:
 * Hiển thị trực quan Thực tiêu (Real) so với vạch Mức giao PM (Target) trên toàn chiều dài Trần tối đa (Limit)
 */
export function MandayBulletBar({
  realMd,
  targetMd,
  limitMd,
}: {
  realMd: number
  targetMd: number
  limitMd: number
}) {
  const safeLimit = Math.max(1, limitMd)
  const fillPct = Math.max(0, Math.min(100, Math.round((realMd / safeLimit) * 100)))
  const targetMarkerPct = Math.max(
    0,
    Math.min(100, Math.round((targetMd / safeLimit) * 100))
  )
  const isOverLimit = realMd > limitMd
  const isOverTarget = !isOverLimit && realMd > targetMd

  return (
    <div
      className="relative h-2 w-20 rounded-full bg-slate-200/90 overflow-hidden shrink-0"
      title={`Thực tiêu: ${realMd} MD / Mức giao PM: ${targetMd} MD / Trần tối đa: ${limitMd} MD`}
    >
      <div
        className={cn(
          "h-full rounded-full transition-all",
          isOverLimit
            ? "bg-red-600"
            : isOverTarget
              ? "bg-amber-500"
              : "bg-primary"
        )}
        style={{ width: `${fillPct}%` }}
      />
      {targetMarkerPct > 0 && targetMarkerPct < 100 && (
        <span
          className="absolute top-0 bottom-0 w-[2px] bg-slate-900/70"
          style={{ left: `${targetMarkerPct}%` }}
        />
      )}
    </div>
  )
}

/**
 * Avatar tròn chuẩn Productive.io (24x24, chữ rõ ràng)
 */
export function PersonAvatar({ name }: { name: string }) {
  const initials = name
    .replace(/\(.*\)/, "")
    .trim()
    .split(" ")
    .slice(-2)
    .map((w) => w[0])
    .join("")
    .toUpperCase()

  return (
    <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[11px] font-semibold text-white">
      {initials || "AM"}
    </span>
  )
}

export function ProductiveHomeDashboard() {
  const queryClient = useQueryClient()
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth()
  const canQueryRealApi = isAuthenticated && !isAuthLoading
  const { contracts } = useWorkspaceContracts({ includeDetails: true })
  const metricsById = React.useMemo(() => {
    const map = new Map<string, ReturnType<typeof calculateContractMetrics>>()
    contracts.forEach((c) => {
      map.set(c.id, calculateContractMetrics(c))
    })
    return map
  }, [contracts])
  const { isPmRole } = useWorkspaceRole()
  const roleView = isPmRole ? "PM" : "AM"

  const usersOptionsQuery = useGetApiV1UsersOptions(undefined, {
    query: { enabled: canQueryRealApi },
  })
  const logMandaysMutation = usePostApiV1ScopeItemsIdLogs()

  const realAssigneeOptions = React.useMemo(() => {
    const raw = usersOptionsQuery.data?.data || []
    const list: Array<{ name: string; label: string }> = []
    const seen = new Set<string>()
    raw.forEach((u) => {
      const name = String(u.full_name || "").trim()
      if (name && !seen.has(name)) {
        seen.add(name)
        list.push({
          name,
          label: `${name}${u.role ? ` (${u.role})` : ""}`,
        })
      }
    })
    if (user?.full_name && !seen.has(user.full_name)) {
      list.unshift({
        name: user.full_name,
        label: `${user.full_name} (${user.role})`,
      })
    }
    return list
  }, [usersOptionsQuery.data, user])

  // Modal 1-click Log Manday trực tiếp tại Trang chủ
  const [quickLogTarget, setQuickLogTarget] = React.useState<{
    contractId: string
    contractCode: string
    projectName: string
    scopeId: string
    scopeCode: string
    scopeTitle: string
    realMd: number
    targetMd: number
    limitMd: number
  } | null>(null)
  const [quickLogDeltaMd, setQuickLogDeltaMd] = React.useState("1")
  const [quickLogDate, setQuickLogDate] = React.useState(
    new Date().toISOString().slice(0, 10)
  )
  const [quickLogNote, setQuickLogNote] = React.useState("")

  const handleOpenHomeQuickLog = React.useCallback(
    (contract: ContractProject, scopeId: string) => {
      const scope = contract.scopeItems.find((s) => s.id === scopeId)
      if (!scope) return
      const fm =
        metricsById.get(contract.id)?.milestoneMetricsById[scopeId] ||
        getMilestoneFourMetrics(scope, contract)
      setQuickLogTarget({
        contractId: contract.id,
        contractCode: contract.contractCode,
        projectName: contract.projectName,
        scopeId: scope.id,
        scopeCode: scope.code,
        scopeTitle: scope.title,
        realMd: fm.realMandays,
        targetMd: fm.targetMandays,
        limitMd: fm.limitMandays,
      })
      setQuickLogDeltaMd("1")
      setQuickLogDate(new Date().toISOString().slice(0, 10))
      setQuickLogNote("")
    },
    [metricsById]
  )

  const handleSubmitHomeQuickLog = async () => {
    if (!quickLogTarget) return
    const delta = Number(quickLogDeltaMd)
    if (isNaN(delta) || delta <= 0) {
      toast.error("Vui lòng nhập số ngày công tiêu hao > 0")
      return
    }
    const noteText =
      quickLogNote.trim() ||
      `Check-in nhanh từ Trang chủ (${quickLogTarget.scopeCode}): +${delta} MD`
    try {
      await logMandaysMutation.mutateAsync({
        id: quickLogTarget.scopeId,
        data: {
          delta_mandays: delta,
          check_date: quickLogDate,
          note: noteText,
        },
      })
      queryClient.invalidateQueries({ queryKey: ["/api/v1/contracts"] })
      queryClient.invalidateQueries({
        queryKey: [`/api/v1/contracts/${quickLogTarget.contractId}`],
      })
      toast.success(
        `Đã ghi nhận +${delta} ngày công cho ${quickLogTarget.scopeCode} (${quickLogTarget.contractCode})!`
      )
      setQuickLogTarget(null)
      setQuickLogNote("")
    } catch (err) {
      const axiosErr = err as {
        response?: { data?: { errors?: Array<{ message?: string }> } }
      }
      toast.error(
        axiosErr?.response?.data?.errors?.[0]?.message ||
          "Không thể ghi nhận ngày công"
      )
    }
  }

  const {
    formatMoney,
    formatCompactMoney,
    openContractDetail,
    setActiveScreen,
  } = useWorkspaceUi()

  // Chế độ lọc ở trang Tổng quan: Mặc định chỉ hiện các Dự án & Mốc bàn giao đang chạy
  const [onlyRunningInHome, setOnlyRunningInHome] = React.useState<boolean>(true)
  const [onlyRiskContracts, setOnlyRiskContracts] = React.useState<boolean>(false)

  // Lưu các dòng Dự án người dùng tự đóng/mở; mặc định tự mở các dự án đang chạy (IN_PROJECT)
  const [expandedContracts, setExpandedContracts] = React.useState<
    Record<string, boolean>
  >({})

  // Danh sách việc nhắc riêng của AM lưu trực tiếp trong PostgreSQL (/api/v1/am-tasks)
  const amTasksQuery = useGetApiV1AmTasks({ enabled: canQueryRealApi })
  const createAmTaskMutation = usePostApiV1AmTasks()
  const updateAmTaskMutation = usePatchApiV1AmTasksId()
  const deleteAmTaskMutation = useDeleteApiV1AmTasksId()

  const manualTasks = React.useMemo(
    () =>
      (amTasksQuery.data?.data || []).map((t) => ({
        id: t.task_id,
        contractId: t.contract_id || "GENERAL",
        label: t.label,
        assignee: t.assignee_name || "AM",
        done: Boolean(t.is_done),
      })),
    [amTasksQuery.data]
  )

  const [isAddingTask, setIsAddingTask] = React.useState(false)
  const [newTaskContractId, setNewTaskContractId] = React.useState<string>("GENERAL")
  const [newTaskLabel, setNewTaskLabel] = React.useState("")
  const [newTaskAssignee, setNewTaskAssignee] = React.useState("")

  const effectiveNewTaskAssignee =
    newTaskAssignee &&
    (realAssigneeOptions.length === 0 ||
      realAssigneeOptions.some((o) => o.name === newTaskAssignee))
      ? newTaskAssignee
      : user?.full_name || realAssigneeOptions[0]?.name || "AM"

  const effectiveNewTaskContractId =
    newTaskContractId === "GENERAL" ||
    contracts.some((c) => c.id === newTaskContractId)
      ? newTaskContractId
      : contracts[0]?.id || "GENERAL"

  const handleAddManualTask = async () => {
    if (!newTaskLabel.trim()) {
      toast.error("Vui lòng nhập nội dung công việc cần nhắc")
      return
    }
    if (!canQueryRealApi) {
      toast.error("Vui lòng đăng nhập để lưu việc nhắc vào hệ thống")
      return
    }
    try {
      await createAmTaskMutation.mutateAsync({
        contract_id:
          effectiveNewTaskContractId !== "GENERAL" &&
          isUuidString(effectiveNewTaskContractId)
            ? effectiveNewTaskContractId
            : null,
        label: newTaskLabel.trim(),
        assignee_name: effectiveNewTaskAssignee || user?.full_name || "AM",
      })
      queryClient.invalidateQueries({ queryKey: AM_TASKS_QUERY_KEY })
      setNewTaskLabel("")
      setIsAddingTask(false)
      toast.success("Đã lưu việc nhắc riêng vào cơ sở dữ liệu!")
    } catch {
      toast.error("Không thể lưu việc nhắc riêng lên máy chủ")
    }
  }

  const toggleManualTaskDone = async (taskId: string) => {
    const current = manualTasks.find((t) => t.id === taskId)
    if (!current || !canQueryRealApi) return
    try {
      await updateAmTaskMutation.mutateAsync({
        id: taskId,
        data: { is_done: !current.done },
      })
      queryClient.invalidateQueries({ queryKey: AM_TASKS_QUERY_KEY })
    } catch {
      toast.error("Không thể cập nhật trạng thái việc nhắc")
    }
  }

  const removeManualTask = async (taskId: string) => {
    if (!canQueryRealApi) return
    try {
      await deleteAmTaskMutation.mutateAsync({ id: taskId })
      queryClient.invalidateQueries({ queryKey: AM_TASKS_QUERY_KEY })
      toast.success("Đã xóa việc nhắc riêng khỏi cơ sở dữ liệu")
    } catch {
      toast.error("Không thể xóa việc nhắc riêng")
    }
  }

  const toggleExpand = (contractId: string, defaultExpanded: boolean) => {
    setExpandedContracts((prev) => ({
      ...prev,
      [contractId]: !(prev[contractId] ?? defaultExpanded),
    }))
  }

  // Tính dòng TỔNG CỘNG cho bảng Sổ cái ngân sách (dùng lại metricsById đã memoize)
  const grandTotals = React.useMemo(() => {
    let totalRevenue = 0
    let totalLimitMd = 0
    let totalTargetMd = 0
    let totalEstMd = 0
    let totalRealMd = 0
    let totalBonus50Md = 0
    let totalFreeSupportRealMd = 0
    let totalFreeSupportCount = 0
    let bleedingContractCount = 0
    let totalOverdueVnd = 0
    let overdueInstallmentCount = 0
    let totalReadyToCollectVnd = 0
    let readyToCollectInstallmentCount = 0

    contracts.forEach((c) => {
      const m = metricsById.get(c.id)!
      totalRevenue += m.totalContractValue
      totalLimitMd += m.totalMaxMandays
      totalTargetMd += m.effectiveTargetMandays
      totalEstMd += m.effectiveEstimateMandays
      totalRealMd += m.effectiveRealMandays
      // Chỉ tính quỹ thưởng 50/50 từ các Mốc ĐÃ FINISH có dôi dư (không tính mốc chưa hoàn thành)
      totalBonus50Md += m.finishedMilestonesBonusMd
      totalFreeSupportRealMd += m.totalFreeSupportRealMd
      totalFreeSupportCount += m.totalFreeSupportCount

      if (m.isOverLimit || m.effectiveRealMandays > m.effectiveTargetMandays) {
        bleedingContractCount += 1
      }
      // Tách riêng 2 loại công nợ: 1) Quá hạn (OVERDUE) và 2) Cần đòi (READY_TO_COLLECT)
      totalOverdueVnd += m.overdueAmount
      overdueInstallmentCount += m.overdueCount
      totalReadyToCollectVnd += m.readyToCollectAmount
      readyToCollectInstallmentCount += m.readyToCollectCount
    })

    const remainingMd = Number((totalLimitMd - totalRealMd).toFixed(2))
    const burnPct =
      totalLimitMd > 0 ? Math.round((totalRealMd / totalLimitMd) * 100) : 0

    return {
      totalRevenue,
      totalLimitMd: Number(totalLimitMd.toFixed(2)),
      totalTargetMd: Number(totalTargetMd.toFixed(2)),
      totalEstMd: Number(totalEstMd.toFixed(2)),
      totalRealMd: Number(totalRealMd.toFixed(2)),
      remainingMd,
      burnPct,
      totalBonus50Md: Number(totalBonus50Md.toFixed(2)),
      totalFreeSupportRealMd: Number(totalFreeSupportRealMd.toFixed(2)),
      totalFreeSupportCount,
      bleedingContractCount,
      totalOverdueVnd,
      overdueInstallmentCount,
      totalReadyToCollectVnd,
      readyToCollectInstallmentCount,
    }
  }, [contracts, metricsById])

  const displayedHomeContracts = React.useMemo(() => {
    if (onlyRiskContracts) {
      return contracts.filter((c) => {
        const m = metricsById.get(c.id)!
        return m.isOverLimit || m.effectiveRealMandays > m.effectiveTargetMandays
      })
    }
    if (onlyRunningInHome) {
      return contracts.filter((c) => c.phase === "IN_PROJECT")
    }
    return contracts
  }, [contracts, metricsById, onlyRiskContracts, onlyRunningInHome])

  const handleCopyProjectGoodwillEvidence = (contract: ContractProject) => {
    const freeCrs = contract.changeRequests.filter(
      (cr) =>
        cr.crType === "FREE_SUPPORT" || cr.status === "APPROVED_FREE_GOODWILL"
    )
    if (freeCrs.length === 0) {
      toast.info("Dự án này chưa có khoản hỗ trợ 0đ nào.")
      return
    }
    const totalRealDays = freeCrs.reduce(
      (sum, cr) => sum + cr.pmEstimatedMandays,
      0
    )
    const lines = freeCrs.map(
      (cr, idx) =>
        `${idx + 1}. ${cr.title} (${formatDateVi(cr.requestedDate)}): ${cr.devMandays ?? cr.pmEstimatedMandays} MD hỗ trợ 0đ (1:1 • Tách cột riêng)`
    )
    const body = `Kính gửi Quý khách hàng ${contract.customerName},\nDự án: ${contract.projectName} (${contract.contractCode})\n\nTrong quá trình triển khai vừa qua, bên em đã ưu tiên hỗ trợ miễn phí (0 đồng) cho Quý khách ${freeCrs.length} hạng mục phát sinh ngoài phạm vi hợp đồng (tổng cộng ${totalRealDays} ngày công thực tế):\n${lines.join("\n")}\n\nRất mong Anh/Chị hỗ trợ bên em hoàn tất nghiệm thu / thanh toán đợt tiếp theo và ký phụ lục cho các tính năng mở rộng lớn. Trân trọng cảm ơn Anh/Chị!`
    navigator.clipboard?.writeText(body)
    toast.success(
      `Đã sao chép bằng chứng hỗ trợ 0đ của khách "${contract.customerName}"!`
    )
  }

  return (
    <div className="min-h-full bg-slate-50">
      {/* MAIN CANVAS (Swiss Financial Triage Cockpit) */}
      <div className="px-6 lg:px-8 py-6 w-full space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
              Buồng lái Kiểm soát Ngày công & Dòng tiền Dự án
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Phát hiện tức thì dự án vượt ngưỡng Manday, đợt thanh toán cần đòi nợ hôm nay và sổ bằng chứng hỗ trợ 0đ
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-white border border-slate-200 px-2.5 py-1">
              <span className="size-2 rounded-full bg-primary" />
              Thực tiêu &lt; Target
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-white border border-slate-200 px-2.5 py-1">
              <span className="size-2 rounded-full bg-amber-500" />
              Vượt Target PM
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-white border border-slate-200 px-2.5 py-1">
              <span className="size-2 rounded-full bg-red-600" />
              Vượt Trần Limit
            </span>
          </div>
        </div>

        {/* =====================================================================
            TẦNG 1: DẢI TRIAGE KHẨN CẤP 5-GIÂY (SWISS 3-COLUMN SEGMENTED STRIP)
           ===================================================================== */}
        <div className="rounded-xl border border-slate-200 bg-white grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden">
          {/* Ô 1: Cảnh báo Chảy máu Ngày công */}
          <div className="p-5 flex flex-col justify-between gap-3 bg-red-50/35">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-red-700">
                  1. Cảnh báo vượt ngưỡng ngày công
                </div>
                <div className="text-2xl font-bold tabular-nums text-red-700 mt-1 tracking-tight">
                  {grandTotals.bleedingContractCount} hợp đồng{" "}
                  <span className="text-sm font-medium text-slate-700">
                    cần kiểm soát
                  </span>
                </div>
              </div>
              <span className="rounded-md bg-red-100 text-red-800 border border-red-200 px-2 py-0.5 text-xs font-semibold tabular-nums">
                Đã tiêu {grandTotals.burnPct}% tổng quỹ
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-red-200/60 text-xs">
              <span className="text-slate-600">
                Tổng thực tiêu:{" "}
                <strong className="tabular-nums text-slate-900">
                  {grandTotals.totalRealMd}/{grandTotals.totalLimitMd} MD
                </strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setOnlyRiskContracts((prev) => !prev)
                  setOnlyRunningInHome(false)
                }}
                className={cn(
                  "font-semibold px-2.5 py-1 rounded-md transition-colors",
                  onlyRiskContracts
                    ? "bg-red-700 text-white"
                    : "bg-white text-red-700 border border-red-200 hover:bg-red-50"
                )}
              >
                {onlyRiskContracts
                  ? "✓ Đang lọc dự án nguy cơ"
                  : "Lọc dự án nguy cơ ↓"}
              </button>
            </div>
          </div>

          {/* Ô 2: Cổng Thu tiền & Xuất VAT hôm nay (Tách rõ Quá hạn vs Cần đòi) */}
          <div className="p-5 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-700">
                2. Tài chính: Quá hạn &amp; Cần đòi
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-lg border border-red-200/80 bg-red-50/50 px-2.5 py-1.5">
                  <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-red-700">
                    <span>Quá hạn</span>
                    <span className="tabular-nums">
                      {grandTotals.overdueInstallmentCount} đợt
                    </span>
                  </div>
                  <div className="text-base font-bold tabular-nums text-red-700 mt-0.5 truncate">
                    {roleView === "PM"
                      ? `${grandTotals.overdueInstallmentCount} đợt`
                      : formatCompactMoney(grandTotals.totalOverdueVnd)}
                  </div>
                </div>
                <div className="rounded-lg border border-amber-200/80 bg-amber-50/50 px-2.5 py-1.5">
                  <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-amber-800">
                    <span>Cần đòi</span>
                    <span className="tabular-nums">
                      {grandTotals.readyToCollectInstallmentCount} đợt
                    </span>
                  </div>
                  <div className="text-base font-bold tabular-nums text-amber-800 mt-0.5 truncate">
                    {roleView === "PM"
                      ? `${grandTotals.readyToCollectInstallmentCount} đợt`
                      : formatCompactMoney(grandTotals.totalReadyToCollectVnd)}
                  </div>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-xs">
              <span className="text-slate-600">
                Phân tách nợ quá hạn &amp; đợt đủ điều kiện đòi
              </span>
              <button
                type="button"
                onClick={() => setActiveScreen("billing-vat")}
                className="font-semibold text-primary hover:underline shrink-0"
              >
                Mở sổ Tài chính →
              </button>
            </div>
          </div>

          {/* Ô 3: Dôi dư ngày công & Bằng chứng Hỗ trợ 0đ */}
          <div className="p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-emerald-800">
                  3. Dôi dư ngày công & Bằng chứng 0đ
                </div>
                <div
                  className={cn(
                    "text-2xl font-bold tabular-nums mt-1 tracking-tight",
                    grandTotals.remainingMd < 0
                      ? "text-red-600"
                      : "text-emerald-700"
                  )}
                >
                  {grandTotals.remainingMd > 0
                    ? `Dư +${grandTotals.remainingMd} ngày`
                    : grandTotals.remainingMd < 0
                      ? `Vượt ${Math.abs(grandTotals.remainingMd)} ngày`
                      : "0 ngày"}
                </div>
              </div>
              <span className="rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 text-xs font-semibold tabular-nums">
                +{grandTotals.totalFreeSupportRealMd} MD hỗ trợ 0đ
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-xs">
              <span className="text-slate-600">
                Đã miễn phí{" "}
                <strong className="tabular-nums text-slate-900">
                  {grandTotals.totalFreeSupportCount} lần
                </strong>{" "}
                ngoài phạm vi HĐ
              </span>
              <button
                type="button"
                onClick={() => setActiveScreen("am-tasks")}
                className="font-semibold text-primary hover:underline"
              >
                Mở Action Inbox →
              </button>
            </div>
          </div>
        </div>

        {/* HÀNG TRÊN: 2 KHỐI RỘNG RÃI (8 CỘT VIỆC CẦN XỬ LÝ CỦA AM | 4 CỘT GHI CHÚ & BẰNG CHỨNG 0Đ) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* KHỐI 1 (8 CỘT): VIỆC CẦN XỬ LÝ HÔM NAY (TỰ ĐỘNG QUÉT + AM TỰ THÊM) */}
          <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-6 flex flex-col overflow-hidden">
            <div className="-mx-6 -mt-6 mb-4 px-6 py-3.5 border-b border-[#0f234a] bg-gradient-to-r from-[#0f234a] via-[#163468] to-[#1d427d] text-white flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Việc cần xử lý của AM
                </h2>
                <p className="text-xs text-blue-100/90 mt-0.5">
                  Tự động quét từ dự án &amp; việc nhắc riêng của AM
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddingTask((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/80 bg-white hover:bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-[#0f234a] transition-colors shrink-0 shadow-2xs"
              >
                <IconPlus className="size-3.5" />
                <span>Thêm việc nhắc riêng</span>
              </button>
            </div>

            {/* Khung thêm nhanh việc nhắc riêng */}
            {isAddingTask && (
              <div className="mb-4 rounded-lg bg-slate-50 p-3.5 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 block mb-1">
                      Thuộc Dự án
                    </label>
                    <select
                      value={effectiveNewTaskContractId}
                      onChange={(e) => setNewTaskContractId(e.target.value)}
                      className="w-full h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:outline-none"
                    >
                      <option value="GENERAL">📌 Việc chung của AM</option>
                      {contracts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.contractCode.split("/")[0]} — {c.projectName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-600 block mb-1">
                      Người phụ trách
                    </label>
                    <select
                      value={effectiveNewTaskAssignee}
                      onChange={(e) => setNewTaskAssignee(e.target.value)}
                      className="w-full h-8 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:outline-none"
                    >
                      {realAssigneeOptions.length === 0 ? (
                        <option value={user?.full_name || "AM"}>
                          {user?.full_name || "AM"}
                        </option>
                      ) : (
                        realAssigneeOptions.map((opt) => (
                          <option key={opt.name} value={opt.name}>
                            {opt.label}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </div>

                <div>
                  <Input
                    value={newTaskLabel}
                    onChange={(e) => setNewTaskLabel(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleAddManualTask()
                    }}
                    placeholder="Nhập việc cần làm (VD: Gọi khách xác nhận biên bản nghiệm thu...)"
                    className="h-8 text-xs bg-white"
                  />
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAddingTask(false)}
                    className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200/60"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={handleAddManualTask}
                    className="rounded-md bg-slate-900 hover:bg-slate-800 text-white px-3 py-1 text-xs font-semibold"
                  >
                    Lưu việc
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-[13px] text-slate-500 font-medium">
                    <th className="pb-2.5 font-medium">Nội dung công việc</th>
                    <th className="pb-2.5 font-medium w-32">Phân loại</th>
                    <th className="pb-2.5 font-medium w-44">Người phụ trách</th>
                  </tr>
                </thead>
                <tbody className="text-sm divide-y divide-slate-100">
                  {/* Nhóm việc chung của AM (nếu có) */}
                  {manualTasks.some((mt) => mt.contractId === "GENERAL") && (
                    <React.Fragment>
                      <tr className="bg-slate-100/85 border-y border-slate-200/80">
                        <td colSpan={3} className="py-2 px-3">
                          <span className="font-semibold text-xs text-slate-800">
                            📌 Việc nhắc chung của AM
                          </span>
                        </td>
                      </tr>
                      {manualTasks
                        .filter((mt) => mt.contractId === "GENERAL")
                        .map((mt) => (
                          <tr
                            key={mt.id}
                            className="hover:bg-slate-50 group"
                          >
                            <td className="py-3 pl-4 pr-3">
                              <div className="flex items-start gap-2.5">
                                <input
                                  type="checkbox"
                                  checked={mt.done}
                                  onChange={() => toggleManualTaskDone(mt.id)}
                                  className="mt-1 size-4 rounded border-slate-300 accent-slate-900 cursor-pointer"
                                />
                                <span
                                  onClick={() => toggleManualTaskDone(mt.id)}
                                  className={cn(
                                    "cursor-pointer",
                                    mt.done
                                      ? "line-through text-slate-400"
                                      : "text-slate-800"
                                  )}
                                >
                                  {mt.label}
                                </span>
                              </div>
                            </td>
                            <td className="py-3">
                              <span
                                className={cn(
                                  "inline-block rounded-md px-2.5 py-0.5 text-xs font-medium",
                                  mt.done
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-slate-100 text-slate-700"
                                )}
                              >
                                {mt.done ? "Đã xong" : "Tự nhắc"}
                              </span>
                            </td>
                            <td className="py-3">
                              <div className="flex items-center justify-between gap-2 text-slate-700">
                                <div className="flex items-center gap-2 truncate">
                                  <PersonAvatar name={mt.assignee} />
                                  <span className="truncate text-[13px]">
                                    {mt.assignee.split("(")[0].trim()}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeManualTask(mt.id)}
                                  className="opacity-0 group-hover:opacity-100 text-xs text-slate-400 hover:text-red-600 px-1"
                                  title="Xóa việc nhắc này"
                                >
                                  ✕
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                    </React.Fragment>
                  )}

                  {contracts.map((contract) => {
                    const m = metricsById.get(contract.id) || calculateContractMetrics(contract)
                    const tasks: Array<{
                      id: string
                      label: string
                      statusLabel: string
                      statusClass: string
                      assignee: string
                      onClick: () => void
                    }> = []

                    const runningMs =
                      contract.scopeItems.find(
                        (s) => s.status !== "COMPLETED" && !s.isAccepted
                      ) || contract.scopeItems[0]

                    if (m.isCheckInOverdue && runningMs) {
                      tasks.push({
                        id: `${contract.id}-log`,
                        label: `Cập nhật ngày công định kỳ ${runningMs.code} (Quá ${m.daysSinceLastCheck} ngày)`,
                        statusLabel: "+ Log MD",
                        statusClass:
                          "bg-[#0f234a] text-white hover:bg-[#163468] font-semibold",
                        assignee: runningMs.ownerPic || contract.pmOwner,
                        onClick: () =>
                          handleOpenHomeQuickLog(contract, runningMs.id),
                      })
                    }

                    if (!isPmRole && m.overdueCount > 0) {
                      const overdueInst = m.overdueInstallments[0]
                      tasks.push({
                        id: `${contract.id}-overdue`,
                        label: `Quá hạn thu ${overdueInst?.name.split(":")[0] || "Đợt TT"} (${formatCompactMoney(m.overdueAmount)})`,
                        statusLabel: "Quá hạn",
                        statusClass: "bg-red-50 text-red-700 border border-red-200/80 font-semibold",
                        assignee: contract.amOwner || user?.full_name || "AM",
                        onClick: () => setActiveScreen("billing-vat"),
                      })
                    }

                    if (!isPmRole && m.readyToCollectCount > 0) {
                      const readyInst = m.readyToCollectInstallments[0]
                      tasks.push({
                        id: `${contract.id}-bill`,
                        label: `Cần đòi ${readyInst?.name.split(":")[0] || "Đợt TT"} (${formatCompactMoney(m.readyToCollectAmount)})`,
                        statusLabel: "Cần đòi",
                        statusClass: "bg-amber-50 text-amber-800 border border-amber-200/70 font-semibold",
                        assignee: contract.amOwner || user?.full_name || "AM",
                        onClick: () => setActiveScreen("billing-vat"),
                      })
                    }

                    if (
                      contract.phase === "PRE_PROJECT" &&
                      !m.kickoffEval.isAllChecklistReady
                    ) {
                      tasks.push({
                        id: `${contract.id}-kickoff`,
                        label: `Hoàn tất danh mục khởi động (${m.kickoffEval.completedCount}/4 mục)`,
                        statusLabel: "Chuẩn bị",
                        statusClass: "bg-slate-100 text-slate-700",
                        assignee: contract.amOwner || user?.full_name || "AM",
                        onClick: () => openContractDetail(contract.id),
                      })
                    }

                    if (m.isOverLimit) {
                      tasks.push({
                        id: `${contract.id}-over`,
                        label: `Vượt trần tối đa (${m.surplusMandays} ngày)`,
                        statusLabel: "Vượt trần",
                        statusClass: "bg-red-50 text-red-700 border border-red-200/70",
                        assignee: contract.pmOwner,
                        onClick: () => openContractDetail(contract.id),
                      })
                    }

                    const projectManualTasks = manualTasks.filter(
                      (mt) => mt.contractId === contract.id
                    )

                    if (tasks.length === 0 && projectManualTasks.length === 0)
                      return null

                    return (
                      <React.Fragment key={contract.id}>
                        {/* Dòng Cha: Tên Dự án */}
                        <tr
                          onClick={() => openContractDetail(contract.id)}
                          className="bg-slate-100/85 hover:bg-blue-50/70 border-y border-slate-200/80 cursor-pointer transition-colors"
                        >
                          <td colSpan={3} className="py-2.5 px-3">
                            <div className="flex items-center gap-2">
                              <span className="rounded bg-white px-1.5 py-0.5 border border-slate-200 font-mono text-xs font-medium text-slate-600">
                                {contract.contractCode.split("/")[0]}
                              </span>
                              <span className="font-semibold text-slate-900">
                                {contract.projectName}
                              </span>
                            </div>
                          </td>
                        </tr>

                        {/* Các dòng Con: Hệ thống tự động quét */}
                        {tasks.map((t) => (
                          <tr
                            key={t.id}
                            onClick={t.onClick}
                            className="hover:bg-slate-50 cursor-pointer group"
                          >
                            <td className="py-3 pl-6 pr-3 text-slate-700 group-hover:text-slate-950">
                              {t.label}
                            </td>
                            <td className="py-3">
                              <span
                                className={cn(
                                  "inline-block rounded-md px-2.5 py-0.5 text-xs font-medium",
                                  t.statusClass
                                )}
                              >
                                {t.statusLabel}
                              </span>
                            </td>
                            <td className="py-3">
                              <div className="flex items-center gap-2 text-slate-700 truncate">
                                <PersonAvatar name={t.assignee} />
                                <span className="truncate text-[13px]">
                                  {t.assignee.split("(")[0].trim()}
                                </span>
                              </div>
                            </td>
                          </tr>
                        ))}

                        {/* Các dòng Con: Việc nhắc riêng do AM tự thêm */}
                        {projectManualTasks.map((mt) => (
                          <tr
                            key={mt.id}
                            className="hover:bg-slate-50 group"
                          >
                            <td className="py-3 pl-6 pr-3">
                              <div className="flex items-start gap-2.5">
                                <input
                                  type="checkbox"
                                  checked={mt.done}
                                  onChange={() => toggleManualTaskDone(mt.id)}
                                  className="mt-1 size-4 rounded border-slate-300 accent-slate-900 cursor-pointer"
                                />
                                <span
                                  onClick={() => toggleManualTaskDone(mt.id)}
                                  className={cn(
                                    "cursor-pointer",
                                    mt.done
                                      ? "line-through text-slate-400"
                                      : "text-slate-800"
                                  )}
                                >
                                  {mt.label}
                                </span>
                              </div>
                            </td>
                            <td className="py-3">
                              <span
                                className={cn(
                                  "inline-block rounded-md px-2.5 py-0.5 text-xs font-medium",
                                  mt.done
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-slate-100 text-slate-700"
                                )}
                              >
                                {mt.done ? "Đã xong" : "Tự nhắc"}
                              </span>
                            </td>
                            <td className="py-3">
                              <div className="flex items-center justify-between gap-2 text-slate-700">
                                <div className="flex items-center gap-2 truncate">
                                  <PersonAvatar name={mt.assignee} />
                                  <span className="truncate text-[13px]">
                                    {mt.assignee.split("(")[0].trim()}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeManualTask(mt.id)}
                                  className="opacity-0 group-hover:opacity-100 text-xs text-slate-400 hover:text-red-600 px-1"
                                  title="Xóa việc nhắc này"
                                >
                                  ✕
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </React.Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* KHỐI 2 (4 CỘT): SỔ THEO DÕI HỖ TRỢ 0Đ & PHỤ LỤC PHÁT SINH THEO TỪNG DỰ ÁN */}
          <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-6 flex flex-col overflow-hidden">
            <div className="-mx-6 -mt-6 mb-4 px-6 py-3.5 border-b border-[#0f234a] bg-gradient-to-r from-[#0f234a] via-[#163468] to-[#1d427d] text-white flex items-start justify-between gap-2 shrink-0">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Sổ Hỗ trợ 0đ &amp; Phụ lục phát sinh
                </h2>
                <p className="text-xs text-blue-100/90 mt-0.5">
                  Sao chép bằng chứng hỗ trợ 0đ riêng theo từng khách hàng để đòi tiền / ký phụ lục
                </p>
              </div>
              <span className="rounded-md bg-white/15 border border-white/25 px-2 py-1 text-xs font-semibold text-white shrink-0">
                {grandTotals.totalFreeSupportCount} lần 0đ ({grandTotals.totalFreeSupportRealMd} ngày)
              </span>
            </div>

            <div className="relative flex-1 min-h-[280px]">
              <div className="lg:absolute lg:inset-0 overflow-y-auto divide-y divide-slate-200 pr-1">
                {contracts
                  .filter((c) => c.changeRequests.length > 0)
                  .map((contract) => {
                    const freeCount = contract.changeRequests.filter(
                      (cr) =>
                        cr.crType === "FREE_SUPPORT" ||
                        cr.status === "APPROVED_FREE_GOODWILL"
                    ).length

                    return (
                      <div
                        key={contract.id}
                        className="py-3.5 first:pt-1 last:pb-1 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => openContractDetail(contract.id)}
                            className="text-left group"
                          >
                            <div className="text-xs font-mono text-slate-500">
                              {contract.contractCode.split("/")[0]} •{" "}
                              {contract.customerName}
                            </div>
                            <div className="text-sm font-semibold text-slate-900 group-hover:underline">
                              {contract.projectName}
                            </div>
                          </button>

                          {freeCount > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyProjectGoodwillEvidence(contract)
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800 shrink-0 transition-colors"
                              title="Sao chép văn bản bằng chứng hỗ trợ 0đ của riêng khách hàng này"
                            >
                              <IconCopy className="size-3.5 text-slate-600" />
                              <span>Sao chép 0đ ({freeCount})</span>
                            </button>
                          )}
                        </div>

                        <div className="divide-y divide-slate-200/70 border-t border-slate-200/70 pt-1">
                          {contract.changeRequests.map((cr) => {
                            const isFree =
                              cr.crType === "FREE_SUPPORT" ||
                              cr.status === "APPROVED_FREE_GOODWILL"

                            return (
                              <div
                                key={cr.id}
                                className="py-2 flex items-start justify-between gap-2 text-xs"
                              >
                                <div className="space-y-0.5 min-w-0">
                                  <div className="font-medium text-slate-800">
                                    {cr.title}
                                  </div>
                                  <div className="text-slate-500">
                                    {isFree
                                      ? `${cr.devMandays ?? cr.pmEstimatedMandays} MD hỗ trợ 0đ (1:1 • Cột riêng)`
                                      : `+${cr.pmEstimatedMandays} ngày • ${roleView === "PM" ? "Đã ẩn giá" : formatMoney(cr.quotedPriceVnd)}`}
                                  </div>
                                </div>

                                <span
                                  className={cn(
                                    "rounded px-2 py-0.5 text-[11px] font-medium shrink-0",
                                    isFree
                                      ? "bg-slate-200/80 text-slate-800"
                                      : cr.status === "APPROVED_UPSELL"
                                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200/70"
                                        : "bg-amber-50 text-amber-800 border border-amber-200/70"
                                  )}
                                >
                                  {isFree
                                    ? "Hỗ trợ 0đ"
                                    : cr.status === "APPROVED_UPSELL"
                                      ? "Đã ký PL"
                                      : "Chờ duyệt PL"}
                                </span>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })}
              </div>
            </div>
          </div>
        </div>

        {/* =====================================================================
            HÀNG DƯỚI: CÁC DỰ ÁN & MỐC BÀN GIAO ĐANG TRIỂN KHAI (TẬP TRUNG THEO DÕI HÀNG NGÀY)
           ===================================================================== */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 overflow-hidden">
          <div className="-mx-6 -mt-6 px-6 py-3.5 border-b border-[#0f234a] bg-gradient-to-r from-[#0f234a] via-[#163468] to-[#1d427d] text-white flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                Các Dự án &amp; Mốc bàn giao đang triển khai
              </h2>
              <p className="text-sm text-blue-100/90 mt-0.5">
                Tập trung vào các dự án đang chạy và các mốc chưa hoàn thành để AM theo dõi sát tiến độ hàng ngày
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-white/15 border border-white/20 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setOnlyRunningInHome(true)
                    setOnlyRiskContracts(false)
                  }}
                  className={cn(
                    "rounded-md px-3 py-1.5 font-medium transition-colors",
                    onlyRunningInHome && !onlyRiskContracts
                      ? "bg-white text-[#0f234a] shadow-xs font-semibold"
                      : "text-blue-100 hover:text-white"
                  )}
                >
                  Đang chạy thực tế (
                  {contracts.filter((c) => c.phase === "IN_PROJECT").length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOnlyRiskContracts(true)
                    setOnlyRunningInHome(false)
                  }}
                  className={cn(
                    "rounded-md px-3 py-1.5 font-medium transition-colors",
                    onlyRiskContracts
                      ? "bg-red-600 text-white shadow-xs font-semibold"
                      : "text-blue-100 hover:text-white"
                  )}
                >
                  Vượt Target / Nguy cơ ({grandTotals.bleedingContractCount})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOnlyRunningInHome(false)
                    setOnlyRiskContracts(false)
                  }}
                  className={cn(
                    "rounded-md px-3 py-1.5 font-medium transition-colors",
                    !onlyRunningInHome && !onlyRiskContracts
                      ? "bg-white text-[#0f234a] shadow-xs font-semibold"
                      : "text-blue-100 hover:text-white"
                  )}
                >
                  Tất cả ({contracts.length})
                </button>
              </div>

              <button
                type="button"
                onClick={() => setActiveScreen("contracts")}
                className="rounded-lg border border-white/80 bg-white hover:bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#0f234a] transition-colors"
              >
                Mở toàn bộ danh mục Dự án →
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-[13px] text-slate-500 border-b border-slate-200">
                  <th className="py-3 pl-2 font-medium w-[34%]">
                    Trạng thái / Dự án & Mốc bàn giao đang chạy
                  </th>
                  <th className="py-3 font-medium w-[18%]">
                    Khách hàng / Phụ trách
                  </th>
                  <th className="py-3 font-medium text-right w-[14%]">
                    Giá trị
                  </th>
                  <th className="py-3 font-medium text-right w-[22%]">
                    Tiến độ Ngày công (Thực tiêu / Trần)
                  </th>
                  <th className="py-3 pr-2 font-medium text-right w-[12%]">
                    Số dư Quỹ
                  </th>
                </tr>
              </thead>

              <tbody className="text-sm divide-y divide-slate-100">
                {displayedHomeContracts.map((contract) => {
                  const m = metricsById.get(contract.id) || calculateContractMetrics(contract)
                  const defaultExpanded = contract.phase === "IN_PROJECT"
                  const isExpanded =
                    expandedContracts[contract.id] ?? defaultExpanded
                  const visibleMilestones = onlyRunningInHome
                    ? contract.scopeItems.filter((ms) => {
                        const fm =
                          m.milestoneMetricsById[ms.id] ||
                          getMilestoneFourMetrics(ms, contract)
                        return !fm.isFinished || fm.isOverLimit
                      })
                    : contract.scopeItems
                  const hiddenFinishedCount =
                    contract.scopeItems.length - visibleMilestones.length

                  return (
                    <React.Fragment key={contract.id}>
                      {/* DÒNG CHA: HỢP ĐỒNG / DỰ ÁN */}
                      <tr className="hover:bg-slate-50/80 transition-colors group">
                        <td className="py-3.5 pl-2">
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => toggleExpand(contract.id, defaultExpanded)}
                              className="p-1 rounded hover:bg-slate-200 text-slate-500"
                              title="Bung/thu gọn các Mốc bàn giao"
                            >
                              {isExpanded ? (
                                <IconChevronDown className="size-4" />
                              ) : (
                                <IconChevronRight className="size-4" />
                              )}
                            </button>

                            <span
                              className={cn(
                                "rounded-md px-2.5 py-0.5 text-xs font-medium",
                                m.isOverLimit
                                  ? "bg-red-50 text-red-700 border border-red-200/70"
                                  : contract.phase === "CLOSED"
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200/70"
                                    : "bg-slate-100 text-slate-700"
                              )}
                            >
                              {m.isOverLimit
                                ? "Vượt trần"
                                : contract.phase === "CLOSED"
                                  ? "Hoàn thành"
                                  : "Đang chạy"}
                            </span>

                            <button
                              type="button"
                              onClick={() => openContractDetail(contract.id)}
                              className="font-semibold text-slate-900 hover:underline text-left"
                            >
                              {contract.projectName}
                            </button>

                            {onlyRunningInHome && hiddenFinishedCount > 0 && (
                              <span className="text-xs text-slate-500">
                                ({hiddenFinishedCount} mốc đã xong)
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 text-slate-600">
                          <div className="flex items-center gap-2">
                            <IconFolder className="size-4 text-slate-400 shrink-0" />
                            <span>
                              {contract.customerName}
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 text-right tabular-nums text-slate-700">
                          {roleView === "PM"
                            ? "Đã ẩn"
                            : formatMoney(m.totalContractValue)}
                        </td>

                        <td className="py-3.5 text-right">
                          <div className="inline-flex flex-col items-end gap-1">
                            <div className="flex items-center justify-end gap-2.5 tabular-nums">
                              <span className="font-semibold text-slate-900">
                                {m.effectiveRealMandays}
                                <span className="text-slate-500 font-normal">
                                  {" "}
                                  /{" "}
                                  {roleView === "PM"
                                    ? `${m.effectiveTargetMandays} ngày`
                                    : `${m.totalMaxMandays} ngày`}
                                </span>
                              </span>
                              <MandayBulletBar
                                realMd={m.effectiveRealMandays}
                                targetMd={m.effectiveTargetMandays}
                                limitMd={m.totalMaxMandays}
                              />
                              <span
                                className={cn(
                                  "w-9 text-right text-xs tabular-nums",
                                  m.isOverLimit
                                    ? "text-red-600 font-semibold"
                                    : "text-slate-600"
                                )}
                              >
                                {m.burnVsMaxPercent}%
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-500 tabular-nums">
                              Giao PM: {m.effectiveTargetMandays}d • Ước tính:{" "}
                              {m.effectiveEstimateMandays}d
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 pr-2 text-right tabular-nums">
                          <span
                            className={cn(
                              "inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-semibold",
                              m.surplusMandays < 0
                                ? "bg-red-50 text-red-700 border border-red-200/80"
                                : "bg-emerald-50/70 text-emerald-800 border border-emerald-200/70"
                            )}
                          >
                            {m.surplusMandays >= 0
                              ? `+${m.surplusMandays} ngày`
                              : `${m.surplusMandays} ngày`}
                          </span>
                        </td>
                      </tr>

                      {/* CÁC DÒNG CON THỤT LỀ: TỪNG MỐC BÀN GIAO ĐANG CHẠY */}
                      {isExpanded &&
                        visibleMilestones.map((ms) => {
                          const fm =
                            m.milestoneMetricsById[ms.id] ||
                            getMilestoneFourMetrics(ms, contract)
                          const burnPct =
                            fm.limitMandays > 0
                              ? Math.round(
                                (fm.realMandays / fm.limitMandays) * 100
                              )
                              : 0

                          return (
                            <tr
                              key={ms.id}
                              onClick={() => openContractDetail(contract.id)}
                              className="bg-slate-50/40 hover:bg-slate-100/60 cursor-pointer group/ms"
                            >
                              <td className="py-3 pl-11 pr-2">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="font-mono text-xs font-semibold text-slate-500">
                                      {ms.code}
                                    </span>
                                    <span className="text-slate-800 truncate group-hover/ms:underline">
                                      {ms.title}
                                    </span>
                                    {fm.isFinished && (
                                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200/70 px-2 py-0.5 text-xs font-medium text-emerald-700">
                                        <IconCheck className="size-3.5" />
                                        Hoàn thành
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    {!fm.isFinished &&
                                      contract.phase === "IN_PROJECT" && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation()
                                            handleOpenHomeQuickLog(contract, ms.id)
                                          }}
                                          className="inline-flex items-center gap-1 rounded-md bg-[#0f234a] hover:bg-[#163468] text-white px-2 py-0.5 text-[11px] font-semibold transition-colors"
                                          title={`Log ngày công nhanh cho ${ms.code}`}
                                        >
                                          <IconPlus className="size-3" />
                                          <span>Log MD</span>
                                        </button>
                                      )}
                                    <span className="opacity-0 group-hover/ms:opacity-100 text-xs font-medium text-slate-500">
                                      Mở dự án →
                                    </span>
                                  </div>
                                </div>
                              </td>

                              <td className="py-3 text-slate-600">
                                <div className="flex items-center gap-2">
                                  <PersonAvatar
                                    name={ms.ownerPic || contract.pmOwner}
                                  />
                                  <span className="truncate text-[13px]">
                                    {(ms.ownerPic || contract.pmOwner)
                                      .split("(")[0]
                                      .trim()}
                                  </span>
                                </div>
                              </td>

                              <td className="py-3 text-right tabular-nums text-slate-500">
                                {roleView === "PM"
                                  ? "—"
                                  : formatMoney(fm.limitValueVnd)}
                              </td>

                              <td className="py-3 text-right">
                                <div className="inline-flex flex-col items-end gap-0.5">
                                  <div className="flex items-center justify-end gap-2.5 tabular-nums text-slate-700">
                                    <span className="font-medium text-slate-900">
                                      {fm.realMandays}
                                      <span className="text-slate-500 font-normal">
                                        {" "}
                                        /{" "}
                                        {roleView === "PM"
                                          ? `${fm.targetMandays} ngày`
                                          : `${fm.limitMandays} ngày`}
                                      </span>
                                    </span>
                                    <MandayBulletBar
                                      realMd={fm.realMandays}
                                      targetMd={fm.targetMandays}
                                      limitMd={fm.limitMandays}
                                    />
                                    <span className="w-9 text-right text-xs tabular-nums">
                                      {burnPct}%
                                    </span>
                                  </div>
                                  <span className="text-[11px] text-slate-500 tabular-nums">
                                    Giao PM: {fm.targetMandays}d • Ước tính:{" "}
                                    {fm.estimateMandays}d
                                  </span>
                                </div>
                              </td>

                              <td
                                className={cn(
                                  "py-3 pr-2 text-right tabular-nums",
                                  fm.balanceVsLimitMandays < 0
                                    ? "text-red-600 font-semibold"
                                    : "text-slate-700"
                                )}
                              >
                                {fm.balanceVsLimitMandays >= 0
                                  ? `+${fm.balanceVsLimitMandays} ngày`
                                  : `${fm.balanceVsLimitMandays} ngày`}
                              </td>
                            </tr>
                          )
                        })}
                    </React.Fragment>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50/90 text-xs font-semibold text-slate-900">
                  <td className="py-3.5 pl-2" colSpan={2}>
                    TỔNG CỘNG DANH MỤC ({contracts.length} hợp đồng)
                  </td>
                  <td className="py-3.5 text-right tabular-nums">
                    {roleView === "PM"
                      ? "Đã ẩn"
                      : formatMoney(grandTotals.totalRevenue)}
                  </td>
                  <td className="py-3.5 text-right">
                    <div className="inline-flex items-center justify-end gap-2.5 tabular-nums">
                      <span>
                        {grandTotals.totalRealMd} /{" "}
                        {roleView === "PM"
                          ? `${grandTotals.totalTargetMd} ngày`
                          : `${grandTotals.totalLimitMd} ngày`}
                      </span>
                      <MandayBulletBar
                        realMd={grandTotals.totalRealMd}
                        targetMd={grandTotals.totalTargetMd}
                        limitMd={grandTotals.totalLimitMd}
                      />
                      <span className="w-9 text-right text-xs">
                        {grandTotals.burnPct}%
                      </span>
                    </div>
                  </td>
                  <td
                    className={cn(
                      "py-3.5 pr-2 text-right tabular-nums",
                      grandTotals.remainingMd < 0
                        ? "text-red-600"
                        : "text-emerald-700"
                    )}
                  >
                    {grandTotals.remainingMd >= 0
                      ? `+${grandTotals.remainingMd} ngày`
                      : `${grandTotals.remainingMd} ngày`}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
      {/* DIALOG 1-CLICK LOG MANDAY NGAY TẠI TRANG CHỦ */}
      <Dialog
        open={Boolean(quickLogTarget)}
        onOpenChange={(open) => !open && setQuickLogTarget(null)}
      >
        <DialogContent className="sm:max-w-md">
          {quickLogTarget && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base">
                  Log Ngày Công Nhanh — {quickLogTarget.scopeCode}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {quickLogTarget.contractCode} • {quickLogTarget.scopeTitle}
                  <br />
                  Hiện tiêu:{" "}
                  <strong className="text-slate-900">
                    {quickLogTarget.realMd} /{" "}
                    {roleView === "PM"
                      ? `${quickLogTarget.targetMd} ngày (Giao PM)`
                      : `${quickLogTarget.limitMd} ngày (Trần)`}
                  </strong>
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 py-2 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs text-slate-700">
                      Số ngày công tiêu thêm (+ngày) *
                    </Label>
                    <Input
                      type="number"
                      step="0.5"
                      min="0.25"
                      autoFocus
                      value={quickLogDeltaMd}
                      onChange={(e) => setQuickLogDeltaMd(e.target.value)}
                      className="h-9 text-sm font-semibold mt-1 tabular-nums"
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-slate-700">Ngày ghi nhận</Label>
                    <Input
                      type="date"
                      value={quickLogDate}
                      onChange={(e) => setQuickLogDate(e.target.value)}
                      className="h-9 text-sm mt-1"
                    />
                  </div>
                </div>
                <div>
                  <Label className="text-xs text-slate-700">
                    Ghi chú tiến độ / Vướng mắc
                  </Label>
                  <Input
                    value={quickLogNote}
                    onChange={(e) => setQuickLogNote(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void handleSubmitHomeQuickLog()
                    }}
                    placeholder="VD: Hoàn thiện tích hợp API và kiểm thử nội bộ..."
                    className="h-9 text-sm mt-1"
                  />
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setQuickLogTarget(null)}
                >
                  Hủy
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={logMandaysMutation.isPending}
                  onClick={() => void handleSubmitHomeQuickLog()}
                  className="bg-[#0f234a] hover:bg-[#163468] text-white"
                >
                  {logMandaysMutation.isPending
                    ? "Đang lưu..."
                    : `Lưu +${quickLogDeltaMd || 0} ngày`}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
