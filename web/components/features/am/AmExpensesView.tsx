"use client"

import * as React from "react"
import {
  IconCheck,
  IconDownload,
  IconEdit,
  IconPaperclip,
  IconPlus,
  IconSearch,
  IconUpload,
  IconX,
} from "@tabler/icons-react"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useQueryClient } from "@tanstack/react-query"
import { useAuth } from "@/components/providers/auth-provider"
import { useWorkspaceUi } from "@/components/providers/workspace-ui-provider"
import {
  usePatchApiV1AmExpensesIdStatus,
  usePostApiV1AmExpenses,
} from "@/lib/api/generated/am-expenses/am-expenses"
import { usePatchApiV1ContractsId } from "@/lib/api/generated/contracts/contracts"
import { usePostApiV1FilesUpload } from "@/lib/api/generated/files/files"
import { isUuidString } from "@/lib/api/contract-mapper"
import {
  useWorkspaceContracts,
  useWorkspaceRole,
} from "@/lib/hooks/use-workspace-data"
import {
  AmExpenseCategory,
  AmExpenseItem,
  calculateContractMetrics,
  ContractProject,
} from "@/lib/mock/am-types"
import { exportToCsv, ExportColumn } from "@/lib/utils/export-utils"
import { formatDateVi } from "@/lib/utils/format-date"
import { cn } from "@/lib/utils"

const CATEGORY_LABELS: Record<
  AmExpenseCategory,
  { label: string; badgeClass: string }
> = {
  TAXI: {
    label: "Taxi / Di chuyển",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
  },
  SHIP: {
    label: "Ship HĐ / Hóa đơn",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  SHIPPING: {
    label: "Ship HĐ / Hóa đơn",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  HOSPITALITY: {
    label: "Tiếp khách / Cafe UAT",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  CLIENT_MEETING: {
    label: "Tiếp khách / Họp KH",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  PRINTING: {
    label: "In ấn tài liệu / BBNT",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  OTHER: {
    label: "Chi phí khác",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
}

interface FlattenedExpenseRow {
  contract: ContractProject
  expense: AmExpenseItem
}

export function AmExpensesView() {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const { contracts, canQueryRealApi } = useWorkspaceContracts({
    includeDetails: true,
  })
  const { canConfirmAccountantOps: canApproveReimburse } = useWorkspaceRole()

  const createExpenseMutation = usePostApiV1AmExpenses()
  const updateExpenseStatusMutation = usePatchApiV1AmExpensesIdStatus()
  const updateContractMutation = usePatchApiV1ContractsId()
  const uploadReceiptMutation = usePostApiV1FilesUpload()
  const receiptInputRef = React.useRef<HTMLInputElement | null>(null)

  const { formatMoney, openContractDetail } = useWorkspaceUi()

  const [searchQuery, setSearchQuery] = React.useState("")
  const [projectFilter, setProjectFilter] = React.useState<string>("ALL")
  const [categoryFilter, setCategoryFilter] = React.useState<string>("ALL")

  // Modal Cập nhật Tiền công ty cấp tạm ứng trước cho AM
  const [editingAdvanceContract, setEditingAdvanceContract] =
    React.useState<ContractProject | null>(null)
  const [advanceDraftVnd, setAdvanceDraftVnd] = React.useState("")

  // Modal + Ghi khoản chi AM mới (Taxi, Ship, Tiếp khách...)
  const [addExpenseOpen, setAddExpenseOpen] = React.useState(false)
  const [expContractId, setExpContractId] = React.useState("")
  const effectiveExpContractId =
    expContractId && contracts.some((c) => c.id === expContractId)
      ? expContractId
      : contracts[0]?.id || ""
  const [expCategory, setExpCategory] =
    React.useState<AmExpenseCategory>("TAXI")
  const [expDate, setExpDate] = React.useState(
    new Date().toISOString().slice(0, 10)
  )
  const [expScopeItemId, setExpScopeItemId] = React.useState("GENERAL")
  const [expAmountVnd, setExpAmountVnd] = React.useState("180000")
  const [expDescription, setExpDescription] = React.useState("")
  const [expReceiptUrl, setExpReceiptUrl] = React.useState("")
  const [expReceiptName, setExpReceiptName] = React.useState("")

  const selectedExpContract = React.useMemo(
    () => contracts.find((c) => c.id === effectiveExpContractId) || null,
    [contracts, effectiveExpContractId]
  )

  const metricsById = React.useMemo(() => {
    const map = new Map<string, ReturnType<typeof calculateContractMetrics>>()
    contracts.forEach((c) => {
      map.set(c.id, calculateContractMetrics(c))
    })
    return map
  }, [contracts])

  const filteredContracts = React.useMemo(() => {
    return contracts.filter((c) => {
      if (projectFilter !== "ALL" && c.id !== projectFilter) return false
      if (searchQuery.trim() !== "") {
        const q = searchQuery.toLowerCase()
        return (
          c.projectName.toLowerCase().includes(q) ||
          c.contractCode.toLowerCase().includes(q) ||
          c.customerName.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [contracts, projectFilter, searchQuery])

  const allExpenseRows = React.useMemo<FlattenedExpenseRow[]>(() => {
    const list: FlattenedExpenseRow[] = []
    contracts.forEach((c) => {
      if (projectFilter !== "ALL" && c.id !== projectFilter) return
      ;(c.amExpenses || []).forEach((exp) => {
        if (categoryFilter !== "ALL" && exp.category !== categoryFilter) return
        if (searchQuery.trim() !== "") {
          const q = searchQuery.toLowerCase()
          const match =
            exp.description.toLowerCase().includes(q) ||
            c.projectName.toLowerCase().includes(q) ||
            c.contractCode.toLowerCase().includes(q) ||
            (exp.milestoneCode || "").toLowerCase().includes(q)
          if (!match) return
        }
        list.push({
          contract: c,
          expense: exp,
        })
      })
    })
    return list
  }, [contracts, projectFilter, categoryFilter, searchQuery])

  const handleSaveAdvance = async () => {
    if (!editingAdvanceContract) return
    const amt = Math.max(0, Math.round(Number(advanceDraftVnd) || 0))
    if (!canQueryRealApi || !isUuidString(editingAdvanceContract.id)) {
      toast.error("Mã hợp đồng không hợp lệ")
      return
    }
    try {
      await updateContractMutation.mutateAsync({
        id: editingAdvanceContract.id,
        data: { am_advance_amount: amt },
      })
      queryClient.invalidateQueries({ queryKey: ["/api/v1/contracts"] })
      queryClient.invalidateQueries({
        queryKey: [`/api/v1/contracts/${editingAdvanceContract.id}`],
      })
      toast.success(
        `Đã cập nhật hạn mức tạm ứng cho ${editingAdvanceContract.contractCode} thành ${formatMoney(amt)}!`
      )
      setEditingAdvanceContract(null)
    } catch (err) {
      const axiosErr = err as {
        response?: { data?: { errors?: Array<{ message?: string }> } }
      }
      toast.error(
        axiosErr?.response?.data?.errors?.[0]?.message ||
          "Không thể lưu hạn mức tạm ứng AM"
      )
    }
  }

  const handleUploadReceiptFile = async (file: File) => {
    if (!canQueryRealApi) return
    try {
      const res = await uploadReceiptMutation.mutateAsync({
        data: {
          file,
          contract_id: isUuidString(effectiveExpContractId)
            ? effectiveExpContractId
            : undefined,
          category: "INVOICE",
        },
      })
      const fileData = res?.data
      const url =
        fileData?.url ||
        (fileData?.file_id ? `/api/v1/files/${fileData.file_id}` : "")
      if (!url) {
        toast.error("Tải ảnh lên thành công nhưng thiếu đường dẫn lưu trữ")
        return
      }
      setExpReceiptUrl(url)
      setExpReceiptName(file.name)
      toast.success(`Đã tải biên lai "${file.name}"!`)
    } catch {
      toast.error("Không thể tải ảnh hóa đơn / biên lai (Ảnh/PDF ≤ 15MB)")
    }
  }

  const handleCreateExpense = async () => {
    if (!effectiveExpContractId) {
      toast.error("Vui lòng chọn Dự án phát sinh chi phí")
      return
    }
    if (!expDescription.trim()) {
      toast.error("Vui lòng nhập nội dung khoản chi (VD: Taxi đi họp UAT)")
      return
    }
    const amt = Math.max(1000, Number(expAmountVnd) || 0)

    if (!canQueryRealApi || !isUuidString(effectiveExpContractId)) {
      toast.error("Không tìm thấy mã hợp đồng hợp lệ")
      return
    }

    try {
      await createExpenseMutation.mutateAsync({
        data: {
          contract_id: effectiveExpContractId,
          scope_item_id:
            expScopeItemId !== "GENERAL" && isUuidString(expScopeItemId)
              ? expScopeItemId
              : null,
          expense_date: expDate,
          category: expCategory as never,
          description: expDescription.trim(),
          amount_vnd: amt,
          receipt_url: expReceiptUrl || null,
        },
      })
      queryClient.invalidateQueries({ queryKey: ["/api/v1/contracts"] })
      queryClient.invalidateQueries({
        queryKey: [`/api/v1/contracts/${effectiveExpContractId}`],
      })
      queryClient.invalidateQueries({ queryKey: ["/api/v1/am-expenses"] })
      toast.success("Đã ghi nhận khoản chi AM vào cơ sở dữ liệu!")
      setExpDescription("")
      setExpReceiptUrl("")
      setExpReceiptName("")
      setAddExpenseOpen(false)
    } catch {
      toast.error("Không thể lưu khoản chi AM lên máy chủ")
    }
  }

  const handleExportExpensesCsv = () => {
    if (allExpenseRows.length === 0) {
      toast.info("Không có khoản chi nào để xuất CSV")
      return
    }
    const rows = allExpenseRows.map(({ contract, expense }) => {
      const catInfo = CATEGORY_LABELS[expense.category] || CATEGORY_LABELS.OTHER
      return {
        status: expense.status === "REIMBURSED" ? "Đã hoàn ứng" : "Chờ KT quyết toán",
        date: formatDateVi(expense.date),
        contractCode: contract.contractCode,
        projectName: contract.projectName,
        milestoneCode: expense.milestoneCode || "Chung toàn dự án",
        category: catInfo.label,
        description: expense.description,
        createdBy: expense.createdBy || contract.amOwner || user?.full_name || "AM",
        amountVnd: expense.amountVnd,
        receiptUrl: expense.receiptUrl || "",
      }
    })
    const columns: ExportColumn[] = [
      { header: "STT", key: "stt" },
      { header: "Trạng thái", key: "status" },
      { header: "Ngày chi", key: "date" },
      { header: "Mã HĐ", key: "contractCode" },
      { header: "Tên Dự án", key: "projectName" },
      { header: "Mốc liên quan", key: "milestoneCode" },
      { header: "Hạng mục", key: "category" },
      { header: "Nội dung chi tiết", key: "description" },
      { header: "Người chi", key: "createdBy" },
      { header: "Số tiền (VNĐ)", key: "amountVnd" },
      { header: "Chứng từ đính kèm", key: "receiptUrl" },
    ]
    exportToCsv(rows, columns, "chi_phi_cong_tac_am", "SO CHI TIET CHI PHI CONG TAC AM")
    toast.success(`Đã xuất ${rows.length} khoản chi AM ra file Excel / CSV!`)
  }

  const handleToggleExpenseStatus = async (
    contractId: string,
    expenseId: string,
    currentlyReimbursed: boolean
  ) => {
    if (!canQueryRealApi || !isUuidString(expenseId)) {
      toast.error("Mã khoản chi không hợp lệ")
      return
    }
    try {
      await updateExpenseStatusMutation.mutateAsync({
        id: expenseId,
        data: {
          status: currentlyReimbursed ? "PENDING_REIMBURSE" : "REIMBURSED",
        },
      })
      queryClient.invalidateQueries({ queryKey: ["/api/v1/contracts"] })
      queryClient.invalidateQueries({
        queryKey: [`/api/v1/contracts/${contractId}`],
      })
      queryClient.invalidateQueries({ queryKey: ["/api/v1/am-expenses"] })
      toast.success(
        currentlyReimbursed
          ? "Đã chuyển khoản chi về trạng thái Chờ quyết toán"
          : "Đã xác nhận hoàn ứng khoản chi AM!"
      )
    } catch {
      toast.error("Không thể cập nhật trạng thái hoàn ứng")
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Quỹ Tạm Ứng & Chi Phí Công Tác AM
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Sổ Tạm Ứng & Chi Phí Công Tác AM (Taxi, Ship Hợp đồng/Hóa đơn, Tiếp khách) — Tách biệt 100% với Quỹ Ngày Công & Thưởng 50/50
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-64">
            <IconSearch className="size-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm khoản chi taxi, ship, dự án..."
              className="pl-9 h-9 text-sm bg-white border-slate-200"
            />
          </div>

          <Select value={projectFilter} onValueChange={setProjectFilter}>
            <SelectTrigger className="w-60 h-9 text-sm bg-white border-slate-200">
              <SelectValue placeholder="Tất cả Dự án" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">
                Tất cả Dự án ({contracts.length})
              </SelectItem>
              {contracts.map((c) => (
                <SelectItem key={c.id} value={c.id} className="text-sm">
                  {c.contractCode} — {c.projectName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-48 h-9 text-sm bg-white border-slate-200">
              <SelectValue placeholder="Mọi hạng mục" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Mọi hạng mục chi</SelectItem>
              <SelectItem value="TAXI">Taxi / Di chuyển</SelectItem>
              <SelectItem value="SHIP">Ship HĐ / Hóa đơn</SelectItem>
              <SelectItem value="HOSPITALITY">Tiếp khách / Cafe nghiệm thu</SelectItem>
              <SelectItem value="PRINTING">In ấn tài liệu</SelectItem>
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="outline"
            onClick={handleExportExpensesCsv}
            className="h-9 px-3.5 text-sm font-medium border-slate-200 bg-white text-slate-700 hover:bg-slate-50 gap-1.5 rounded-lg"
          >
            <IconDownload className="size-4" />
            <span className="hidden sm:inline">Xuất Excel / CSV</span>
          </Button>

          <Button
            onClick={() => setAddExpenseOpen(true)}
            className="h-9 px-4 text-sm font-medium bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5 rounded-lg"
          >
            <IconPlus className="size-4" />
            Ghi khoản chi AM
          </Button>
        </div>
      </div>

      {/* =================================================================== */}
      {/* TABLE 1: ĐỐI SOÁT QUỸ TẠM ỨNG AM THEO DỰ ÁN (3 CHỈ SỐ RÕ RÀNG)      */}
      {/* =================================================================== */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#0f234a] bg-gradient-to-r from-[#0f234a] via-[#163468] to-[#1d427d] text-white flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">
              1. Bảng Đối Soát Quỹ Tạm Ứng Công Tác AM Theo Dự Án
            </h2>
            <p className="text-xs text-blue-100/90 mt-1">
              Công thức đối soát Kế toán: (1) Tiền công ty cấp tạm ứng trước − (2) Tổng AM đã thực chi = (3) Số dư còn lại (hoặc Công ty cần hoàn ứng thêm cho AM)
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[13px] font-medium text-slate-500">
                <th className="py-3 pl-5 pr-3 font-medium">Mã HĐ</th>
                <th className="py-3 px-3 font-medium">Dự án</th>
                <th className="py-3 px-3 font-medium">Khách hàng</th>
                <th className="py-3 px-3 text-center font-medium">
                  Số khoản chi
                </th>
                <th className="py-3 px-3 text-right font-medium">
                  1. Tiền công ty cấp tạm ứng
                </th>
                <th className="py-3 px-3 text-right font-medium">
                  2. Tổng AM đã thực chi
                </th>
                <th className="py-3 px-3 text-right font-medium">
                  3. Số dư còn lại / Cần hoàn thêm
                </th>
                <th className="py-3 px-3 font-medium">Trạng thái đối soát</th>
                <th className="py-3 pl-3 pr-5 text-right font-medium sticky right-0 bg-white shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.12)]">
                  Cập nhật Tạm ứng
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredContracts.map((contract) => {
                const m = metricsById.get(contract.id) || calculateContractMetrics(contract)
                const isDeficit = m.amReimburseNeededVnd > 0

                return (
                  <tr
                    key={contract.id}
                    className="hover:bg-slate-50/90 transition-colors whitespace-nowrap group"
                  >
                    <td className="py-3.5 pl-5 pr-3 font-mono text-xs text-slate-500">
                      {contract.contractCode}
                    </td>
                    <td className="py-3.5 px-3 max-w-[210px]">
                      <button
                        type="button"
                        onClick={() => openContractDetail(contract.id)}
                        title={contract.projectName}
                        className="font-semibold text-slate-900 hover:underline truncate block max-w-full text-left"
                      >
                        {contract.projectName}
                      </button>
                    </td>
                    <td className="py-3.5 px-3 text-slate-600 max-w-[170px]">
                      <div className="truncate" title={contract.customerName}>
                        {contract.customerName}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-center tabular-nums text-slate-600">
                      {(contract.amExpenses || []).length}
                    </td>
                    <td className="py-3.5 px-3 text-right tabular-nums font-medium text-slate-900">
                      {formatMoney(m.amAdvanceVnd)}
                    </td>
                    <td className="py-3.5 px-3 text-right tabular-nums font-semibold text-slate-900">
                      {formatMoney(m.amTotalSpentVnd)}
                    </td>
                    <td
                      className={cn(
                        "py-3.5 px-3 text-right tabular-nums font-semibold",
                        isDeficit ? "text-red-600" : "text-slate-900"
                      )}
                    >
                      {isDeficit
                        ? `-${formatMoney(m.amReimburseNeededVnd)}`
                        : `+${formatMoney(m.amRemainingAdvanceVnd)}`}
                    </td>
                    <td className="py-3.5 px-3">
                      {isDeficit ? (
                        <span className="inline-flex items-center rounded-md bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700 border border-red-200/70">
                          Chi vượt tạm ứng • Cần hoàn thêm
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          Trong hạn mức tạm ứng
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 pl-3 pr-5 text-right sticky right-0 bg-white group-hover:bg-slate-50/90 shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.12)]">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={contract.phase === "CLOSED"}
                        className="h-8 px-2.5 text-xs border-slate-200 text-slate-700 gap-1"
                        onClick={() => {
                          setEditingAdvanceContract(contract)
                          setAdvanceDraftVnd(String(m.amAdvanceVnd))
                        }}
                      >
                        <IconEdit className="size-3.5" />
                        Cấp tạm ứng
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* =================================================================== */}
      {/* TABLE 2: SỔ CHI TIẾT CÁC KHOẢN CHI AM (TAXI, SHIP, TIẾP KHÁCH...)    */}
      {/* =================================================================== */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#0f234a] bg-gradient-to-r from-[#0f234a] via-[#163468] to-[#1d427d] text-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-semibold text-white">
              2. Sổ Chi Tiết Các Khoản Thực Chi Của AM (Taxi, Ship, Tiếp Khách...)
            </h2>
            <span className="rounded-md bg-white/15 border border-white/25 px-2.5 py-0.5 text-xs font-semibold text-white">
              {allExpenseRows.length} chứng từ
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setAddExpenseOpen(true)}
            className="h-8 text-xs bg-white text-[#0f234a] border-white/80 hover:bg-blue-50 font-semibold gap-1"
          >
            <IconPlus className="size-3.5" />
            Thêm khoản chi
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[13px] font-medium text-slate-500">
                <th className="py-3 pl-5 pr-3 font-medium">Trạng thái</th>
                <th className="py-3 px-3 font-medium">Ngày chi</th>
                <th className="py-3 px-3 font-medium">Dự án</th>
                <th className="py-3 px-3 font-medium">Mốc liên quan</th>
                <th className="py-3 px-3 font-medium">Hạng mục</th>
                <th className="py-3 px-3 font-medium">Nội dung &amp; Hóa đơn</th>
                <th className="py-3 px-3 font-medium">Người chi</th>
                <th className="py-3 px-3 text-right font-medium">
                  Số tiền (VNĐ)
                </th>
                <th className="py-3 pl-3 pr-5 text-right font-medium sticky right-0 bg-white shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.12)]">
                  Đối soát KT
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 text-sm">
              {allExpenseRows.map(({ contract, expense }) => {
                const catInfo =
                  CATEGORY_LABELS[expense.category] || CATEGORY_LABELS.OTHER
                const isReimbursed = expense.status === "REIMBURSED"

                return (
                  <tr
                    key={`${contract.id}-${expense.id}`}
                    className="hover:bg-slate-50/90 transition-colors whitespace-nowrap group"
                  >
                    <td className="py-3.5 pl-5 pr-3">
                      {isReimbursed ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200/70">
                          <IconCheck className="size-3.5" />
                          Đã hoàn ứng
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          Chờ KT quyết toán
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-3 tabular-nums text-slate-600">
                      {formatDateVi(expense.date)}
                    </td>
                    <td className="py-3.5 px-3 font-mono text-xs text-slate-500">
                      {contract.contractCode}
                    </td>
                    <td className="py-3.5 px-3 font-mono text-xs font-semibold text-slate-700">
                      {expense.milestoneCode || "Chung"}
                    </td>
                    <td className="py-3.5 px-3">
                      <span className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        {catInfo.label}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 font-medium text-slate-900 max-w-[240px]">
                      <div className="flex items-center gap-2 max-w-full">
                        <span className="truncate" title={expense.description}>
                          {expense.description}
                        </span>
                        {expense.receiptUrl && (
                          <a
                            href={expense.receiptUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 rounded bg-blue-50 border border-blue-200 px-1.5 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 shrink-0"
                            title="Xem ảnh hóa đơn / biên lai đính kèm"
                          >
                            <IconPaperclip className="size-3" />
                            <span>Hóa đơn</span>
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-slate-600">
                      {expense.createdBy || contract.amOwner || user?.full_name || "AM"}
                    </td>
                    <td className="py-3.5 px-3 text-right tabular-nums font-semibold text-slate-900">
                      {formatMoney(expense.amountVnd)}
                    </td>
                    <td className="py-3.5 pl-3 pr-5 text-right sticky right-0 bg-white group-hover:bg-slate-50/90 shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.12)]">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!canApproveReimburse}
                        title={
                          canApproveReimburse
                            ? "Xác nhận hoàn ứng chi phí AM"
                            : "Chỉ Kế toán / AM / BOD / Admin được duyệt hoàn ứng"
                        }
                        onClick={() =>
                          handleToggleExpenseStatus(
                            contract.id,
                            expense.id,
                            isReimbursed
                          )
                        }
                        className="h-8 px-2.5 text-xs border-slate-200"
                      >
                        {isReimbursed ? "Hoàn tác" : "✓ Đã hoàn ứng"}
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* =================================================================== */}
      {/* DIALOG 1: CẬP NHẬT TIỀN CÔNG TY CẤP TẠM ỨNG TRƯỚC CHO AM            */}
      {/* =================================================================== */}
      <Dialog
        open={!!editingAdvanceContract}
        onOpenChange={(o) => !o && setEditingAdvanceContract(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">
              Cập Nhật Tiền Công Ty Cấp Tạm Ứng Trước Cho AM (
              {editingAdvanceContract?.contractCode})
            </DialogTitle>
            <DialogDescription className="text-xs">
              Nhập tổng số tiền mặt / chuyển khoản công ty đã cấp tạm ứng cho{" "}
              {editingAdvanceContract?.amOwner || "AM"} để chi tiêu công tác trong dự án này.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2 text-xs">
            <Label className="text-xs">
              Số tiền công ty đã cấp tạm ứng (VNĐ)
            </Label>
            <Input
              type="number"
              min={0}
              step={100000}
              value={advanceDraftVnd}
              onChange={(e) => setAdvanceDraftVnd(e.target.value)}
              className="h-8 text-xs font-mono"
            />
            <div className="text-[11px] text-slate-500 tabular-nums">
              = {formatMoney(Math.max(0, Number(advanceDraftVnd) || 0))}
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditingAdvanceContract(null)}
            >
              Hủy
            </Button>
            <Button
              size="sm"
              disabled={updateContractMutation.isPending}
              onClick={() => void handleSaveAdvance()}
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              {updateContractMutation.isPending
                ? "Đang lưu..."
                : "Lưu hạn mức tạm ứng"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* =================================================================== */}
      {/* DIALOG 2: + GHI KHOẢN CHI CÔNG TÁC AM MỚI                           */}
      {/* =================================================================== */}
      <Dialog open={addExpenseOpen} onOpenChange={setAddExpenseOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">
              Ghi Khoản Chi Công Tác AM (Taxi, Ship, Tiếp Khách...)
            </DialogTitle>
            <DialogDescription className="text-xs">
              Khoản chi này được trừ vào Sổ Tạm Ứng AM của dự án, không ảnh hưởng tới Quỹ Credit Mandays của đội Dev.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div>
              <Label className="text-xs">Thuộc Dự án</Label>
              <Select
                value={effectiveExpContractId}
                onValueChange={(v) => {
                  setExpContractId(v)
                  setExpScopeItemId("GENERAL")
                }}
              >
                <SelectTrigger className="h-8 text-xs mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {contracts.map((c) => (
                    <SelectItem key={c.id} value={c.id} className="text-xs">
                      {c.contractCode} — {c.projectName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Hạng mục chi</Label>
                <Select
                  value={expCategory}
                  onValueChange={(v) => setExpCategory(v as AmExpenseCategory)}
                >
                  <SelectTrigger className="h-8 text-xs mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TAXI">Taxi / Di chuyển</SelectItem>
                    <SelectItem value="SHIP">Ship HĐ / Hóa đơn</SelectItem>
                    <SelectItem value="HOSPITALITY">
                      Tiếp khách / Cafe UAT
                    </SelectItem>
                    <SelectItem value="PRINTING">In ấn tài liệu</SelectItem>
                    <SelectItem value="OTHER">Chi phí khác</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Ngày chi</Label>
                <Input
                  type="date"
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="h-8 text-xs mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Mốc liên quan</Label>
                <Select value={expScopeItemId} onValueChange={setExpScopeItemId}>
                  <SelectTrigger className="h-8 text-xs mt-1">
                    <SelectValue placeholder="Chọn Mốc của dự án" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="GENERAL" className="text-xs">
                      Chi phí chung toàn dự án
                    </SelectItem>
                    {(selectedExpContract?.scopeItems || []).map((s) => (
                      <SelectItem key={s.id} value={s.id} className="text-xs">
                        {s.code} — {s.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Số tiền thực chi (VNĐ) *</Label>
                <Input
                  type="number"
                  value={expAmountVnd}
                  onChange={(e) => setExpAmountVnd(e.target.value)}
                  className="h-8 text-xs font-mono mt-1"
                />
              </div>
            </div>

            <div>
              <Label className="text-xs">Nội dung chi tiết *</Label>
              <Input
                value={expDescription}
                onChange={(e) => setExpDescription(e.target.value)}
                placeholder="VD: GrabCar đi họp nghiệm thu Mốc M1 tại văn phòng khách hàng..."
                className="h-8 text-xs mt-1"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Ảnh hóa đơn / Biên lai đính kèm</Label>
              <input
                ref={receiptInputRef}
                type="file"
                accept="image/*,.pdf"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void handleUploadReceiptFile(f)
                  e.target.value = ""
                }}
              />
              {expReceiptUrl ? (
                <div className="flex items-center justify-between gap-2 rounded-md border border-blue-200 bg-blue-50/60 px-2.5 py-1.5 text-xs">
                  <a
                    href={expReceiptUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-blue-800 font-medium hover:underline truncate"
                  >
                    <IconPaperclip className="size-3.5 shrink-0" />
                    <span className="truncate">
                      {expReceiptName || "Hóa đơn đã tải lên"}
                    </span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setExpReceiptUrl("")
                      setExpReceiptName("")
                    }}
                    className="text-slate-400 hover:text-rose-600 shrink-0"
                    title="Gỡ ảnh biên lai"
                  >
                    <IconX className="size-3.5" />
                  </button>
                </div>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={uploadReceiptMutation.isPending}
                  onClick={() => receiptInputRef.current?.click()}
                  className="h-8 text-xs w-full border-dashed border-slate-300 text-slate-700 hover:bg-slate-50 gap-1.5"
                >
                  <IconUpload className="size-3.5" />
                  <span>
                    {uploadReceiptMutation.isPending
                      ? "Đang tải ảnh hóa đơn..."
                      : "Tải ảnh hóa đơn / biên lai (PNG, JPG, PDF)"}
                  </span>
                </Button>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAddExpenseOpen(false)}
            >
              Hủy
            </Button>
            <Button
              size="sm"
              onClick={handleCreateExpense}
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              Lưu khoản chi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
