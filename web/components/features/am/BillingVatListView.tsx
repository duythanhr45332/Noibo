"use client"

import * as React from "react"
import {
  IconCheck,
  IconCopy,
  IconDownload,
  IconFileText,
  IconPlus,
  IconSearch,
  IconUpload,
} from "@tabler/icons-react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  usePatchApiV1InstallmentsIdPay,
  usePatchApiV1InstallmentsIdVat,
} from "@/lib/api/generated/installments/installments"
import { usePostApiV1FilesUpload } from "@/lib/api/generated/files/files"
import { usePostApiV1ScopeItemsIdDisburseBonus } from "@/lib/api/generated/scope-items/scope-items"
import { usePostApiV1ContractsIdInstallments } from "@/lib/api/am-tasks"
import { isUuidString } from "@/lib/api/contract-mapper"
import {
  useWorkspaceContracts,
  useWorkspaceRole,
} from "@/lib/hooks/use-workspace-data"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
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
import { useWorkspaceUi } from "@/components/providers/workspace-ui-provider"
import { useWorkspaceCustomerOptions } from "@/lib/hooks/use-workspace-data"
import { PersonAvatar } from "@/components/features/am/ProductiveHomeDashboard"
import {
  buildMilestoneMetricsContext,
  classifyInstallmentCollectionStatus,
  ContractProject,
  getMilestoneFourMetrics,
  getTodayLocalDateStr,
  InstallmentCollectionCategory,
  PaymentInstallment,
  ScopeItem,
} from "@/lib/mock/am-types"
import { exportToCsv, ExportColumn } from "@/lib/utils/export-utils"
import { formatDateVi } from "@/lib/utils/format-date"
import { cn } from "@/lib/utils"

interface FlattenedInstallmentRow {
  contract: ContractProject
  installment: PaymentInstallment
  linkedMilestonesLabel: string
  allLinkedMilestonesFinished: boolean
  collectionStatus: InstallmentCollectionCategory
}

interface FlattenedBonusRow {
  contract: ContractProject
  scopeItem: ScopeItem
  four: ReturnType<typeof getMilestoneFourMetrics>
}

export function BillingVatListView() {
  const queryClient = useQueryClient()
  const uploadVatFileMutation = usePostApiV1FilesUpload()
  const disburseBonusMutation = usePostApiV1ScopeItemsIdDisburseBonus()
  const payInstallmentMutation = usePatchApiV1InstallmentsIdPay()
  const updateVatMutation = usePatchApiV1InstallmentsIdVat()
  const createInstallmentMutation = usePostApiV1ContractsIdInstallments()

  const { contracts, canQueryRealApi } = useWorkspaceContracts({
    includeDetails: true,
  })
  const { customerOptions: customers } = useWorkspaceCustomerOptions()
  const { isPmRole, canConfirmAccountantOps } = useWorkspaceRole()
  const roleView = isPmRole ? "PM" : "AM"

  const { formatMoney, openContractDetail } = useWorkspaceUi()

  const invalidateBillingQueries = React.useCallback(
    (contractId: string) => {
      queryClient.invalidateQueries({ queryKey: ["/api/v1/contracts"] })
      queryClient.invalidateQueries({ queryKey: [`/api/v1/contracts/${contractId}`] })
      queryClient.invalidateQueries({ queryKey: ["/api/v1/installments/queue"] })
    },
    [queryClient]
  )

  const [disbursingRow, setDisbursingRow] =
    React.useState<FlattenedBonusRow | null>(null)
  const [disburseNoteDraft, setDisburseNoteDraft] = React.useState("")

  const [searchQuery, setSearchQuery] = React.useState("")
  const [projectFilter, setProjectFilter] = React.useState<string>("ALL")
  const [paymentFilter, setPaymentFilter] = React.useState<string>("ALL")
  const [vatFilter, setVatFilter] = React.useState<string>("ALL")

  // Modal Xuất Hóa đơn VAT
  const vatFileInputRef = React.useRef<HTMLInputElement | null>(null)
  const [issuingRow, setIssuingRow] =
    React.useState<FlattenedInstallmentRow | null>(null)
  const [vatNumberDraft, setVatNumberDraft] = React.useState("")
  const [vatUrlDraft, setVatUrlDraft] = React.useState("")

  // Modal Phiếu Giao Việc Kế Toán Ngoài (1-Click Copy Brief)
  const [briefRow, setBriefRow] =
    React.useState<FlattenedInstallmentRow | null>(null)

  // Modal + Thêm Đợt thanh toán (Hỗ trợ gộp N-1 Mốc: M1 + M2 -> Đợt 1)
  const [addTrancheOpen, setAddTrancheOpen] = React.useState(false)
  const [trancheContractId, setTrancheContractId] = React.useState("")
  const effectiveTrancheContractId =
    trancheContractId && contracts.some((c) => c.id === trancheContractId)
      ? trancheContractId
      : contracts[0]?.id || ""
  const [trancheName, setTrancheName] = React.useState("")
  const [tranchePct, setTranchePct] = React.useState("30")
  const [trancheAmount, setTrancheAmount] = React.useState("90000000")
  const [trancheDueDate, setTrancheDueDate] = React.useState("2026-12-20")
  const [selectedMilestoneIds, setSelectedMilestoneIds] = React.useState<
    string[]
  >([])

  const allInstallmentRows = React.useMemo<FlattenedInstallmentRow[]>(() => {
    const list: FlattenedInstallmentRow[] = []
    contracts.forEach((c) => {
      c.installments.forEach((inst) => {
        const ids =
          inst.linkedMilestoneIds && inst.linkedMilestoneIds.length > 0
            ? inst.linkedMilestoneIds
            : inst.linkedMilestoneId
            ? [inst.linkedMilestoneId]
            : []

        const linkedScopes = c.scopeItems.filter((s) => ids.includes(s.id))
        const codes = linkedScopes.map((s, idx) => s.code || `M${idx + 1}`)
        const linkedMilestonesLabel =
          codes.length > 1
            ? `Gộp ${codes.join(" + ")} (${inst.triggerMilestoneName})`
            : codes.length === 1
            ? `${codes[0]} — ${inst.triggerMilestoneName}`
            : inst.triggerMilestoneName

        const allLinkedMilestonesFinished =
          linkedScopes.length > 0 &&
          linkedScopes.every(
            (s) => s.isAccepted || s.status === "COMPLETED"
          )

        const collectionStatus = classifyInstallmentCollectionStatus(
          inst,
          allLinkedMilestonesFinished,
          getTodayLocalDateStr()
        )

        list.push({
          contract: c,
          installment: inst,
          linkedMilestonesLabel,
          allLinkedMilestonesFinished,
          collectionStatus,
        })
      })
    })
    return list
  }, [contracts])

  const baseFilteredInstallmentRows = React.useMemo(() => {
    return allInstallmentRows.filter((row) => {
      const { contract, installment } = row
      if (projectFilter !== "ALL" && contract.id !== projectFilter) return false

      const hasFullVat =
        installment.vatInvoiceStatus === "ISSUED" &&
        Boolean(installment.vatInvoiceNumber?.trim())
      if (vatFilter === "ISSUED" && !hasFullVat) return false
      if (vatFilter === "MISSING" && hasFullVat) return false

      if (searchQuery.trim() !== "") {
        const q = searchQuery.toLowerCase()
        return (
          installment.name.toLowerCase().includes(q) ||
          contract.projectName.toLowerCase().includes(q) ||
          contract.contractCode.toLowerCase().includes(q) ||
          contract.customerName.toLowerCase().includes(q) ||
          row.linkedMilestonesLabel.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [allInstallmentRows, projectFilter, vatFilter, searchQuery])

  const filteredInstallmentRows = React.useMemo(() => {
    if (paymentFilter === "ALL") return baseFilteredInstallmentRows
    return baseFilteredInstallmentRows.filter(
      (row) => row.collectionStatus === paymentFilter
    )
  }, [baseFilteredInstallmentRows, paymentFilter])

  const bonusRows = React.useMemo<FlattenedBonusRow[]>(() => {
    const list: FlattenedBonusRow[] = []
    contracts.forEach((c) => {
      if (projectFilter !== "ALL" && c.id !== projectFilter) return
      const ctx = buildMilestoneMetricsContext(c)
      c.scopeItems.forEach((item) => {
        const four = getMilestoneFourMetrics(item, c, ctx)
        if (searchQuery.trim() !== "") {
          const q = searchQuery.toLowerCase()
          const match =
            c.projectName.toLowerCase().includes(q) ||
            c.contractCode.toLowerCase().includes(q) ||
            item.title.toLowerCase().includes(q) ||
            (item.code || "").toLowerCase().includes(q) ||
            (item.ownerPic || c.pmOwner).toLowerCase().includes(q)
          if (!match) return
        }
        list.push({
          contract: c,
          scopeItem: item,
          four,
        })
      })
    })
    return list
  }, [contracts, projectFilter, searchQuery])

  // Summary cho Bảng 1 (Payment Tranches & VAT — tách rõ 2 loại: Quá hạn và Cần đòi)
  const trancheSummary = React.useMemo(() => {
    let totalAmount = 0
    let paidAmount = 0
    let overdueAmount = 0
    let overdueCount = 0
    let readyToCollectAmount = 0
    let readyToCollectCount = 0
    let issuedVatCount = 0

    baseFilteredInstallmentRows.forEach(({ installment, collectionStatus }) => {
      totalAmount += installment.amount
      if (collectionStatus === "PAID") {
        paidAmount += installment.amount
      } else if (collectionStatus === "OVERDUE") {
        overdueAmount += installment.amount
        overdueCount++
      } else if (collectionStatus === "READY_TO_COLLECT") {
        readyToCollectAmount += installment.amount
        readyToCollectCount++
      }
      if (installment.vatInvoiceStatus === "ISSUED") {
        issuedVatCount++
      }
    })

    return {
      totalAmount,
      paidAmount,
      overdueAmount,
      overdueCount,
      readyToCollectAmount,
      readyToCollectCount,
      issuedVatCount,
    }
  }, [baseFilteredInstallmentRows])

  // Summary cho Bảng 2 (50/50 Rolling Bonus & Risk Pool — chỉ tính theo số ngày)
  const bonusSummary = React.useMemo(() => {
    let totalLimitMd = 0
    let totalRealMd = 0
    let totalRiskReserveMd = 0
    let totalUnlockedBonusMd = 0
    let totalDisbursedBonusMd = 0
    let totalPendingBonusMd = 0

    bonusRows.forEach(({ four }) => {
      totalLimitMd += four.limitMandays
      totalRealMd += four.realMandays
      if (four.isFinished && four.surplusMandays > 0) {
        totalRiskReserveMd += four.riskReserve50Md
      } else if (four.surplusMandays < 0) {
        totalRiskReserveMd += four.surplusMandays
      }
      if (four.bonusUnlockStatus === "DISBURSED") {
        totalDisbursedBonusMd += four.bonusSplit50Md
      } else if (four.bonusUnlockStatus === "UNLOCKED") {
        totalUnlockedBonusMd += four.bonusSplit50Md
      } else if (four.bonusUnlockStatus === "PENDING_PAYMENT") {
        totalPendingBonusMd += four.bonusSplit50Md
      }
    })

    return {
      totalLimitMd: Number(totalLimitMd.toFixed(2)),
      totalRealMd: Number(totalRealMd.toFixed(2)),
      totalRiskReserveMd: Number(totalRiskReserveMd.toFixed(2)),
      totalUnlockedBonusMd: Number(totalUnlockedBonusMd.toFixed(2)),
      totalDisbursedBonusMd: Number(totalDisbursedBonusMd.toFixed(2)),
      totalPendingBonusMd: Number(totalPendingBonusMd.toFixed(2)),
    }
  }, [bonusRows])

  const handleConfirmDisburseBonus = async () => {
    if (!disbursingRow) return
    const { contract, scopeItem } = disbursingRow
    if (!canQueryRealApi || !isUuidString(scopeItem.id)) {
      toast.error("Mã Mốc bàn giao không hợp lệ")
      return
    }
    try {
      await disburseBonusMutation.mutateAsync({
        id: scopeItem.id,
        data: {
          note:
            disburseNoteDraft.trim() ||
            `Đã thực chi thưởng 50% mốc ${scopeItem.code}`,
        },
      })
      queryClient.invalidateQueries({ queryKey: ["/api/v1/contracts"] })
      queryClient.invalidateQueries({
        queryKey: [`/api/v1/contracts/${contract.id}`],
      })
      toast.success(`Đã xác nhận thực chi thưởng 50% cho ${scopeItem.code}!`)
      setDisbursingRow(null)
      setDisburseNoteDraft("")
    } catch (err) {
      const axiosErr = err as {
        response?: { data?: { errors?: Array<{ message?: string }> } }
      }
      toast.error(
        axiosErr?.response?.data?.errors?.[0]?.message ||
          "Không thể xác nhận thực chi thưởng"
      )
    }
  }

  const handleOpenVatModal = (row: FlattenedInstallmentRow) => {
    const num = row.installment.vatInvoiceNumber || "0001688"
    setIssuingRow(row)
    setVatNumberDraft(num)
    setVatUrlDraft(
      row.installment.vatInvoiceFileUrl || `Hoa-don-VAT-${num}.pdf`
    )
  }

  const handleMarkPaid = async (row: FlattenedInstallmentRow) => {
    const { contract, installment } = row
    if (!canQueryRealApi || !isUuidString(installment.id)) {
      toast.error("Mã Đợt thanh toán không hợp lệ")
      return
    }
    try {
      const res = await payInstallmentMutation.mutateAsync({ id: installment.id })
      invalidateBillingQueries(contract.id)
      const autoKickedOff = Boolean(
        (res as { data?: { auto_kicked_off?: boolean } } | undefined)?.data
          ?.auto_kicked_off
      )
      if (autoKickedOff) {
        toast.success(
          `Đã xác nhận thu tiền "${installment.name}" và tự động chuyển dự án sang Đang triển khai (IN_PROJECT)!`
        )
      } else {
        toast.success(`Đã xác nhận thu tiền "${installment.name}"!`)
      }
    } catch (err) {
      const axiosErr = err as {
        response?: { data?: { errors?: Array<{ message?: string }> } }
      }
      toast.error(
        axiosErr?.response?.data?.errors?.[0]?.message ||
          "Không thể xác nhận Đã thu tiền"
      )
    }
  }

  const handleConfirmVatModal = async () => {
    if (!issuingRow) return
    if (!vatNumberDraft.trim() || !vatUrlDraft.trim()) {
      toast.error("Bắt buộc nhập Số hóa đơn VAT và File PDF!")
      return
    }
    const { contract, installment } = issuingRow
    if (!canQueryRealApi || !isUuidString(installment.id)) {
      toast.error("Mã Đợt thanh toán không hợp lệ")
      return
    }
    try {
      await updateVatMutation.mutateAsync({
        id: installment.id,
        data: {
          vat_invoice_status: "ISSUED",
          vat_invoice_number: vatNumberDraft.trim(),
          vat_invoice_file_url: vatUrlDraft.trim(),
        },
      })
      invalidateBillingQueries(contract.id)
      toast.success(`Đã lưu Hóa đơn VAT #${vatNumberDraft.trim()}!`)
      setIssuingRow(null)
    } catch (err) {
      const axiosErr = err as {
        response?: { data?: { errors?: Array<{ message?: string }> } }
      }
      toast.error(
        axiosErr?.response?.data?.errors?.[0]?.message ||
          "Không thể cập nhật Hóa đơn VAT"
      )
    }
  }

  const handleCreateInstallment = async () => {
    if (
      !effectiveTrancheContractId ||
      !isUuidString(effectiveTrancheContractId)
    ) {
      toast.error("Vui lòng chọn Hợp đồng / Dự án hợp lệ")
      return
    }
    if (!trancheName.trim()) {
      toast.error("Vui lòng nhập Tên đợt thanh toán")
      return
    }
    const amt = Math.round(Number(trancheAmount) || 0)
    if (amt < 1000) {
      toast.error("Số tiền đợt thanh toán phải tối thiểu 1.000 VNĐ")
      return
    }
    if (!canQueryRealApi) {
      toast.error("Vui lòng đăng nhập để lưu đợt thanh toán")
      return
    }

    try {
      await createInstallmentMutation.mutateAsync({
        id: effectiveTrancheContractId,
        data: {
          label: trancheName.trim(),
          percentage: Math.max(0, Math.min(100, Number(tranchePct) || 0)),
          amount_total: amt,
          due_date: trancheDueDate || null,
          trigger_type: "MILESTONE",
          linked_milestone_ids: selectedMilestoneIds.filter((id) =>
            isUuidString(id)
          ),
        },
      })
      invalidateBillingQueries(effectiveTrancheContractId)
      toast.success(
        `Đã lưu đợt thanh toán "${trancheName.trim()}" vào cơ sở dữ liệu!`
      )
      setAddTrancheOpen(false)
      setTrancheName("")
      setSelectedMilestoneIds([])
    } catch (err) {
      const axiosErr = err as {
        response?: { data?: { errors?: Array<{ message?: string }> } }
      }
      toast.error(
        axiosErr?.response?.data?.errors?.[0]?.message ||
          "Không thể lưu đợt thanh toán mới lên máy chủ"
      )
    }
  }

  const selectedContractForNewTranche = React.useMemo(
    () =>
      contracts.find((c) => c.id === effectiveTrancheContractId) || contracts[0],
    [contracts, effectiveTrancheContractId]
  )

  const handleExportBillingCsv = () => {
    if (filteredInstallmentRows.length === 0) {
      toast.info("Không có đợt thanh toán nào để xuất CSV")
      return
    }
    const rows = filteredInstallmentRows.map((row) => ({
      contractCode: row.contract.contractCode,
      projectName: row.contract.projectName,
      customerName: row.contract.customerName,
      installmentName: row.installment.name,
      percentage: `${row.installment.percentage}%`,
      linkedMilestones: row.linkedMilestonesLabel,
      dueDate: formatDateVi(row.installment.dueDate),
      amount: row.installment.amount,
      paymentStatus:
        row.collectionStatus === "PAID"
          ? "Đã thu tiền"
          : row.collectionStatus === "OVERDUE"
            ? "Quá hạn"
            : row.collectionStatus === "READY_TO_COLLECT"
              ? "Cần đòi"
              : "Chờ nghiệm thu",
      paidDate: formatDateVi(row.installment.paidDate),
      vatStatus:
        row.installment.vatInvoiceStatus === "ISSUED"
          ? "Đã xuất VAT"
          : row.installment.vatInvoiceStatus === "SENT_TO_ACCOUNTANT"
            ? "Đã gửi KT"
            : "Chưa xuất VAT",
      vatInvoiceNumber: row.installment.vatInvoiceNumber || "",
    }))
    const columns: ExportColumn[] = [
      { header: "STT", key: "stt" },
      { header: "Mã HĐ", key: "contractCode" },
      { header: "Tên Dự án", key: "projectName" },
      { header: "Khách hàng", key: "customerName" },
      { header: "Đợt thanh toán", key: "installmentName" },
      { header: "Tỷ lệ", key: "percentage" },
      { header: "Mốc kích hoạt", key: "linkedMilestones" },
      { header: "Hạn thanh toán", key: "dueDate" },
      ...(roleView !== "PM" ? [{ header: "Số tiền (VNĐ)", key: "amount" }] : []),
      { header: "Trạng thái thu", key: "paymentStatus" },
      { header: "Ngày thực thu", key: "paidDate" },
      { header: "Trạng thái VAT", key: "vatStatus" },
      { header: "Số hóa đơn VAT", key: "vatInvoiceNumber" },
    ]
    exportToCsv(rows, columns, "lich_thu_tien_vat", "LICH THU TIEN THEO MOC & HOA DON VAT")
    toast.success(`Đã xuất ${rows.length} đợt thanh toán ra file Excel / CSV!`)
  }

  return (
    <div className="space-y-6">
      {/* Header & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Tài chính, Hóa đơn VAT & Quỹ thưởng 50/50
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Thu tiền theo Mốc bàn giao (1–1 / N–1), Xuất hóa đơn VAT & Mở khóa Quỹ thưởng 50/50 (Cách B)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-64">
            <IconSearch className="size-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm đợt thu, mốc M1/M2, dự án..."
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

          <Select value={paymentFilter} onValueChange={setPaymentFilter}>
            <SelectTrigger className="w-44 h-9 text-sm bg-white border-slate-200">
              <SelectValue placeholder="Trạng thái thu" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Mọi trạng thái thu</SelectItem>
              <SelectItem value="OVERDUE">Quá hạn</SelectItem>
              <SelectItem value="READY_TO_COLLECT">Cần đòi</SelectItem>
              <SelectItem value="PENDING">Chờ nghiệm thu Mốc</SelectItem>
              <SelectItem value="PAID">Đã thu tiền</SelectItem>
            </SelectContent>
          </Select>

          <Select value={vatFilter} onValueChange={setVatFilter}>
            <SelectTrigger className="w-40 h-9 text-sm bg-white border-slate-200">
              <SelectValue placeholder="Hóa đơn VAT" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Mọi trạng thái VAT</SelectItem>
              <SelectItem value="ISSUED">Đã xuất đủ VAT</SelectItem>
              <SelectItem value="MISSING">Thiếu VAT</SelectItem>
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="outline"
            onClick={handleExportBillingCsv}
            className="h-9 px-3.5 text-sm font-medium border-slate-200 bg-white text-slate-700 hover:bg-slate-50 gap-1.5 rounded-lg"
          >
            <IconDownload className="size-4" />
            <span className="hidden sm:inline">Xuất Excel / CSV</span>
          </Button>

          <Button
            onClick={() => setAddTrancheOpen(true)}
            className="h-9 px-4 text-sm font-medium bg-slate-900 hover:bg-slate-800 text-white gap-1.5 rounded-lg"
          >
            <IconPlus className="size-4" />
            Thêm Đợt Thu (1-1 / N-1)
          </Button>
        </div>
      </div>

      {/* =================================================================== */}
      {/* TABLE 1: LỊCH THU TIỀN THEO MỐC & VAT                               */}
      {/* =================================================================== */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#0f234a] bg-gradient-to-r from-[#0f234a] via-[#163468] to-[#1d427d] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-semibold text-white">
              1. Lịch Thu Tiền Theo Mốc Bàn Giao &amp; Xuất Hóa Đơn VAT (1–1 &amp; Gộp Mốc N–1)
            </h2>
            <span className="rounded-md bg-white/15 border border-white/25 px-2.5 py-0.5 text-xs font-semibold text-white">
              {filteredInstallmentRows.length} đợt
            </span>
          </div>
          {roleView !== "PM" && (
            <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm">
              <span className="text-blue-100">
                Đã thu:{" "}
                <strong className="font-semibold text-emerald-300 tabular-nums">
                  {formatMoney(trancheSummary.paidAmount)}
                </strong>
              </span>
              <span className="text-blue-200/50">•</span>
              <button
                type="button"
                onClick={() =>
                  setPaymentFilter((prev) =>
                    prev === "OVERDUE" ? "ALL" : "OVERDUE"
                  )
                }
                title="Bấm để lọc nhanh các đợt Quá hạn"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 transition-colors border",
                  paymentFilter === "OVERDUE"
                    ? "bg-red-600 text-white border-red-400"
                    : "bg-red-500/20 text-rose-200 border-red-400/35 hover:bg-red-500/30"
                )}
              >
                <span>Quá hạn ({trancheSummary.overdueCount}):</span>
                <strong className="font-semibold text-white tabular-nums">
                  {formatMoney(trancheSummary.overdueAmount)}
                </strong>
              </button>
              <button
                type="button"
                onClick={() =>
                  setPaymentFilter((prev) =>
                    prev === "READY_TO_COLLECT" ? "ALL" : "READY_TO_COLLECT"
                  )
                }
                title="Bấm để lọc nhanh các đợt Cần đòi (chưa quá hạn)"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 transition-colors border",
                  paymentFilter === "READY_TO_COLLECT"
                    ? "bg-amber-500 text-slate-950 border-amber-300"
                    : "bg-amber-400/20 text-amber-200 border-amber-300/35 hover:bg-amber-400/30"
                )}
              >
                <span>Cần đòi ({trancheSummary.readyToCollectCount}):</span>
                <strong
                  className={cn(
                    "font-semibold tabular-nums",
                    paymentFilter === "READY_TO_COLLECT"
                      ? "text-slate-950"
                      : "text-amber-300"
                  )}
                >
                  {formatMoney(trancheSummary.readyToCollectAmount)}
                </strong>
              </button>
            </div>
          )}
        </div>

        <div className="max-h-[404px] overflow-x-auto overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_rgb(226,232,240)]">
              <tr className="text-[13px] font-medium text-slate-500">
                <th className="py-3 pl-5 pr-3 font-medium">Trạng thái thu</th>
                <th className="py-3 px-3 font-medium">Dự án</th>
                <th className="py-3 px-3 font-medium">Đợt thanh toán</th>
                <th className="py-3 px-3 font-medium">
                  Mốc kích hoạt (1–1 / Gộp N–1)
                </th>
                <th className="py-3 px-3 font-medium">Hạn TT</th>
                {roleView !== "PM" && (
                  <th className="py-3 px-3 text-right font-medium">
                    Số tiền (VNĐ)
                  </th>
                )}
                <th className="py-3 px-3 font-medium">Hóa đơn VAT</th>
                <th className="py-3 pl-3 pr-5 text-right font-medium sticky right-0 bg-white z-20 shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.12)]">
                  Thao tác nhanh
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredInstallmentRows.map((row) => {
                const {
                  contract,
                  installment,
                  linkedMilestonesLabel,
                  allLinkedMilestonesFinished,
                  collectionStatus,
                } = row
                const isPaid = collectionStatus === "PAID"

                const hasFullVat =
                  installment.vatInvoiceStatus === "ISSUED" &&
                  Boolean(installment.vatInvoiceNumber?.trim())

                return (
                  <tr
                    key={`${contract.id}-${installment.id}`}
                    className="hover:bg-slate-50/90 transition-colors whitespace-nowrap group"
                  >
                    {/* 1. Trạng thái thu (Tách bạch: Quá hạn vs Cần đòi) */}
                    <td className="py-3.5 pl-5 pr-3">
                      {collectionStatus === "PAID" ? (
                        <span className="inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                          <IconCheck className="size-3.5" />
                          Đã thu ({formatDateVi(installment.paidDate, "Hoàn tất")})
                        </span>
                      ) : collectionStatus === "OVERDUE" ? (
                        <span className="inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-semibold bg-red-50 text-red-700 border border-red-200/80">
                          Quá hạn
                        </span>
                      ) : collectionStatus === "READY_TO_COLLECT" ? (
                        <span
                          className="inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200/80"
                          title={
                            allLinkedMilestonesFinished
                              ? "Mốc bàn giao liên kết đã hoàn thành — cần đòi tiền khách hàng"
                              : "Đã gửi yêu cầu thanh toán — đang đòi tiền khách hàng"
                          }
                        >
                          Cần đòi
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-medium bg-slate-100 text-slate-600">
                          Chờ nghiệm thu
                        </span>
                      )}
                    </td>

                    {/* 2. Dự án */}
                    <td className="py-3.5 px-3 max-w-[230px]">
                      <button
                        type="button"
                        onClick={() => openContractDetail(contract.id)}
                        title={`${contract.contractCode} — ${contract.projectName}`}
                        className="text-left hover:underline font-semibold text-slate-900 flex items-center gap-1.5 max-w-full"
                      >
                        <span className="font-mono text-xs text-slate-500 font-normal shrink-0">
                          {contract.contractCode}
                        </span>
                        <span className="truncate">
                          {contract.projectName}
                        </span>
                      </button>
                    </td>

                    {/* 3. Đợt thanh toán */}
                    <td className="py-3.5 px-3 font-medium text-slate-900 max-w-[220px]">
                      <div className="truncate" title={`${installment.name} (${installment.percentage}%)`}>
                        {installment.name}{" "}
                        <span className="text-xs font-normal text-slate-500">
                          ({installment.percentage}%)
                        </span>
                      </div>
                    </td>

                    {/* 4. Mốc kích hoạt (1-1 / N-1) */}
                    <td className="py-3.5 px-3 max-w-[220px]">
                      <div className="flex items-center gap-1.5 max-w-full">
                        <span className="text-slate-700 truncate" title={linkedMilestonesLabel}>
                          {linkedMilestonesLabel}
                        </span>
                        {allLinkedMilestonesFinished && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 shrink-0">
                            ✓ Xong
                          </span>
                        )}
                      </div>
                    </td>

                    {/* 5. Hạn TT */}
                    <td className="py-3.5 px-3 tabular-nums text-slate-600">
                      {formatDateVi(installment.dueDate)}
                    </td>

                    {/* 6. Số tiền */}
                    {roleView !== "PM" && (
                      <td className="py-3.5 px-3 text-right tabular-nums font-semibold text-slate-900">
                        {formatMoney(installment.amount)}
                      </td>
                    )}

                    {/* 7. Hóa đơn VAT */}
                    <td className="py-3.5 px-3">
                      {hasFullVat ? (
                        <span className="inline-flex items-center gap-1 text-xs font-mono font-medium text-slate-700">
                          <IconFileText className="size-3.5 text-slate-400" />#
                          {installment.vatInvoiceNumber}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">
                          Chưa xuất VAT
                        </span>
                      )}
                    </td>

                    {/* 8. Thao tác nhanh */}
                    <td className="py-3.5 pl-3 pr-5 text-right sticky right-0 bg-white group-hover:bg-slate-50/90 shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.12)]">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {!isPaid && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={
                              !canConfirmAccountantOps ||
                              payInstallmentMutation.isPending
                            }
                            title={
                              canConfirmAccountantOps
                                ? "Xác nhận tiền đã về (PAID)"
                                : "Chỉ Kế toán / AM / BOD / Admin được xác nhận tiền về"
                            }
                            onClick={() => handleMarkPaid(row)}
                            className="h-8 px-2.5 text-xs font-medium border-slate-300 bg-white text-slate-900 hover:bg-slate-50"
                          >
                            ✓ Thu tiền
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!canConfirmAccountantOps}
                          title={
                            canConfirmAccountantOps
                              ? "Xuất / Sửa hóa đơn VAT"
                              : "Chỉ Kế toán / AM / BOD / Admin được xuất VAT"
                          }
                          onClick={() => handleOpenVatModal(row)}
                          className="h-8 px-2.5 text-xs border-slate-200 text-slate-700"
                        >
                          {hasFullVat ? "Sửa VAT" : "+ Xuất VAT"}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setBriefRow(row)}
                          className="h-8 px-2.5 text-xs text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          title="Tạo lệnh xuất hóa đơn gửi Kế toán dịch vụ ngoài"
                        >
                          Phiếu KT
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {filteredInstallmentRows.length > 6 && (
          <div className="px-5 py-2 border-t border-slate-100 bg-slate-50/70 text-xs text-slate-500">
            Hiển thị 6 / {filteredInstallmentRows.length} đợt thanh toán — cuộn xuống trong bảng để xem thêm
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* TABLE 2: QUYẾT TOÁN QUỸ THƯỞNG 50% & DỰ PHÒNG RỦI RO 50%            */}
      {/* =================================================================== */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#0f234a] bg-gradient-to-r from-[#0f234a] via-[#163468] to-[#1d427d] text-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              2. Bảng Quyết Toán Quỹ Thưởng 50% &amp; Quỹ Dự Phòng Rủi Ro 50% Theo Mốc (Cách B)
            </h2>
            <p className="text-xs text-blue-100/90 mt-1">
              Mỗi Mốc hoàn thành có dôi dư: 50% giữ lại vào Quỹ dự phòng rủi ro; 50% thưởng mở khóa khi khách thanh toán Đợt tương ứng và Kế toán bấm xác nhận <strong className="text-white">Đã thực chi</strong>.
            </p>
          </div>
          {roleView !== "PM" && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-lg border border-amber-300/60 bg-amber-400/20 px-3 py-1.5 font-medium text-amber-100 tabular-nums">
                Chờ thực chi: <strong className="text-white">{bonusSummary.totalUnlockedBonusMd} ngày</strong>
              </span>
              <span className="rounded-lg border border-emerald-300/60 bg-emerald-400/20 px-3 py-1.5 font-medium text-emerald-100 tabular-nums">
                Đã thực chi 50%: <strong className="text-white">{bonusSummary.totalDisbursedBonusMd} ngày</strong>
              </span>
            </div>
          )}
        </div>

        <div className="max-h-[404px] overflow-x-auto overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_rgb(226,232,240)]">
              <tr className="text-[13px] font-medium text-slate-500">
                <th className="py-3 pl-5 pr-3 font-medium">Dự án</th>
                <th className="py-3 px-3 font-medium">Mã</th>
                <th className="py-3 px-3 font-medium">Tên Mốc bàn giao</th>
                <th className="py-3 px-3 font-medium">Người phụ trách</th>
                <th className="py-3 px-3 text-right font-medium">
                  1. Trần tối đa
                </th>
                <th className="py-3 px-3 text-right font-medium">
                  4. Thực tế tiêu
                </th>
                <th className="py-3 px-3 text-right font-medium">
                  Hỗ trợ 0đ (1:1)
                </th>
                <th className="py-3 px-3 text-right font-medium">
                  Dôi dư / Vượt trần
                </th>
                {roleView !== "PM" && (
                  <>
                    <th className="py-3 px-3 text-right font-medium">
                      50% Quỹ Dự Phòng Rủi Ro
                    </th>
                    <th className="py-3 px-3 text-right font-medium">
                      50% Thưởng Đội Dự Án
                    </th>
                  </>
                )}
                <th className="py-3 pl-3 pr-5 text-right font-medium sticky right-0 bg-white z-20 shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.12)]">
                  Trạng thái Mở Khóa (Cách B)
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 text-sm">
              {bonusRows.map(({ contract, scopeItem, four }) => {
                const picName = scopeItem.ownerPic || contract.pmOwner
                return (
                  <tr
                    key={`${contract.id}-${scopeItem.id}`}
                    onClick={() => openContractDetail(contract.id)}
                    className="hover:bg-slate-50/90 cursor-pointer transition-colors whitespace-nowrap group"
                  >
                    <td className="py-3.5 pl-5 pr-3 font-mono text-xs text-slate-500">
                      {contract.contractCode}
                    </td>
                    <td className="py-3.5 px-3 font-mono text-xs font-semibold text-slate-700">
                      {scopeItem.code}
                    </td>
                    <td className="py-3.5 px-3 font-semibold text-slate-900 max-w-[230px]">
                      <div className="truncate" title={scopeItem.title}>
                        {scopeItem.title}
                      </div>
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-2">
                        <PersonAvatar name={picName} />
                        <span className="text-slate-700">
                          {picName.split("(")[0].trim()}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-right tabular-nums text-slate-700">
                      {four.limitMandays} ngày
                    </td>
                    <td className="py-3.5 px-3 text-right tabular-nums font-semibold text-slate-900">
                      {four.realMandays} ngày
                    </td>
                    <td className="py-3.5 px-3 text-right tabular-nums text-xs">
                      {four.supportMandays > 0 ? (
                        <span className="rounded bg-blue-50 px-2 py-0.5 font-medium text-blue-700 border border-blue-200/70">
                          {four.supportMandays} ngày
                        </span>
                      ) : (
                        <span className="text-slate-400">0 ngày</span>
                      )}
                    </td>
                    <td
                      className={cn(
                        "py-3.5 px-3 text-right tabular-nums font-semibold",
                        four.surplusMandays < 0
                          ? "text-red-600"
                          : "text-slate-900"
                      )}
                    >
                      {four.surplusMandays > 0
                        ? `+${four.surplusMandays} ngày`
                        : `${four.surplusMandays} ngày`}
                    </td>
                    {roleView !== "PM" && (
                      <>
                        <td className="py-3.5 px-3 text-right tabular-nums text-slate-700">
                          {four.riskReserve50Md > 0
                            ? `+${four.riskReserve50Md} ngày`
                            : "0 ngày"}
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums font-medium text-slate-900">
                          {four.bonusSplit50Md > 0
                            ? `+${four.bonusSplit50Md} ngày`
                            : "0 ngày"}
                        </td>
                      </>
                    )}
                    <td
                      className="py-3.5 pl-3 pr-5 text-right sticky right-0 bg-white group-hover:bg-slate-50/90 shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.12)]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {four.bonusUnlockStatus === "DISBURSED" ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white">
                          <IconCheck className="size-3.5" />
                          Đã thực chi 50%
                          {scopeItem.bonusDisbursedAt
                            ? ` (${formatDateVi(scopeItem.bonusDisbursedAt)})`
                            : ""}
                        </span>
                      ) : four.bonusUnlockStatus === "CLAWBACK_PENDING" ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900 border border-amber-300">
                          ⚠ Cần đối trừ (Đã Reopen)
                        </span>
                      ) : four.bonusUnlockStatus === "UNLOCKED" ? (
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200/70">
                            Đủ ĐK chi
                          </span>
                          <Button
                            size="sm"
                            disabled={!canConfirmAccountantOps}
                            title={
                              canConfirmAccountantOps
                                ? "Kế toán/AM/BOD xác nhận đã chuyển khoản thực chi thưởng 50%"
                                : "Chỉ Kế toán / AM / BOD / Admin được xác nhận thực chi"
                            }
                            onClick={() => {
                              setDisbursingRow({ contract, scopeItem, four })
                              setDisburseNoteDraft("")
                            }}
                            className="h-7 px-2.5 text-xs bg-emerald-700 hover:bg-emerald-800 text-white"
                          >
                            ✓ Xác nhận Đã chi 50%
                          </Button>
                        </div>
                      ) : four.bonusUnlockStatus === "PENDING_PAYMENT" ? (
                        <span className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          Chờ khách thanh toán
                        </span>
                      ) : four.bonusUnlockStatus === "OVER_LIMIT" ? (
                        <span className="inline-flex items-center rounded-md bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700 border border-red-200/70">
                          Lố trần ({four.surplusMandays} ngày)
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">
                          Đang triển khai
                        </span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {bonusRows.length > 6 && (
          <div className="px-5 py-2 border-t border-slate-100 bg-slate-50/70 text-xs text-slate-500">
            Hiển thị 6 / {bonusRows.length} mốc quyết toán — cuộn xuống trong bảng để xem thêm
          </div>
        )}
      </div>

      {/* =================================================================== */}
      {/* DIALOG XÁC NHẬN ĐÃ THỰC CHI THƯỞNG 50%                              */}
      {/* =================================================================== */}
      <Dialog
        open={!!disbursingRow}
        onOpenChange={(o) => !o && setDisbursingRow(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">
              Xác Nhận Đã Thực Chi Thưởng 50%
            </DialogTitle>
            <DialogDescription className="text-xs">
              Ghi nhận Kế toán / BOD đã chuyển khoản thực tế phần thưởng 50% của Mốc bàn giao. Nếu Mốc bị Reopen sau khi chi, hệ thống sẽ tự động đánh dấu cần đối trừ.
            </DialogDescription>
          </DialogHeader>
          {disbursingRow && (
            <div className="space-y-3 py-2 text-xs">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 space-y-1">
                <div className="font-semibold text-slate-900">
                  {disbursingRow.contract.contractCode} —{" "}
                  {disbursingRow.scopeItem.code}: {disbursingRow.scopeItem.title}
                </div>
                <div className="text-slate-700">
                  Dôi dư: <strong>+{disbursingRow.four.surplusMandays} ngày</strong> • Mức thực chi 50%:{" "}
                  <strong className="text-emerald-800">
                    +{disbursingRow.four.bonusSplit50Md} ngày
                  </strong>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Mã chứng từ / Ghi chú giải ngân</Label>
                <Input
                  value={disburseNoteDraft}
                  onChange={(e) => setDisburseNoteDraft(e.target.value)}
                  placeholder="VD: UNC Vietcombank ngày hôm nay..."
                  className="h-8 text-xs"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDisbursingRow(null)}
            >
              Hủy
            </Button>
            <Button
              size="sm"
              disabled={disburseBonusMutation.isPending}
              onClick={handleConfirmDisburseBonus}
              className="bg-emerald-700 hover:bg-emerald-800 text-white"
            >
              {disburseBonusMutation.isPending
                ? "Đang lưu..."
                : "✓ Xác nhận Đã thực chi 50%"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* =================================================================== */}
      {/* DIALOG 1: XUẤT HÓA ĐƠN VAT                                          */}
      {/* =================================================================== */}
      <Dialog
        open={!!issuingRow}
        onOpenChange={(o) => !o && setIssuingRow(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">
              Cập Nhật Số Hóa Đơn VAT & Tải File Lên Hệ Thống
            </DialogTitle>
            <DialogDescription className="text-xs">
              Bắt buộc đính kèm Số hóa đơn và File PDF VAT để đủ điều kiện đóng dự án.
            </DialogDescription>
          </DialogHeader>
          {issuingRow && (
            <div className="space-y-3 py-2 text-xs">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1">
                <div className="font-semibold text-slate-900">
                  {issuingRow.contract.contractCode} —{" "}
                  {issuingRow.installment.name}
                </div>
                <div className="text-slate-500">
                  Khách hàng: {issuingRow.contract.customerName} • Số tiền:{" "}
                  <strong>{formatMoney(issuingRow.installment.amount)}</strong>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Số Hóa đơn Điện tử VAT *</Label>
                <Input
                  value={vatNumberDraft}
                  onChange={(e) => setVatNumberDraft(e.target.value)}
                  placeholder="VD: 0001688"
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">File PDF Hóa đơn VAT *</Label>
                <input
                  ref={vatFileInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg"
                  onChange={async (e) => {
                    const f = e.target.files?.[0]
                    if (!f) return
                    if (canQueryRealApi && issuingRow) {
                      try {
                        const res = await uploadVatFileMutation.mutateAsync({
                          data: {
                            file: f,
                            contract_id: issuingRow.contract.id,
                            category: "INVOICE",
                          },
                        })
                        setVatUrlDraft(res?.data?.url || f.name)
                        toast.success(`Đã tải file VAT "${f.name}" lên máy chủ`)
                      } catch {
                        toast.error(`Không thể tải file VAT "${f.name}" lên máy chủ`)
                      }
                    } else {
                      setVatUrlDraft(f.name)
                    }
                  }}
                  className="hidden"
                />
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => vatFileInputRef.current?.click()}
                    className="h-8 text-xs gap-1.5"
                  >
                    <IconUpload className="size-3.5" />
                    Chọn file PDF...
                  </Button>
                  <Input
                    value={vatUrlDraft}
                    onChange={(e) => setVatUrlDraft(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIssuingRow(null)}
            >
              Hủy
            </Button>
            <Button
              size="sm"
              onClick={handleConfirmVatModal}
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              Lưu Hóa đơn VAT
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* =================================================================== */}
      {/* DIALOG 2: PHIẾU GIAO VIỆC KẾ TOÁN DỊCH VỤ NGOÀI (1-CLICK COPY)       */}
      {/* =================================================================== */}
      <Dialog open={!!briefRow} onOpenChange={(o) => !o && setBriefRow(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">
              Phiếu Yêu Cầu Xuất Hóa Đơn VAT (Gửi Kế Toán Ngoài)
            </DialogTitle>
            <DialogDescription className="text-xs">
              Tổng hợp sẵn MST, Tên công ty, Nội dung xuất HĐ và Số tiền để AM Thảo copy gửi Zalo/Email cho Kế toán dịch vụ.
            </DialogDescription>
          </DialogHeader>
          {briefRow &&
            (() => {
              const cust = customers.find(
                (c) => c.id === briefRow.contract.customerId
              )
              const briefText = [
                `[YÊU CẦU XUẤT HÓA ĐƠN VAT - ${briefRow.contract.contractCode}]`,
                `- Đơn vị mua hàng: ${briefRow.contract.customerName}`,
                `- Mã số thuế: ${cust?.taxCode || "Chưa cập nhật MST"}`,
                `- Nội dung xuất HĐ: Thanh toán ${briefRow.installment.name} (${briefRow.linkedMilestonesLabel}) theo Hợp đồng ${briefRow.contract.contractCode}`,
                `- Tổng thanh toán: ${briefRow.installment.amount.toLocaleString(
                  "vi-VN"
                )} VNĐ (Chưa VAT: ${briefRow.installment.nonVatAmount.toLocaleString(
                  "vi-VN"
                )} đ | Thuế VAT: ${briefRow.installment.vatAmount.toLocaleString(
                  "vi-VN"
                )} đ)`,
              ].join("\n")

              return (
                <div className="space-y-3 py-2">
                  <pre className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs font-mono whitespace-pre-wrap text-slate-800 leading-relaxed">
                    {briefText}
                  </pre>
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setBriefRow(null)}
                    >
                      Đóng
                    </Button>
                    <Button
                      size="sm"
                      className="bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5"
                      onClick={async () => {
                        navigator.clipboard.writeText(briefText)
                        if (
                          canQueryRealApi &&
                          isUuidString(briefRow.installment.id)
                        ) {
                          try {
                            await updateVatMutation.mutateAsync({
                              id: briefRow.installment.id,
                              data: {
                                vat_invoice_status: "SENT_TO_ACCOUNTANT",
                              },
                            })
                            invalidateBillingQueries(briefRow.contract.id)
                          } catch {
                            // Cho phép copy thành công ngay cả nếu đã gửi trước đó
                          }
                        }
                        toast.success(
                          "Đã copy Phiếu giao việc Kế toán & đánh dấu Đã gửi KT!"
                        )
                        setBriefRow(null)
                      }}
                    >
                      <IconCopy className="size-3.5" />
                      Copy gửi Zalo Kế toán
                    </Button>
                  </div>
                </div>
              )
            })()}
        </DialogContent>
      </Dialog>

      {/* =================================================================== */}
      {/* DIALOG 3: + THÊM ĐỢT THANH TOÁN (HỖ TRỢ 1-1 VÀ GỘP N-1 MỐC)         */}
      {/* =================================================================== */}
      <Dialog open={addTrancheOpen} onOpenChange={setAddTrancheOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">
              Thêm Đợt Thanh Toán Mới (Liên Kết 1–1 Hoặc Gộp Mốc N–1)
            </DialogTitle>
            <DialogDescription className="text-xs">
              Chọn 1 hoặc nhiều Mốc bàn giao (VD: xong cả M1 + M2 mới thu Đợt 1) để hệ thống tự động bật cảnh báo đòi tiền và mở khóa thưởng 50%.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div>
              <Label className="text-xs">Thuộc Dự án / Hợp đồng</Label>
              <Select
                value={effectiveTrancheContractId}
                onValueChange={(v) => {
                  setTrancheContractId(v)
                  setSelectedMilestoneIds([])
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
                <Label className="text-xs">Tên Đợt thanh toán *</Label>
                <Input
                  value={trancheName}
                  onChange={(e) => setTrancheName(e.target.value)}
                  placeholder="VD: Đợt 2 - Nghiệm thu M1 + M2"
                  className="h-8 text-xs mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Hạn thanh toán</Label>
                <Input
                  type="date"
                  value={trancheDueDate}
                  onChange={(e) => setTrancheDueDate(e.target.value)}
                  className="h-8 text-xs mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Tỷ lệ (%)</Label>
                <Input
                  type="number"
                  value={tranchePct}
                  onChange={(e) => setTranchePct(e.target.value)}
                  className="h-8 text-xs mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Số tiền (VNĐ gồm VAT)</Label>
                <Input
                  type="number"
                  value={trancheAmount}
                  onChange={(e) => setTrancheAmount(e.target.value)}
                  className="h-8 text-xs mt-1"
                />
              </div>
            </div>

            {selectedContractForNewTranche && (
              <div className="space-y-1.5 pt-1">
                <Label className="text-xs">
                  Chọn các Mốc bàn giao cần hoàn thành để thu Đợt này (Hỗ trợ 1–1 hoặc Gộp N–1):
                </Label>
                <div className="rounded-lg border border-slate-200 p-2.5 space-y-2 max-h-40 overflow-y-auto">
                  {selectedContractForNewTranche.scopeItems.map((s, idx) => {
                    const checked = selectedMilestoneIds.includes(s.id)
                    return (
                      <label
                        key={s.id}
                        className="flex items-center gap-2 cursor-pointer text-xs"
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(v) => {
                            if (v) {
                              setSelectedMilestoneIds((prev) => [...prev, s.id])
                            } else {
                              setSelectedMilestoneIds((prev) =>
                                prev.filter((id) => id !== s.id)
                              )
                            }
                          }}
                        />
                        <span className="font-mono font-bold text-slate-700">
                          {s.code || `M${idx + 1}`}:
                        </span>
                        <span className="text-slate-800">{s.title}</span>
                      </label>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAddTrancheOpen(false)}
            >
              Hủy
            </Button>
            <Button
              size="sm"
              disabled={createInstallmentMutation.isPending}
              onClick={() => void handleCreateInstallment()}
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              {createInstallmentMutation.isPending
                ? "Đang lưu..."
                : "Tạo Đợt thanh toán"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
