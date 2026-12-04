"use client"

import * as React from "react"
import {
  IconArrowLeft,
  IconArrowRight,
  IconBrandGoogleDrive,
  IconCheck,
  IconChecklist,
  IconDeviceFloppy,
  IconEdit,
  IconEye,
  IconEyeOff,
  IconFileText,
  IconLink,
  IconLock,
  IconPlus,
  IconRefresh,
  IconTrash,
  IconUpload,
  IconUserCheck,
} from "@tabler/icons-react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { useAuth } from "@/components/providers/auth-provider"
import {
  useGetApiV1CustomersId,
  useGetApiV1CustomersOptions,
  usePostApiV1Customers,
  usePutApiV1CustomersId,
} from "@/lib/api/generated/customers/customers"
import { useGetApiV1UsersOptions } from "@/lib/api/generated/users/users"
import {
  usePostApiV1Contracts,
  usePostApiV1ContractsIdDocuments,
} from "@/lib/api/generated/contracts/contracts"
import { usePostApiV1FilesUpload } from "@/lib/api/generated/files/files"
import { formatDateVi } from "@/lib/utils/format-date"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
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
import { Slider } from "@/components/ui/slider"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useWorkspaceUi } from "@/components/providers/workspace-ui-provider"
import { useWorkspaceRole } from "@/lib/hooks/use-workspace-data"
import {
  calculateContractMetrics,
  calculateTaxBreakdownFromItems,
  ContractProject,
  evaluateKickoffChecklist,
  getEffectiveMandayRate,
  getMilestoneFourMetrics,
  InvoiceMethod,
  PreKickoffChecklist,
  ProjectDocCategory,
  ProjectDocument,
  VatCategory,
} from "@/lib/mock/am-types"

const DOC_CATEGORY_LABELS: Record<ProjectDocCategory, string> = {
  CONTRACT_SCAN: "Bản scan Hợp đồng",
  SCOPE_SRS: "Phụ lục Scope / SRS",
  CLIENT_INPUT: "Tài liệu khách gửi",
  OTHER: "Hồ sơ khác",
}

interface DraftScopeRow {
  id: string
  code: string
  title: string
  ownerPic: string
  startDate: string
  dueDate: string
  amountBeforeVat: number
  vatCategory: VatCategory
  limitMandays: number
  targetMandays: number
  estimatedMandays: number
  handoverEstimatedMandays: number
}

interface DraftInstallmentRow {
  id: string
  name: string
  percentage: number
  dueDate: string
  linkedMilestoneId: string
  linkedMilestoneIds: string[]
  triggerMilestoneName: string
}

interface CreditParams {
  fixedCostPercent: number
  salesCommissionPercent: number
  riskReservePercent: number
  standardMandayRate: number
  bufferCompressionPercent: number
  contractVatRatePercent?: number
}

function exact2(value: number): number {
  const num = Number(value)
  if (!Number.isFinite(num)) return 0
  return Number(num.toFixed(2))
}

function computeContractTaxWithRate(
  rows: Array<Pick<DraftScopeRow, "amountBeforeVat" | "vatCategory">>,
  contractVatRatePercent?: number
) {
  if (contractVatRatePercent !== undefined) {
    const rate = Math.min(100, Math.max(0, Number(contractVatRatePercent) || 0))
    const totalBeforeVat = rows.reduce(
      (sum, r) => sum + Math.max(0, Number(r.amountBeforeVat || 0)),
      0
    )
    const totalVatTax =
      rate > 0 ? Number(((totalBeforeVat * rate) / 100).toFixed(4)) : 0
    return {
      nonVatTotal: rate === 0 ? totalBeforeVat : 0,
      vat8Base: rate === 8 ? totalBeforeVat : 0,
      vat8Tax: rate === 8 ? totalVatTax : 0,
      vat10Base: rate === 10 ? totalBeforeVat : 0,
      vat10Tax: rate === 10 ? totalVatTax : 0,
      vatBaseTotal: rate > 0 ? totalBeforeVat : 0,
      totalVatTax,
      grandTotalWithTax: totalBeforeVat + totalVatTax,
    }
  }
  return calculateTaxBreakdownFromItems(rows)
}

function computeAllowedContractMaxMandays(
  rows: Array<Pick<DraftScopeRow, "amountBeforeVat" | "vatCategory">>,
  params: Pick<
    CreditParams,
    | "fixedCostPercent"
    | "salesCommissionPercent"
    | "riskReservePercent"
    | "standardMandayRate"
    | "contractVatRatePercent"
  >
) {
  const tax = computeContractTaxWithRate(rows, params.contractVatRatePercent)
  const baseContractValue = tax.grandTotalWithTax
  const fixedCostAmount = Number(
    ((baseContractValue * params.fixedCostPercent) / 100).toFixed(4)
  )
  const salesCommissionAmount = Number(
    ((baseContractValue * params.salesCommissionPercent) / 100).toFixed(4)
  )
  const riskReserveAmount = Number(
    ((baseContractValue * params.riskReservePercent) / 100).toFixed(4)
  )
  const creditY = Math.max(
    0,
    Number(
      (
        baseContractValue -
        (fixedCostAmount + salesCommissionAmount + riskReserveAmount)
      ).toFixed(4)
    )
  )
  const allowedMaxMandays =
    params.standardMandayRate > 0
      ? exact2(creditY / params.standardMandayRate)
      : 0
  return {
    baseContractValue,
    fixedCostAmount,
    salesCommissionAmount,
    riskReserveAmount,
    creditY,
    allowedMaxMandays,
  }
}

function computeCompressedTarget(limitMd: number, compressionPct: number): number {
  const limit = Math.max(0, exact2(Number(limitMd) || 0))
  if (limit === 0) return 0
  const pct = Math.min(100, Math.max(10, Number(compressionPct) || 80))
  return Math.min(limit, exact2((limit * pct) / 100))
}

/**
 * Tự động phân bổ tổng trần Limit (= Credit Y / Đơn giá) theo tỷ trọng Phân bổ tiền,
 * giữ chính xác đến 2 chữ số thập phân (không làm tròn số nguyên)
 * và tự tính Target = Limit * tỷ lệ nén AM.
 */
function distributeScopeLimitsAndTargets(
  rows: DraftScopeRow[],
  params: CreditParams
): DraftScopeRow[] {
  if (rows.length === 0) return rows
  const { allowedMaxMandays } = computeAllowedContractMaxMandays(rows, params)
  const weights = rows.map((r) => Math.max(0, Number(r.amountBeforeVat || 0)))
  const totalWeight = weights.reduce((sum, w) => sum + w, 0)

  const exactShares = rows.map((_, i) =>
    totalWeight > 0
      ? exact2((weights[i] / totalWeight) * allowedMaxMandays)
      : exact2(allowedMaxMandays / rows.length)
  )
  const sumShares = exact2(exactShares.reduce((s, v) => s + v, 0))
  const diff = exact2(allowedMaxMandays - sumShares)
  if (exactShares.length > 0 && diff !== 0) {
    exactShares[exactShares.length - 1] = Math.max(
      0,
      exact2(exactShares[exactShares.length - 1] + diff)
    )
  }

  return rows.map((r, idx) => {
    const limitMandays = Math.max(0, exactShares[idx] ?? 0)
    return {
      ...r,
      limitMandays,
      targetMandays: computeCompressedTarget(
        limitMandays,
        params.bufferCompressionPercent
      ),
    }
  })
}

const INITIAL_DRAFT_FINANCIAL_PARAMS: CreditParams = {
  fixedCostPercent: 13,
  salesCommissionPercent: 9,
  riskReservePercent: 25,
  standardMandayRate: 0,
  bufferCompressionPercent: 80,
}

const INITIAL_DRAFT_SCOPE_ROWS: DraftScopeRow[] = [
  {
    id: "s-1",
    code: "MỐC-01",
    title: "",
    ownerPic: "",
    startDate: "",
    dueDate: "",
    amountBeforeVat: 0,
    vatCategory: "NON_VAT",
    limitMandays: 0,
    targetMandays: 0,
    estimatedMandays: 0,
    handoverEstimatedMandays: 0,
  },
]

function computeScopeWeightsPercent(
  rows: DraftScopeRow[],
  targetTotal = 100
): number[] {
  if (rows.length === 0) return []
  const safeTarget = Math.max(0, exact2(Number(targetTotal) || 0))
  if (safeTarget === 0) return rows.map(() => 0)

  const totalAmount = rows.reduce(
    (sum, r) => sum + Math.max(0, Number(r.amountBeforeVat || 0)),
    0
  )
  const totalLimit = rows.reduce(
    (sum, r) => sum + Math.max(0, Number(r.limitMandays || 0)),
    0
  )
  const shares = rows.map((r) => {
    if (totalAmount > 0)
      return exact2((Math.max(0, Number(r.amountBeforeVat || 0)) / totalAmount) * safeTarget)
    if (totalLimit > 0)
      return exact2((Math.max(0, Number(r.limitMandays || 0)) / totalLimit) * safeTarget)
    return exact2(safeTarget / rows.length)
  })
  const sumShares = exact2(shares.reduce((s, v) => s + v, 0))
  const diff = exact2(safeTarget - sumShares)
  if (shares.length > 0 && diff !== 0) {
    shares[shares.length - 1] = Math.max(0, exact2(shares[shares.length - 1] + diff))
  }
  return shares
}

function buildInstallmentsFromScopeRows(
  rows: DraftScopeRow[],
  fallbackStartDate: string,
  fallbackEndDate: string,
  options?: {
    advancePercent?: number
    advanceName?: string
    advanceDueDate?: string
  }
): DraftInstallmentRow[] {
  const defaultAdvancePct = rows.length > 0 ? 30 : 100
  const requestedAdvance =
    options?.advancePercent !== undefined && options.advancePercent > 0
      ? exact2(options.advancePercent)
      : defaultAdvancePct
  const advancePct =
    rows.length > 0
      ? Math.min(99.99, Math.max(0.01, requestedAdvance))
      : Math.min(100, Math.max(0.01, requestedAdvance))
  const remainingPct = Math.max(0, exact2(100 - advancePct))

  const advanceTranche: DraftInstallmentRow = {
    id: "d-1-advance",
    name:
      options?.advanceName?.trim() ||
      "Đợt 1: Tạm ứng trước khi bắt đầu dự án",
    percentage: advancePct,
    dueDate: options?.advanceDueDate || fallbackStartDate || "",
    linkedMilestoneId: "",
    linkedMilestoneIds: [],
    triggerMilestoneName: "Thanh toán tạm ứng trước khi bắt đầu dự án",
  }

  if (rows.length === 0) return [advanceTranche]

  const weights = computeScopeWeightsPercent(rows, remainingPct)
  const milestoneTranches: DraftInstallmentRow[] = rows.map((row, idx) => {
    const cleanTitle = row.title.trim()
    const suffix = cleanTitle ? ` — ${cleanTitle}` : ""
    return {
      id: `d-sync-${idx + 2}-${row.id}`,
      name: `Đợt ${idx + 2}: ${row.code}${suffix}`,
      percentage: weights[idx] ?? 0,
      dueDate: row.dueDate || fallbackEndDate || "",
      linkedMilestoneId: row.id,
      linkedMilestoneIds: [row.id],
      triggerMilestoneName: `Hoàn thành ${row.code}${cleanTitle ? ` (${cleanTitle})` : ""}`,
    }
  })

  return [advanceTranche, ...milestoneTranches]
}

interface PreProjectSetupViewProps {
  mode?: "create" | "detail"
}

export function PreProjectSetupView({ mode = "detail" }: PreProjectSetupViewProps) {
  const queryClient = useQueryClient()
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth()
  const canQueryRealApi = isAuthenticated && !isAuthLoading
  const { isPmRole } = useWorkspaceRole()
  const roleView = isPmRole ? "PM" : "AM"

  const apiCustomerOptionsQuery = useGetApiV1CustomersOptions({
    query: { enabled: canQueryRealApi },
  })
  const apiAllUsersQuery = useGetApiV1UsersOptions(undefined, {
    query: { enabled: canQueryRealApi },
  })
  const createCustomerMutation = usePostApiV1Customers()
  const updateCustomerMutation = usePutApiV1CustomersId()
  const createContractMutation = usePostApiV1Contracts()
  const addContractDocumentMutation = usePostApiV1ContractsIdDocuments()
  const uploadFileMutation = usePostApiV1FilesUpload()

  const {
    hidePrice,
    togglePriceVisible,
    formatMoney,
    openContractDetail,
    setActiveScreen,
    setActiveDetailTab,
  } = useWorkspaceUi()

  const isCreateMode = mode === "create"
  const [wizardStep, setWizardStep] = React.useState<1 | 2 | 3>(1)
  const fileInputRef = React.useRef<HTMLInputElement | null>(null)
  const [isEditingScope, setIsEditingScope] = React.useState(false)
  const [isEditingSchedule, setIsEditingSchedule] = React.useState(false)
  const [hideMoneyAllocationCol, setHideMoneyAllocationCol] =
    React.useState(false)
  const showMoneyAllocationCol = !isPmRole && !hideMoneyAllocationCol

  const [newCustomerModalOpen, setNewCustomerModalOpen] = React.useState(false)
  const [newCustName, setNewCustName] = React.useState("")
  const [newCustTax, setNewCustTax] = React.useState("")
  const [newCustTechName, setNewCustTechName] = React.useState("")
  const [newCustTechPhone, setNewCustTechPhone] = React.useState("")
  const [newCustAccName, setNewCustAccName] = React.useState("")
  const [newCustAccEmail, setNewCustAccEmail] = React.useState("")

  // State sửa trực tiếp Đầu mối Kỹ thuật & Đầu mối Kế toán của khách hàng đang chọn
  const [isEditingContacts, setIsEditingContacts] = React.useState(false)
  const [editTechName, setEditTechName] = React.useState("")
  const [editTechPhone, setEditTechPhone] = React.useState("")
  const [editTechEmail, setEditTechEmail] = React.useState("")
  const [editAccName, setEditAccName] = React.useState("")
  const [editAccPhone, setEditAccPhone] = React.useState("")
  const [editAccEmail, setEditAccEmail] = React.useState("")

  // State cho chế độ Create New Contract
  const [customerId, setCustomerId] = React.useState<string>("")
  const [contractCode, setContractCode] = React.useState(() => {
    const now = new Date()
    const y = now.getFullYear()
    const m = String(now.getMonth() + 1).padStart(2, "0")
    const d = String(now.getDate()).padStart(2, "0")
    const suffix = String(now.getTime()).slice(-3)
    return `HĐ-${y}-${m}${d}-${suffix}`
  })
  const [contractName, setContractName] = React.useState("")
  const [pmOwner, setPmOwner] = React.useState("")
  const [startDate, setStartDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  )
  const [expectedEndDate, setExpectedEndDate] = React.useState("")
  const [googleDriveUrlDraft, setGoogleDriveUrlDraft] = React.useState("")

  // Checklist 4 điều kiện trước khi Kick-off (Create Mode)
  const [draftChecklist, setDraftChecklist] = React.useState<PreKickoffChecklist>({
    driveRootCreated: false,
    driveTeamDocCreated: false,
    driveSharedDocCreated: false,
    drivePermissionsGranted: false,
    pmConfirmedScope: false,
    kickoffTimelineConfirmed: false,
    kickoffDate: "",
    handoverEstimateConfirmed: false,
    handoverEstimateMandays: 0,
  })

  // Tài liệu lưu trữ trực tiếp trên hệ thống (Create Mode)
  const [uploadCategory, setUploadCategory] =
    React.useState<ProjectDocCategory>("CONTRACT_SCAN")
  const [draftDocs, setDraftDocs] = React.useState<ProjectDocument[]>([])

  // Tài chính & Credit (Create Mode) — Chi phí cố định, Hoa hồng Sale & Quỹ rủi ro tính theo %
  const [fixedCostPercent, setFixedCostPercent] = React.useState<number>(
    INITIAL_DRAFT_FINANCIAL_PARAMS.fixedCostPercent
  )
  const [salesCommissionPercent, setSalesCommissionPercent] =
    React.useState<number>(INITIAL_DRAFT_FINANCIAL_PARAMS.salesCommissionPercent)
  const [riskReservePercent, setRiskReservePercent] = React.useState<number>(
    INITIAL_DRAFT_FINANCIAL_PARAMS.riskReservePercent
  )
  const [standardMandayRate, setStandardMandayRate] = React.useState<number>(
    INITIAL_DRAFT_FINANCIAL_PARAMS.standardMandayRate
  )
  const [bufferCompressionPercent, setBufferCompressionPercent] =
    React.useState<number>(
      INITIAL_DRAFT_FINANCIAL_PARAMS.bufferCompressionPercent
    )
  const [contractVatRatePercent, setContractVatRatePercent] =
    React.useState<number>(0)
  const [invoiceMethod] = React.useState<InvoiceMethod>("BY_INSTALLMENT")

  // Danh mục MỐC BÀN GIAO KỸ THUẬT (Scope Milestones - Limit & Target tự tính từ Phân bổ tiền & Credit Y)
  const [scopeRows, setScopeRows] = React.useState<DraftScopeRow[]>(() =>
    distributeScopeLimitsAndTargets(
      INITIAL_DRAFT_SCOPE_ROWS,
      INITIAL_DRAFT_FINANCIAL_PARAMS
    )
  )

  // Lộ trình ĐỢT THANH TOÁN (Payment Tranches - hỗ trợ liên kết 1-1 hoặc N-1 nhiều Mốc)
  const [installments, setInstallments] = React.useState<DraftInstallmentRow[]>([
    {
      id: "d-1",
      name: "Đợt 1: Tạm ứng trước khi bắt đầu dự án",
      percentage: 0,
      dueDate: "",
      linkedMilestoneId: "",
      linkedMilestoneIds: [],
      triggerMilestoneName: "Thanh toán tạm ứng trước khi bắt đầu dự án",
    },
  ])

  const activeContract = null as ContractProject | null
  const detailMetrics = null as ReturnType<typeof calculateContractMetrics> | null
  const kickoffEval = null as ReturnType<typeof evaluateKickoffChecklist> | null

  // Tự động đồng bộ Checklist Pre-Project theo dữ liệu thực tế nhập trên Form
  React.useEffect(() => {
    if (!isCreateMode) return
    const hasDrive = Boolean(googleDriveUrlDraft.trim())
    const hasScope = scopeRows.length > 0
    const hasTimeline = Boolean(startDate && expectedEndDate)
    const totalEst = scopeRows.reduce(
      (acc, r) => acc + Number(r.estimatedMandays ?? 0),
      0
    )
    setDraftChecklist((prev) => ({
      ...prev,
      driveRootCreated: hasDrive,
      driveTeamDocCreated: hasDrive,
      driveSharedDocCreated: hasDrive,
      drivePermissionsGranted: hasDrive,
      pmConfirmedScope: hasScope,
      kickoffTimelineConfirmed: hasTimeline,
      kickoffDate: startDate || prev.kickoffDate,
      handoverEstimateConfirmed: totalEst > 0,
      handoverEstimateMandays: 0,
    }))
  }, [isCreateMode, googleDriveUrlDraft, scopeRows, startDate, expectedEndDate])

  const apiCustomerOptions = apiCustomerOptionsQuery.data?.data || []
  const apiAllUsers = React.useMemo(
    () => (apiAllUsersQuery.data?.data || []).filter((u) => Boolean(u.full_name)),
    [apiAllUsersQuery.data]
  )
  const apiPmOptions = React.useMemo(() => {
    const pms = apiAllUsers.filter((u) => u.role === "PM")
    const others = apiAllUsers.filter((u) => u.role !== "PM")
    return [...pms, ...others]
  }, [apiAllUsers])

  const realUserSelectOptions = React.useMemo(() => {
    const seen = new Set<string>()
    const list: Array<{ value: string; label: string }> = []
    apiPmOptions.forEach((u) => {
      const name = String(u.full_name || "").trim()
      if (name && !seen.has(name)) {
        seen.add(name)
        list.push({
          value: name,
          label: `${name}${u.role ? ` (${u.role})` : ""}`,
        })
      }
    })
    ;[pmOwner, ...scopeRows.map((r) => r.ownerPic)].forEach((existingName) => {
      const clean = (existingName || "").trim()
      if (clean && !seen.has(clean)) {
        seen.add(clean)
        list.push({ value: clean, label: clean })
      }
    })
    return list
  }, [apiPmOptions, pmOwner, scopeRows])

  const syncedRealUsersRef = React.useRef(false)
  React.useEffect(() => {
    if (!isCreateMode || syncedRealUsersRef.current || apiPmOptions.length === 0) {
      return
    }
    syncedRealUsersRef.current = true
    const defaultPmName = String(apiPmOptions[0]?.full_name || "").trim()
    if (defaultPmName) {
      setPmOwner((prev) => prev || defaultPmName)
      setScopeRows((prev) =>
        prev.map((row, idx) => {
          const pickedUser =
            apiPmOptions[idx % apiPmOptions.length]?.full_name || defaultPmName
          return {
            ...row,
            ownerPic: String(pickedUser).trim() || defaultPmName,
          }
        })
      )
    }
  }, [isCreateMode, apiPmOptions])

  React.useEffect(() => {
    if (!canQueryRealApi) return
    if (apiCustomerOptions.length > 0) {
      const existsInApi = apiCustomerOptions.some((c) => c.customer_id === customerId)
      if (!existsInApi && apiCustomerOptions[0]?.customer_id) {
        setCustomerId(apiCustomerOptions[0].customer_id)
      }
    } else {
      setCustomerId("")
    }
  }, [canQueryRealApi, apiCustomerOptions, customerId])

  const selectedCustomerDetailQuery = useGetApiV1CustomersId(customerId || "", {
    query: { enabled: canQueryRealApi && Boolean(customerId) },
  })

  const selectedCustomerObj = React.useMemo(() => {
    const matched = apiCustomerOptions.find((c) => c.customer_id === customerId)
    const detail = selectedCustomerDetailQuery.data?.data
    return {
      id: detail?.customer_id || matched?.customer_id || "",
      companyName: detail?.name || matched?.name || "Chưa chọn khách hàng",
      taxCode: detail?.tax_code || matched?.tax_code || "—",
      techContact: {
        name: detail?.tech_contact?.name || "Chưa cập nhật",
        phone: detail?.tech_contact?.phone || "—",
        email: detail?.tech_contact?.email || "",
      },
      accountingContact: {
        name: detail?.accounting_contact?.name || "Chưa cập nhật",
        phone: detail?.accounting_contact?.phone || "",
        email: detail?.accounting_contact?.email || "—",
      },
    }
  }, [apiCustomerOptions, customerId, selectedCustomerDetailQuery.data])

  React.useEffect(() => {
    const detail = selectedCustomerDetailQuery.data?.data
    setEditTechName(detail?.tech_contact?.name || "")
    setEditTechPhone(detail?.tech_contact?.phone || "")
    setEditTechEmail(detail?.tech_contact?.email || "")
    setEditAccName(detail?.accounting_contact?.name || "")
    setEditAccPhone(detail?.accounting_contact?.phone || "")
    setEditAccEmail(detail?.accounting_contact?.email || "")
    setIsEditingContacts(false)
  }, [customerId, selectedCustomerDetailQuery.data])

  const handleSaveCustomerContacts = async () => {
    if (!customerId) {
      toast.error("Vui lòng chọn khách hàng trước khi lưu thông tin đầu mối")
      return
    }
    if (!canQueryRealApi) {
      toast.error("Vui lòng đăng nhập để cập nhật khách hàng")
      return
    }
    try {
      const detail = selectedCustomerDetailQuery.data?.data
      await updateCustomerMutation.mutateAsync({
        id: customerId,
        data: {
          tech_contact: {
            name: editTechName.trim(),
            title: detail?.tech_contact?.title || "Đầu mối Kỹ thuật",
            phone: editTechPhone.trim(),
            email: editTechEmail.trim(),
          },
          accounting_contact: {
            name: editAccName.trim(),
            title: detail?.accounting_contact?.title || "Đầu mối Kế toán",
            phone: editAccPhone.trim(),
            email: editAccEmail.trim(),
          },
        },
      })
      queryClient.invalidateQueries({
        queryKey: [`/api/v1/customers/${customerId}`],
      })
      queryClient.invalidateQueries({ queryKey: ["/api/v1/customers"] })
      queryClient.invalidateQueries({ queryKey: ["/api/v1/customers/options"] })
      setIsEditingContacts(false)
      toast.success("Đã cập nhật Đầu mối Kỹ thuật & Đầu mối Kế toán vào hồ sơ khách hàng!")
    } catch {
      toast.error("Không thể cập nhật thông tin đầu mối khách hàng")
    }
  }

  const displayedDocuments: ProjectDocument[] = React.useMemo(() => {
    if (isCreateMode) return draftDocs
    if (activeContract?.documents && activeContract.documents.length > 0) {
      return activeContract.documents
    }
    if (!activeContract) return []
    return [
      {
        id: `default-doc-1-${activeContract.id}`,
        fileName: `${activeContract.contractCode.replace(/\//g, "-")}-Ban-scan-HD.pdf`,
        fileSize: "3.1 MB",
        category: "CONTRACT_SCAN",
        uploadedAt: activeContract.signedDate,
        uploadedBy: activeContract.amOwner || user?.full_name || "AM",
      },
      {
        id: `default-doc-2-${activeContract.id}`,
        fileName: `${activeContract.contractCode.replace(/\//g, "-")}-Phu-luc-Scope-SRS.pdf`,
        fileSize: "1.9 MB",
        category: "SCOPE_SRS",
        uploadedAt: activeContract.signedDate,
        uploadedBy: activeContract.amOwner || user?.full_name || "AM",
      },
    ]
  }, [isCreateMode, draftDocs, activeContract])

  const createTaxBreakdown = React.useMemo(
    () => computeContractTaxWithRate(scopeRows, contractVatRatePercent),
    [scopeRows, contractVatRatePercent]
  )

  const baseContractValue = isCreateMode
    ? createTaxBreakdown.grandTotalWithTax
    : activeContract?.baseContractValue || 0

  const effectiveRate = isCreateMode
    ? standardMandayRate
    : activeContract
      ? getEffectiveMandayRate(activeContract)
      : 0

  const effectiveFixedCost = isCreateMode
    ? Number(((baseContractValue * fixedCostPercent) / 100).toFixed(4))
    : activeContract?.fixedCostAllocation || 0

  const effectiveSalesComm = isCreateMode
    ? Number(((baseContractValue * salesCommissionPercent) / 100).toFixed(4))
    : activeContract?.salesCommissionAmount || 0

  const effectiveRiskPercent = isCreateMode
    ? riskReservePercent
    : activeContract?.riskReservePercent || 25

  const totalDeductionPercent = Number(
    (fixedCostPercent + salesCommissionPercent + effectiveRiskPercent).toFixed(2)
  )

  const riskReserveAmount = Number(
    ((baseContractValue * effectiveRiskPercent) / 100).toFixed(4)
  )
  const creditY = Math.max(
    0,
    Number(
      (
        baseContractValue -
        (effectiveFixedCost + effectiveSalesComm + riskReserveAmount)
      ).toFixed(4)
    )
  )

  const formatExactMoney = React.useCallback(
    (amount: number) => {
      if (hidePrice) return "•••••••• đ"
      const clean = Number(Number(amount || 0).toFixed(4))
      return `${clean.toLocaleString("vi-VN", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 4,
      })} đ`
    },
    [hidePrice]
  )

  const displayedScopeRows: DraftScopeRow[] = isCreateMode
    ? scopeRows
    : (activeContract?.scopeItems || []).map((s) => {
      const m4 = getMilestoneFourMetrics(s, activeContract!)
      return {
        id: s.id,
        code: s.code,
        title: s.title,
        ownerPic: s.ownerPic || activeContract?.pmOwner || "PM Dự án",
        startDate: s.startDate || activeContract?.startDate || "",
        dueDate: s.dueDate || activeContract?.expectedEndDate || "",
        amountBeforeVat: s.amountBeforeVat,
        vatCategory: s.vatCategory,
        limitMandays: m4.limitMandays,
        targetMandays: m4.targetMandays,
        estimatedMandays: m4.estimateMandays,
        handoverEstimatedMandays: s.handoverEstimatedMandays ?? 2,
      }
    })

  const displayedTaxBreakdown = React.useMemo(
    () =>
      isCreateMode
        ? createTaxBreakdown
        : computeContractTaxWithRate(displayedScopeRows, activeContract?.vatRatePercent),
    [isCreateMode, createTaxBreakdown, displayedScopeRows, activeContract?.vatRatePercent]
  )

  const totalScopeLimitMd = exact2(
    displayedScopeRows.reduce((s, r) => s + Number(r.limitMandays || 0), 0)
  )
  const totalScopeTargetMd = exact2(
    displayedScopeRows.reduce((s, r) => s + Number(r.targetMandays || 0), 0)
  )
  const totalScopeEstimatedMd = exact2(
    displayedScopeRows.reduce((s, r) => s + Number(r.estimatedMandays || 0), 0)
  )
  const totalHandoverEstimatedMd = exact2(
    displayedScopeRows.reduce(
      (s, r) => s + Number(r.handoverEstimatedMandays || 0),
      0
    )
  )

  const allowedCreateMaxMandays =
    effectiveRate > 0 ? exact2(creditY / effectiveRate) : 0
  const allowedTotalMaxMandays = isCreateMode
    ? allowedCreateMaxMandays
    : exact2(
        (effectiveRate > 0
          ? exact2(
              Math.max(
                0,
                (detailMetrics?.baseInternalCreditVnd || 0) / effectiveRate
              )
            )
          : 0) + (activeContract?.upsellAddedMandays || 0)
      )

  const maxMandays = isCreateMode
    ? totalScopeLimitMd
    : detailMetrics?.totalMaxMandays || 0

  const amTargetMandays = isCreateMode
    ? totalScopeTargetMd
    : detailMetrics?.effectiveTargetMandays || activeContract?.amTargetMandays || 0

  const amBufferMandays = Math.max(0, exact2(maxMandays - amTargetMandays))

  const applyFinancialRecalc = (
    nextRows: DraftScopeRow[],
    overrides?: Partial<CreditParams>
  ) => {
    const params: CreditParams = {
      fixedCostPercent,
      salesCommissionPercent,
      riskReservePercent,
      standardMandayRate,
      bufferCompressionPercent,
      contractVatRatePercent,
      ...overrides,
    }
    setScopeRows(distributeScopeLimitsAndTargets(nextRows, params))
  }

  const syncRateFromCreditAndRows = (
    nextRows: DraftScopeRow[],
    overrides?: Partial<CreditParams>
  ) => {
    const params: CreditParams = {
      fixedCostPercent,
      salesCommissionPercent,
      riskReservePercent,
      standardMandayRate,
      bufferCompressionPercent,
      contractVatRatePercent,
      ...overrides,
    }
    const { creditY: nextCreditY } = computeAllowedContractMaxMandays(nextRows, params)
    const nextTotalLimit = nextRows.reduce(
      (sum, r) => sum + Math.max(0, Number(r.limitMandays || 0)),
      0
    )
    if (nextTotalLimit > 0 && nextCreditY > 0) {
      setStandardMandayRate(Number((nextCreditY / nextTotalLimit).toFixed(2)))
    } else {
      setStandardMandayRate(0)
    }
  }

  const handleRecalcMandayRateByLimit = () => {
    if (totalScopeLimitMd <= 0) {
      toast.error("Tổng Limit các Mốc phải lớn hơn 0 MD để tính Đơn giá 1 MD")
      return
    }
    if (creditY <= 0) {
      toast.error("Credit Y đang ≤ 0 VNĐ — vui lòng kiểm tra lại giá trị HĐ và các khoản khấu trừ")
      return
    }
    const nextRate = Number((creditY / totalScopeLimitMd).toFixed(2))
    if (nextRate <= 0) {
      toast.error(
        "Đơn giá quy đổi phải lớn hơn 0 đ/MD. Vui lòng kiểm tra lại Limit hoặc Credit Y."
      )
      return
    }
    setStandardMandayRate(nextRate)
    toast.success(
      `Đã tính lại Đơn giá 1 MD = ${formatExactMoney(nextRate)}/MD (${formatExactMoney(creditY)} ÷ ${totalScopeLimitMd} MD)`
    )
  }

  const handleCompressionPercentChange = (nextPct: number) => {
    const clampedPct = Math.min(100, Math.max(50, Number(nextPct) || 80))
    setBufferCompressionPercent(clampedPct)
    if (isCreateMode) {
      setScopeRows((prev) =>
        prev.map((row) => ({
          ...row,
          targetMandays: computeCompressedTarget(row.limitMandays, clampedPct),
        }))
      )
    }
  }

  const totalInstallmentPercent = exact2(
    isCreateMode
      ? installments.reduce((sum, i) => sum + Number(i.percentage || 0), 0)
      : (activeContract?.installments || []).reduce(
          (sum, i) => sum + Number(i.percentage || 0),
          0
        )
  )

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const sizeMb = `${Math.max(0.1, file.size / (1024 * 1024)).toFixed(1)} MB`

    let uploadedUrl: string | undefined
    let uploadedFileId: string | undefined
    if (canQueryRealApi) {
      try {
        const res = await uploadFileMutation.mutateAsync({
          data: {
            file,
            contract_id: !isCreateMode && activeContract ? activeContract.id : undefined,
            category: uploadCategory,
          },
        })
        uploadedFileId = res?.data?.file_id
        uploadedUrl =
          res?.data?.url ||
          (uploadedFileId ? `/api/v1/files/${uploadedFileId}` : undefined)
      } catch {
        toast.error(`Không thể tải tệp "${file.name}" lên máy chủ`)
        e.target.value = ""
        return
      }
    }

    setDraftDocs((prev) => [
      ...prev,
      {
        id: `doc-${Date.now()}`,
        fileName: file.name,
        fileSize: sizeMb,
        category: uploadCategory,
        uploadedAt: new Date().toISOString().slice(0, 10),
        uploadedBy: user?.full_name || "AM",
        url: uploadedUrl,
        fileId: uploadedFileId,
      },
    ])
    toast.success(
      uploadedUrl
        ? `Đã tải tài liệu "${file.name}" lên máy chủ!`
        : `Đã đính kèm tài liệu "${file.name}"!`
    )
    e.target.value = ""
  }

  const handleRemoveDoc = (docId: string) => {
    setDraftDocs((prev) => prev.filter((d) => d.id !== docId))
  }

  const handleAddScopeRow = () => {
    const nextIdx = scopeRows.length + 1
    const prevRow = scopeRows[scopeRows.length - 1]
    const defaultStartDate = prevRow?.dueDate || startDate
    const defaultDueDate =
      expectedEndDate && (!defaultStartDate || expectedEndDate >= defaultStartDate)
        ? expectedEndDate
        : defaultStartDate
    const nextRows: DraftScopeRow[] = [
      ...scopeRows,
      {
        id: `s-${Date.now()}`,
        code: `MỐC-0${nextIdx}`,
        title: "",
        ownerPic: pmOwner || "",
        startDate: defaultStartDate || "",
        dueDate: defaultDueDate || "",
        amountBeforeVat: 0,
        vatCategory: "NON_VAT",
        limitMandays: 0,
        targetMandays: 0,
        estimatedMandays: 0,
        handoverEstimatedMandays: 0,
      },
    ]
    setScopeRows(nextRows)
    syncRateFromCreditAndRows(nextRows)
  }

  const advanceInstallmentPercent = Math.min(
    100,
    Math.max(0, Number(installments[0]?.percentage || 0))
  )
  const remainingPercentAfterAdvance = Math.max(
    0,
    100 - advanceInstallmentPercent
  )

  const scopeWeightsPercent = React.useMemo(
    () => computeScopeWeightsPercent(scopeRows, remainingPercentAfterAdvance),
    [scopeRows, remainingPercentAfterAdvance]
  )

  const scopeWeightById = React.useMemo(() => {
    const map = new Map<string, number>()
    scopeRows.forEach((r, idx) => {
      map.set(r.id, scopeWeightsPercent[idx] ?? 0)
    })
    return map
  }, [scopeRows, scopeWeightsPercent])

  const handleSyncInstallmentsFromMilestones = () => {
    if (scopeRows.length === 0) {
      toast.error("Chưa có Mốc bàn giao ở Bước 2 để đồng bộ")
      return
    }
    const existingAdvance = installments[0]
    const keepAdvancePct =
      existingAdvance &&
      Number(existingAdvance.percentage || 0) > 0 &&
      Number(existingAdvance.percentage || 0) < 100
        ? Number(existingAdvance.percentage)
        : 30
    const synced = buildInstallmentsFromScopeRows(
      scopeRows,
      startDate,
      expectedEndDate,
      {
        advancePercent: keepAdvancePct,
        advanceName:
          existingAdvance?.name &&
          !/^Đợt 1:\s*MỐC-/.test(existingAdvance.name.trim())
            ? existingAdvance.name
            : "Đợt 1: Tạm ứng trước khi bắt đầu dự án",
        advanceDueDate: existingAdvance?.dueDate || startDate,
      }
    )
    setInstallments(synced)
    toast.success(
      `Đã đồng bộ Đợt 1 Tạm ứng (${keepAdvancePct}%) + ${scopeRows.length} Đợt theo Mốc Bước 2 (${100 - keepAdvancePct}%) — Tổng 100%`
    )
  }

  const handleAddInstallmentRow = () => {
    const currentSum = totalInstallmentPercent
    const suggestedRemaining = Math.max(0, 100 - currentSum)
    const nextIndex = installments.length + 1
    const usedIds = new Set(
      installments.flatMap((inst) =>
        inst.linkedMilestoneIds.length > 0
          ? inst.linkedMilestoneIds
          : inst.linkedMilestoneId
            ? [inst.linkedMilestoneId]
            : []
      )
    )
    const nextUnlinkedScope = scopeRows.find((s) => !usedIds.has(s.id))
    const pickedScope = nextUnlinkedScope || scopeRows[0]
    const pickedId = pickedScope?.id || ""
    const pickedWeight = pickedId ? (scopeWeightById.get(pickedId) ?? 0) : 0
    const nextPct =
      suggestedRemaining > 0
        ? nextUnlinkedScope && pickedWeight > 0 && pickedWeight <= suggestedRemaining
          ? pickedWeight
          : suggestedRemaining
        : 0
    const cleanTitle = pickedScope?.title?.trim() || ""
    setInstallments([
      ...installments,
      {
        id: `d-${Date.now()}`,
        name: pickedScope
          ? `Đợt ${nextIndex}: ${pickedScope.code}${cleanTitle ? ` — ${cleanTitle}` : ""}`
          : `Đợt ${nextIndex}`,
        percentage: nextPct,
        dueDate: pickedScope?.dueDate || expectedEndDate || "",
        linkedMilestoneId: pickedId,
        linkedMilestoneIds: pickedId ? [pickedId] : [],
        triggerMilestoneName: pickedScope
          ? `Hoàn thành ${pickedScope.code}${cleanTitle ? ` (${cleanTitle})` : ""}`
          : `Hoàn thành Mốc liên kết đợt ${nextIndex}`,
      },
    ])
  }

  const handleQuickCreateCustomer = async () => {
    if (!newCustName.trim() || !newCustTax.trim()) {
      toast.error("Vui lòng nhập Tên công ty và Mã số thuế")
      return
    }
    if (!canQueryRealApi) {
      toast.error("Vui lòng đăng nhập để tạo khách hàng")
      return
    }
    try {
      const res = await createCustomerMutation.mutateAsync({
        data: {
          name: newCustName.trim(),
          tax_code: newCustTax.trim(),
          industry: "Doanh nghiệp",
          address: "TP. Hồ Chí Minh",
          tech_contact: {
            name: newCustTechName.trim() || "Đại diện Kỹ thuật",
            title: "IT Manager",
            phone: newCustTechPhone.trim(),
            email: "",
          },
          accounting_contact: {
            name: newCustAccName.trim() || "Phòng Kế toán",
            title: "Kế toán thanh toán",
            phone: "",
            email: newCustAccEmail.trim(),
          },
        },
      })
      if (res?.data?.customer_id) {
        setCustomerId(res.data.customer_id)
      }
      queryClient.invalidateQueries({ queryKey: ["/api/v1/customers/options"] })
      queryClient.invalidateQueries({ queryKey: ["/api/v1/customers"] })
      toast.success(`Đã tạo khách hàng "${newCustName.trim()}" vào CSDL`)
      setNewCustomerModalOpen(false)
      setNewCustName("")
      setNewCustTax("")
      setNewCustTechName("")
      setNewCustTechPhone("")
      setNewCustAccName("")
      setNewCustAccEmail("")
    } catch {
      toast.error("Không thể tạo khách hàng (trùng MST hoặc dữ liệu không hợp lệ)")
    }
  }

  const handleCreateContractSubmit = async () => {
    if (!contractCode.trim() || !contractName.trim()) {
      toast.error("Vui lòng nhập Mã hợp đồng và Tên hợp đồng/dự án")
      return
    }
    if (!startDate || !expectedEndDate) {
      toast.error("Vui lòng chọn Ngày bắt đầu và Ngày kết thúc dự kiến")
      return
    }
    const emptyTitleScope = scopeRows.find((r) => !r.title.trim())
    if (emptyTitleScope) {
      toast.error(
        `Vui lòng nhập Tên hạng mục cho ${emptyTitleScope.code || "Mốc bàn giao"}`
      )
      return
    }
    if (standardMandayRate <= 0) {
      toast.error("Đơn giá 1 Manday chuẩn phải lớn hơn 0 VNĐ")
      return
    }
    if (totalScopeLimitMd > allowedCreateMaxMandays) {
      toast.error(
        `Tổng Limit các Mốc (${totalScopeLimitMd} MD) vượt quá trần Credit Y / Đơn giá (${allowedCreateMaxMandays} MD)! Vui lòng giảm Limit hoặc tăng giá trị HĐ.`
      )
      return
    }
    const invalidTargetRow = scopeRows.find(
      (r) => Number(r.targetMandays) > Number(r.limitMandays)
    )
    if (invalidTargetRow) {
      toast.error(
        `Mức giao PM (Target) của ${invalidTargetRow.code} (${invalidTargetRow.targetMandays} MD) không được vượt Limit (${invalidTargetRow.limitMandays} MD)!`
      )
      return
    }
    const invalidDateRow = scopeRows.find(
      (r) => r.startDate && r.dueDate && r.dueDate < r.startDate
    )
    if (invalidDateRow) {
      toast.error(
        `${invalidDateRow.code}: Ngày kết thúc (${formatDateVi(invalidDateRow.dueDate)}) không được nhỏ hơn Ngày bắt đầu (${formatDateVi(invalidDateRow.startDate)})!`
      )
      return
    }
    if (!installments[0] || Number(installments[0].percentage || 0) <= 0) {
      toast.error(
        "Bắt buộc phải có Đợt 1 Tạm ứng (> 0%) ngay sau khi ký HĐ để kiểm soát điều kiện bắt đầu dự án!"
      )
      return
    }
    if (totalInstallmentPercent !== 100) {
      toast.error(
        `Tổng tỉ lệ các đợt thanh toán đang là ${totalInstallmentPercent}%. Vui lòng điều chỉnh đủ 100%!`
      )
      return
    }

    if (!canQueryRealApi) {
      toast.error("Vui lòng đăng nhập để tạo Hợp đồng")
      return
    }
    if (!customerId) {
      toast.error("Vui lòng chọn hoặc tạo mới một Khách hàng trước khi lập Hợp đồng")
      return
    }
    try {
      const matchedPm = apiPmOptions.find(
        (p) => p.user_id === pmOwner || p.full_name === pmOwner
      )
      const createdRes = await createContractMutation.mutateAsync({
        data: {
          code: contractCode.trim(),
          name: contractName.trim(),
          customer_id: customerId,
          owner_pm_id: matchedPm?.user_id || null,
          signed_date: new Date().toISOString().slice(0, 10),
          start_date: startDate,
          end_date: expectedEndDate,
          check_cycle_days: 2,
          fixed_cost_allocation: exact2(effectiveFixedCost),
          sales_commission_amount: exact2(effectiveSalesComm),
          risk_reserve_percent: riskReservePercent,
          standard_manday_rate: standardMandayRate,
          compression_ratio: bufferCompressionPercent / 100,
          vat_rate_percent: contractVatRatePercent,
          invoice_method: invoiceMethod,
          drive_root_url: googleDriveUrlDraft,
          kickoff_checklist: {
            ...draftChecklist,
            handoverEstimateMandays: 0,
          },
          scope_items: scopeRows.map((r, idx) => ({
            temp_key: r.id,
            code: r.code || `MỐC-0${idx + 1}`,
            title: r.title || `Mốc bàn giao #${idx + 1}`,
            owner_pic: r.ownerPic || pmOwner,
            amount_before_vat: Number(r.amountBeforeVat) || 0,
            vat_category: r.vatCategory,
            limit_mandays: Math.max(0, Number(r.limitMandays ?? 0)),
            target_mandays: Math.max(0, Number(r.targetMandays ?? 0)),
            estimated_mandays: Math.max(0, Number(r.estimatedMandays ?? 0)),
            handover_estimated_mandays: 0,
            start_date: r.startDate || null,
            due_date: r.dueDate || null,
          })),
          installments: installments.map((inst, idx) => ({
            code: `DOT-${idx + 1}`,
            label: inst.name,
            trigger_type: idx === 0 ? "ADVANCE" : "MILESTONE",
            percentage: Number(inst.percentage || 0),
            due_date: inst.dueDate || null,
            linked_milestone_keys:
              idx === 0
                ? []
                : inst.linkedMilestoneIds.length > 0
                  ? inst.linkedMilestoneIds
                  : inst.linkedMilestoneId
                    ? [inst.linkedMilestoneId]
                    : [],
          })),
        },
      })
      const createdId = createdRes?.data?.contract_id
      if (createdId && draftDocs.length > 0) {
        await Promise.allSettled(
          draftDocs
            .filter((d) => Boolean(d.url))
            .map((d) =>
              addContractDocumentMutation.mutateAsync({
                id: createdId,
                data: {
                  doc_type: d.category,
                  title: d.fileName,
                  url: d.url!,
                  file_id: d.fileId || null,
                  file_size: d.fileSize || null,
                },
              })
            )
        )
      }
      queryClient.invalidateQueries({ queryKey: ["/api/v1/contracts"] })
      toast.success(`Đã khởi tạo hợp đồng "${contractCode.trim()}" lên máy chủ!`)
      if (createdId) {
        openContractDetail(createdId)
      } else {
        setActiveScreen("contracts")
      }
    } catch (err) {
      const axiosErr = err as {
        response?: { data?: { errors?: Array<{ message?: string }> } }
      }
      toast.error(
        axiosErr?.response?.data?.errors?.[0]?.message ||
        "Không thể khởi tạo hợp đồng trên máy chủ"
      )
    }
  }

  const effectiveChecklist: PreKickoffChecklist = draftChecklist

  const handleToggleChecklistField = (patch: Partial<PreKickoffChecklist>) => {
    setDraftChecklist((prev) => ({ ...prev, ...patch }))
  }

  const draftChecklistCompletedCount = [
    effectiveChecklist.driveRootCreated &&
    effectiveChecklist.driveTeamDocCreated &&
    effectiveChecklist.driveSharedDocCreated &&
    effectiveChecklist.drivePermissionsGranted,
    effectiveChecklist.pmConfirmedScope,
    effectiveChecklist.kickoffTimelineConfirmed,
    effectiveChecklist.handoverEstimateConfirmed,
  ].filter(Boolean).length

  const step1MissingReasons: string[] = []
  if (!customerId) step1MissingReasons.push("Khách hàng")
  if (!contractCode.trim()) step1MissingReasons.push("Mã HĐ")
  if (!contractName.trim()) step1MissingReasons.push("Tên dự án")
  if (!startDate) step1MissingReasons.push("Ngày bắt đầu")
  if (!expectedEndDate) {
    step1MissingReasons.push("Ngày kết thúc")
  } else if (startDate && expectedEndDate < startDate) {
    step1MissingReasons.push("Ngày kết thúc phải >= Ngày bắt đầu")
  }
  const isStep1Valid = step1MissingReasons.length === 0

  const step2MissingReasons: string[] = []
  if (scopeRows.length === 0) step2MissingReasons.push("Ít nhất 1 Mốc bàn giao")
  if (scopeRows.some((r) => !r.title.trim())) {
    step2MissingReasons.push("Tên hạng mục của các Mốc")
  }
  if (standardMandayRate <= 0) step2MissingReasons.push("Đơn giá 1 MD > 0")
  if (displayedTaxBreakdown.grandTotalWithTax <= 0 && totalScopeLimitMd <= 0) {
    step2MissingReasons.push("Phân bổ tiền / Limit MD > 0")
  }
  if (totalScopeLimitMd > allowedCreateMaxMandays) {
    step2MissingReasons.push(
      `Tổng Limit vượt trần Credit Y (${totalScopeLimitMd}/${allowedCreateMaxMandays} MD)`
    )
  }
  if (scopeRows.some((r) => Number(r.targetMandays) > Number(r.limitMandays))) {
    step2MissingReasons.push("Target không được vượt Limit")
  }
  if (scopeRows.some((r) => Boolean(r.startDate && r.dueDate && r.dueDate < r.startDate))) {
    step2MissingReasons.push("Hạn Mốc: Đến ngày phải >= Từ ngày")
  }
  const isStep2Valid = isStep1Valid && step2MissingReasons.length === 0

  const step3MissingReasons: string[] = []
  if (!installments[0] || Number(installments[0].percentage || 0) <= 0) {
    step3MissingReasons.push("Đợt 1 tạm ứng > 0%")
  }
  if (totalInstallmentPercent !== 100) {
    step3MissingReasons.push(`Tổng đợt thanh toán phải đủ 100% (hiện ${totalInstallmentPercent}%)`)
  }
  if (installments.some((d) => !d.name.trim())) {
    step3MissingReasons.push("Tên các đợt thanh toán")
  }
  const isStep3Valid = isStep1Valid && isStep2Valid && step3MissingReasons.length === 0

  const canAccessStep2 = isStep1Valid
  const canAccessStep3 = isStep1Valid && isStep2Valid

  const handleGoToStep = (nextStep: 1 | 2 | 3) => {
    if (nextStep === 2 && !canAccessStep2) {
      toast.error(
        `Bước 2 đang khóa — Vui lòng hoàn thành Bước 1 trước (thiếu: ${step1MissingReasons.join(", ")})`
      )
      return
    }
    if (nextStep === 3 && !canAccessStep3) {
      toast.error(
        !canAccessStep2
          ? "Bước 3 đang khóa — Vui lòng hoàn thành Bước 2 trước"
          : `Bước 3 đang khóa — Vui lòng hoàn thành Bước 2 trước (thiếu: ${step2MissingReasons.join(", ")})`
      )
      return
    }
    if (nextStep === 2 && isCreateMode && (startDate || expectedEndDate)) {
      setScopeRows((prev) =>
        prev.map((row, index) =>
          index === 0 && !row.startDate && !row.dueDate
            ? {
                ...row,
                startDate: startDate || "",
                dueDate: expectedEndDate || "",
              }
            : row
        )
      )
    }
    if (nextStep === 3 && isCreateMode && scopeRows.length > 0) {
      const existingAdvance = installments[0]
      const keepAdvancePct =
        existingAdvance &&
        Number(existingAdvance.percentage || 0) > 0 &&
        Number(existingAdvance.percentage || 0) < 100
          ? Number(existingAdvance.percentage)
          : 30
      const keepAdvanceName =
        existingAdvance?.name &&
        !/^Đợt 1:\s*MỐC-/.test(existingAdvance.name.trim())
          ? existingAdvance.name
          : "Đợt 1: Tạm ứng trước khi bắt đầu dự án"
      const keepAdvanceDueDate = existingAdvance?.dueDate || startDate

      setInstallments(
        buildInstallmentsFromScopeRows(scopeRows, startDate, expectedEndDate, {
          advancePercent: keepAdvancePct,
          advanceName: keepAdvanceName,
          advanceDueDate: keepAdvanceDueDate,
        })
      )
    }
    setWizardStep(nextStep)
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" })
    }
  }

  const handleNextStep = () => {
    if (wizardStep === 1) {
      if (!isStep1Valid) {
        toast.error(
          `Vui lòng hoàn thành Bước 1 trước khi sang Bước 2 (thiếu: ${step1MissingReasons.join(", ")})`
        )
        return
      }
      handleGoToStep(2)
      return
    }
    if (wizardStep === 2) {
      if (!isStep2Valid) {
        toast.error(
          `Vui lòng hoàn thành Bước 2 trước khi sang Bước 3 (thiếu: ${step2MissingReasons.join(", ")})`
        )
        return
      }
      handleGoToStep(3)
    }
  }

  const wizardSteps: Array<{
    step: 1 | 2 | 3
    title: string
    subtitle: string
    badge: string
    isReady: boolean
    isLocked: boolean
    lockReason?: string
    hasWarning?: boolean
  }> = [
      {
        step: 1,
        title: "1. Hồ sơ Hợp đồng & Tài liệu",
        subtitle: "Khách hàng, mã HĐ, lộ trình ngày, PM tổng & Drive",
        badge: isStep1Valid
          ? selectedCustomerObj.companyName
          : `Thiếu: ${step1MissingReasons.slice(0, 2).join(", ")}${step1MissingReasons.length > 2 ? "..." : ""}`,
        isReady: isStep1Valid,
        isLocked: false,
        hasWarning: !isStep1Valid,
      },
      {
        step: 2,
        title: "2. Mốc Bàn Giao & Tài Chính",
        subtitle: "Phân bổ tiền, Credit Y, 4 chỉ số & thuế VAT",
        badge: !canAccessStep2
          ? "Khóa — Hoàn thành Bước 1 trước"
          : roleView === "PM"
            ? `${scopeRows.length} mốc • Target ${totalScopeTargetMd} MD`
            : `${scopeRows.length} mốc • ${totalScopeLimitMd}/${allowedCreateMaxMandays} MD`,
        isReady: isStep2Valid,
        isLocked: !canAccessStep2,
        lockReason: !canAccessStep2
          ? `Hoàn thành Bước 1 để mở khóa (thiếu: ${step1MissingReasons.join(", ")})`
          : undefined,
        hasWarning: canAccessStep2 && !isStep2Valid,
      },
      {
        step: 3,
        title: "3. Thanh Toán & Rà Soát Kick-off",
        subtitle: "Lộ trình đợt thu tiền (100%) & Checklist trước Start",
        badge: !canAccessStep3
          ? "Khóa — Hoàn thành Bước 2 trước"
          : `TT ${totalInstallmentPercent}% • Checklist ${draftChecklistCompletedCount}/4`,
        isReady: isStep3Valid,
        isLocked: !canAccessStep3,
        lockReason: !canAccessStep3
          ? !canAccessStep2
            ? "Hoàn thành Bước 2 để mở khóa"
            : `Hoàn thành Bước 2 để mở khóa (thiếu: ${step2MissingReasons.join(", ")})`
          : undefined,
        hasWarning: canAccessStep3 && !isStep3Valid,
      },
    ]

  return (
    <div className="space-y-5">
      {/* Header cho chế độ Tạo mới Hợp đồng */}
      {isCreateMode && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-1"
              onClick={() => setActiveScreen("dashboard")}
            >
              <IconArrowLeft className="size-3.5" />
              Quay lại
            </Button>
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-foreground">
                Khởi Tạo Hợp Đồng Mới
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Thiết lập lần lượt theo 3 bước gọn gàng — không cuộn ngang, tự động đồng bộ tài chính
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {roleView !== "PM" && (
              <Button
                variant="outline"
                size="sm"
                onClick={togglePriceVisible}
                className="h-9 text-xs gap-1.5"
              >
                {hidePrice ? (
                  <>
                    <IconEye className="size-4 text-primary" />
                    Hiện giá tiền
                  </>
                ) : (
                  <>
                    <IconEyeOff className="size-4 text-muted-foreground" />
                    Ẩn giá tiền (••••)
                  </>
                )}
              </Button>
            )}
            <Button
              onClick={handleCreateContractSubmit}
              disabled={!isStep3Valid || createContractMutation.isPending}
              title={
                !isStep3Valid
                  ? "Cần hoàn thành đủ cả 3 bước (Hồ sơ HĐ → Mốc & Tài chính → Thanh toán 100%) trước khi lưu"
                  : "Lưu Hợp Đồng & Mở Hồ Sơ"
              }
              className="gap-1.5 bg-primary hover:bg-primary/90 text-white h-9 text-xs"
            >
              {!isStep3Valid ? (
                <IconLock className="size-4" />
              ) : (
                <IconDeviceFloppy className="size-4" />
              )}
              {createContractMutation.isPending
                ? "Đang lưu..."
                : "Lưu Hợp Đồng & Mở Hồ Sơ"}
            </Button>
          </div>
        </div>
      )}

      {/* THANH STEPPER 3 BƯỚC + TÓM TẮT TÀI CHÍNH LIVE */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200">
          {wizardSteps.map((item) => {
            const isActive = wizardStep === item.step
            const isPast = wizardStep > item.step
            return (
              <button
                key={item.step}
                type="button"
                disabled={item.isLocked}
                title={item.lockReason}
                onClick={() => handleGoToStep(item.step)}
                className={cn(
                  "text-left px-4 py-3.5 transition-colors flex items-start gap-3 relative",
                  item.isLocked
                    ? "bg-slate-50/80 opacity-60 cursor-not-allowed"
                    : isActive
                      ? "bg-gradient-to-r from-blue-50 via-indigo-50/50 to-slate-50"
                      : "bg-white hover:bg-slate-50/80"
                )}
              >
                {isActive && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary" />
                )}
                <div
                  className={cn(
                    "size-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 border",
                    item.isLocked
                      ? "bg-slate-100 text-slate-400 border-slate-200"
                      : isActive
                        ? "bg-primary text-white border-primary shadow-xs"
                        : isPast && item.isReady
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : item.hasWarning
                            ? "bg-amber-50 text-amber-800 border-amber-300"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                  )}
                >
                  {item.isLocked ? (
                    <IconLock className="size-3.5" />
                  ) : isPast && item.isReady ? (
                    <IconCheck className="size-4" />
                  ) : (
                    item.step
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div
                    className={cn(
                      "text-xs font-bold truncate",
                      item.isLocked
                        ? "text-slate-400"
                        : isActive
                          ? "text-primary"
                          : "text-slate-900"
                    )}
                  >
                    {item.title}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                    {item.subtitle}
                  </div>
                  <div className="mt-1.5">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold border max-w-full truncate",
                        item.isLocked
                          ? "bg-slate-100 text-slate-500 border-slate-200"
                          : item.hasWarning
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : item.isReady
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-slate-100 text-slate-600 border-slate-200"
                      )}
                    >
                      {item.isLocked && <IconLock className="size-2.5 shrink-0" />}
                      <span className="truncate">{item.badge}</span>
                    </span>
                  </div>
                </div>
              </button>
            )
          })}
        </div>

        {/* Thanh tóm tắt thông số sống giúp AM luôn nắm tổng thể ở cả 3 bước */}
        {roleView !== "PM" && (
          <div className="border-t border-slate-200 bg-slate-50/80 px-4 py-2.5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
            <div>
              <span className="text-[11px] text-slate-500 block">
                Tổng HĐ (gồm VAT {contractVatRatePercent}%)
              </span>
              <strong className="text-slate-900 tabular-nums">
                {formatMoney(displayedTaxBreakdown.grandTotalWithTax)}
              </strong>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">
                Credit Y khả dụng
              </span>
              <strong className="text-slate-900 tabular-nums">
                {formatExactMoney(creditY)}
              </strong>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">
                Đơn giá 1 MD
              </span>
              <strong className="text-slate-900 tabular-nums">
                {effectiveRate > 0
                  ? `${formatExactMoney(effectiveRate)} / MD`
                  : "Tự tính (Credit Y ÷ Limit)"}
              </strong>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">
                Tổng Limit / Target
              </span>
              <strong
                className={cn(
                  "tabular-nums",
                  totalScopeLimitMd > allowedCreateMaxMandays
                    ? "text-red-600"
                    : "text-primary"
                )}
              >
                {totalScopeLimitMd} / {totalScopeTargetMd} MD
              </strong>
              <span className="text-[10px] text-slate-500 ml-1">
                (Trần {allowedCreateMaxMandays})
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">
                Tổng Đợt thanh toán
              </span>
              <strong
                className={cn(
                  "tabular-nums",
                  totalInstallmentPercent === 100
                    ? "text-emerald-700"
                    : "text-amber-700"
                )}
              >
                {totalInstallmentPercent}% / 100%
              </strong>
            </div>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* BƯỚC 1: HỒ SƠ HỢP ĐỒNG, KHÁCH HÀNG (1-N) & LƯU TRỮ TÀI LIỆU           */}
      {/* ===================================================================== */}
      {wizardStep === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Cột trái (7/12): Thông tin hợp đồng & khách hàng */}
          <Card className="lg:col-span-7 shadow-none border bg-card overflow-hidden">
            <CardHeader className="py-3 px-4 border-b border-[#0f234a] bg-gradient-to-r from-[#0f234a] via-[#163468] to-[#1d427d] text-white">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold text-white">
                  1. Định Danh Hợp Đồng &amp; Khách Hàng (1-N)
                </CardTitle>
                {isCreateMode && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs gap-1 bg-white text-[#0f234a] border-white/80 hover:bg-blue-50 font-semibold"
                    onClick={() => setNewCustomerModalOpen(true)}
                  >
                    <IconPlus className="size-3.5" />
                    Khách hàng mới
                  </Button>
                )}
              </div>
            </CardHeader>

            <CardContent className="p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <Label className="text-xs">Khách hàng doanh nghiệp *</Label>
                  {isCreateMode ? (
                    <Select value={customerId} onValueChange={setCustomerId}>
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue placeholder="Chọn khách hàng..." />
                      </SelectTrigger>
                      <SelectContent>
                        {apiCustomerOptions.length > 0 ? (
                          apiCustomerOptions.map((c) => (
                            <SelectItem
                              key={c.customer_id}
                              value={c.customer_id || ""}
                            >
                              {c.name} {c.tax_code ? `(MST: ${c.tax_code})` : ""}
                            </SelectItem>
                          ))
                        ) : (
                          <div className="px-3 py-2 text-xs text-muted-foreground">
                            Chưa có khách hàng nào — hãy bấm &ldquo;+ Khách hàng mới&rdquo;.
                          </div>
                        )}
                      </SelectContent>
                    </Select>
                  ) : (
                    <div className="h-9 px-3 rounded-md border bg-slate-50 flex items-center justify-between text-xs font-medium">
                      <span>{selectedCustomerObj.companyName}</span>
                      <span className="text-muted-foreground font-mono">
                        MST: {selectedCustomerObj.taxCode}
                      </span>
                    </div>
                  )}
                </div>

                {/* 2 Đầu mối Kỹ thuật & Kế toán — cho phép sửa trực tiếp & lưu hồ sơ KH */}
                <div className="sm:col-span-2 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-700">
                      Thông tin Đầu mối Kỹ thuật &amp; Kế toán của Khách hàng
                    </span>
                    {customerId && roleView !== "PM" && (
                      isEditingContacts ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px] px-2.5"
                            disabled={updateCustomerMutation.isPending}
                            onClick={() => {
                              const detail = selectedCustomerDetailQuery.data?.data
                              setEditTechName(detail?.tech_contact?.name || "")
                              setEditTechPhone(detail?.tech_contact?.phone || "")
                              setEditTechEmail(detail?.tech_contact?.email || "")
                              setEditAccName(detail?.accounting_contact?.name || "")
                              setEditAccPhone(detail?.accounting_contact?.phone || "")
                              setEditAccEmail(detail?.accounting_contact?.email || "")
                              setIsEditingContacts(false)
                            }}
                          >
                            Hủy
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            className="h-7 text-[11px] px-2.5 gap-1 bg-primary hover:bg-primary/90 text-white"
                            disabled={updateCustomerMutation.isPending}
                            onClick={handleSaveCustomerContacts}
                          >
                            <IconCheck className="size-3.5" />
                            {updateCustomerMutation.isPending ? "Đang lưu..." : "Lưu đầu mối"}
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 text-[11px] px-2.5 gap-1"
                          onClick={() => setIsEditingContacts(true)}
                        >
                          <IconEdit className="size-3.5" />
                          Sửa đầu mối
                        </Button>
                      )
                    )}
                  </div>

                  {isEditingContacts ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-md bg-blue-50/40 border border-blue-200 p-3 space-y-2 text-xs">
                        <div className="font-semibold text-slate-900">
                          Đầu mối Kỹ thuật (Duyệt UAT &amp; Nghiệm thu)
                        </div>
                        <div className="space-y-1.5">
                          <Input
                            value={editTechName}
                            onChange={(e) => setEditTechName(e.target.value)}
                            placeholder="Họ và tên đầu mối kỹ thuật"
                            className="h-8 text-xs bg-white"
                          />
                          <Input
                            value={editTechPhone}
                            onChange={(e) => setEditTechPhone(e.target.value)}
                            placeholder="Số điện thoại"
                            className="h-8 text-xs bg-white"
                          />
                          <Input
                            value={editTechEmail}
                            onChange={(e) => setEditTechEmail(e.target.value)}
                            placeholder="Email (tùy chọn)"
                            className="h-8 text-xs bg-white"
                          />
                        </div>
                      </div>

                      <div className="rounded-md bg-blue-50/40 border border-blue-200 p-3 space-y-2 text-xs">
                        <div className="font-semibold text-slate-900">
                          Đầu mối Kế toán (Thanh toán &amp; Nhận HĐ VAT)
                        </div>
                        <div className="space-y-1.5">
                          <Input
                            value={editAccName}
                            onChange={(e) => setEditAccName(e.target.value)}
                            placeholder="Họ và tên đầu mối kế toán"
                            className="h-8 text-xs bg-white"
                          />
                          <Input
                            value={editAccPhone}
                            onChange={(e) => setEditAccPhone(e.target.value)}
                            placeholder="Số điện thoại (tùy chọn)"
                            className="h-8 text-xs bg-white"
                          />
                          <Input
                            value={editAccEmail}
                            onChange={(e) => setEditAccEmail(e.target.value)}
                            placeholder="Email nhận hóa đơn VAT"
                            className="h-8 text-xs bg-white"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-md bg-slate-50 border px-3 py-2 text-xs space-y-0.5">
                        <span className="text-muted-foreground block">
                          Đầu mối Kỹ thuật (Duyệt UAT &amp; Nghiệm thu):
                        </span>
                        <div>
                          <strong className="text-foreground">
                            {selectedCustomerObj.techContact.name}
                          </strong>{" "}
                          ({selectedCustomerObj.techContact.phone})
                        </div>
                        {selectedCustomerObj.techContact.email && (
                          <div className="text-[11px] text-muted-foreground truncate">
                            {selectedCustomerObj.techContact.email}
                          </div>
                        )}
                      </div>

                      <div className="rounded-md bg-slate-50 border px-3 py-2 text-xs space-y-0.5">
                        <span className="text-muted-foreground block">
                          Đầu mối Kế toán (Thanh toán &amp; Nhận HĐ VAT):
                        </span>
                        <div>
                          <strong className="text-foreground">
                            {selectedCustomerObj.accountingContact.name}
                          </strong>{" "}
                          ({selectedCustomerObj.accountingContact.email})
                        </div>
                        {selectedCustomerObj.accountingContact.phone && (
                          <div className="text-[11px] text-muted-foreground">
                            SĐT: {selectedCustomerObj.accountingContact.phone}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {isCreateMode && (
                  <>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Mã hợp đồng *</Label>
                      <Input
                        value={contractCode}
                        onChange={(e) => setContractCode(e.target.value)}
                        className="h-9 text-xs font-mono"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">PM Tổng phụ trách toàn dự án</Label>
                      <Select value={pmOwner} onValueChange={setPmOwner}>
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue placeholder="Chọn PM từ danh sách tài khoản..." />
                        </SelectTrigger>
                        <SelectContent>
                          {realUserSelectOptions.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="sm:col-span-2 space-y-1.5">
                      <Label className="text-xs">Tên Hợp đồng / Dự án *</Label>
                      <Input
                        value={contractName}
                        onChange={(e) => setContractName(e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">Ngày bắt đầu dự kiến</Label>
                      <Input
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs">Ngày hoàn thành dự kiến</Label>
                      <Input
                        type="date"
                        value={expectedEndDate}
                        onChange={(e) => setExpectedEndDate(e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>
                  </>
                )}

                <div className="sm:col-span-2 space-y-1.5">
                  <Label className="text-xs">
                    Link Thư mục gốc Google Drive (Gồm 3 folder: Gốc HĐ • Team Document • Shared Document)
                  </Label>
                  <Input
                    value={
                      isCreateMode
                        ? googleDriveUrlDraft
                        : activeContract?.googleDriveUrl || ""
                    }
                    readOnly={!isCreateMode}
                    onChange={(e) => setGoogleDriveUrlDraft(e.target.value)}
                    className="h-9 text-xs font-mono"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Cột phải (5/12): Lưu trữ tài liệu Hợp đồng & SRS */}
          <Card className="lg:col-span-5 shadow-none border bg-card overflow-hidden">
            <CardHeader className="py-3 px-4 border-b border-[#0f234a] bg-gradient-to-r from-[#0f234a] via-[#163468] to-[#1d427d] text-white">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold text-white">
                  Tài Liệu Hợp Đồng &amp; SRS Đính Kèm
                </CardTitle>
                <span className="rounded-full bg-white/15 border border-white/25 px-2.5 py-0.5 text-xs font-semibold text-white tabular-nums">
                  {displayedDocuments.length} file
                </span>
              </div>
            </CardHeader>

            <CardContent className="p-4 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={uploadCategory}
                  onValueChange={(v) => setUploadCategory(v as ProjectDocCategory)}
                >
                  <SelectTrigger className="flex-1 min-w-[170px] h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CONTRACT_SCAN">Bản scan Hợp đồng</SelectItem>
                    <SelectItem value="SCOPE_SRS">Phụ lục Scope / SRS</SelectItem>
                    <SelectItem value="CLIENT_INPUT">Tài liệu khách gửi</SelectItem>
                    <SelectItem value="OTHER">Hồ sơ khác</SelectItem>
                  </SelectContent>
                </Select>

                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-9 text-xs gap-1.5 shrink-0"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <IconUpload className="size-3.5" />
                  Tải file lên
                </Button>
              </div>

              {displayedDocuments.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-muted-foreground">
                  Chưa có tài liệu nào được đính kèm. Hãy tải bản scan Hợp đồng và phụ lục Scope / SRS.
                </div>
              ) : (
                <div className="space-y-2">
                  {displayedDocuments.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-3 rounded-md border bg-slate-50/70 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <IconFileText className="size-4 text-primary shrink-0" />
                        <div className="min-w-0">
                          <div className="font-medium text-foreground truncate">
                            {doc.fileName}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {DOC_CATEGORY_LABELS[doc.category]}
                            {doc.fileSize ? ` • ${doc.fileSize}` : ""}
                          </div>
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                        onClick={() => handleRemoveDoc(doc.id)}
                      >
                        <IconTrash className="size-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-lg border border-blue-200/70 bg-blue-50/40 p-3 text-[11px] text-slate-700 leading-relaxed">
                <strong className="text-slate-900">Mẹo chuẩn hóa hồ sơ:</strong>{" "}
                Đảm bảo Thư mục gốc Google Drive có đủ 3 thư mục con{" "}
                <em>(1. Gốc HĐ, 2. Team Document, 3. Shared Document)</em> để hệ thống tự động đánh dấu đạt Checklist Drive ở Bước 3.
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ===================================================================== */}
      {/* BƯỚC 2: THÔNG SỐ TÀI CHÍNH (4 CHỈ SỐ) & MỐC BÀN GIAO FULL-WIDTH       */}
      {/* ===================================================================== */}
      {wizardStep === 2 && (
        <div className="space-y-5">
          {/* Khối 2A: Mô Hình 4 Chỉ Số Tài Chính & Credit Y */}
          <Card className="shadow-none border bg-card overflow-hidden">
            <CardHeader className="py-3 px-4 border-b border-[#0f234a] bg-gradient-to-r from-[#0f234a] via-[#163468] to-[#1d427d] text-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-semibold text-white">
                    2A. Mô Hình 4 Chỉ Số Tài Chính &amp; Cấu Hình Credit Y
                  </CardTitle>
                  <p className="text-[11px] text-blue-100/90 mt-0.5">
                    Thiết lập các khoản khấu trừ, thuế VAT và tỷ lệ nén Target trước khi phân bổ chi tiết từng Mốc bên dưới
                  </p>
                </div>
                {roleView !== "PM" && (
                  <button
                    type="button"
                    onClick={togglePriceVisible}
                    className="inline-flex items-center gap-1 rounded-md border border-white/80 bg-white px-2.5 py-1 text-xs font-semibold text-[#0f234a] hover:bg-blue-50"
                  >
                    {hidePrice ? (
                      <>
                        <IconEye className="size-3.5" /> Hiện số tiền
                      </>
                    ) : (
                      <>
                        <IconEyeOff className="size-3.5" /> Ẩn số tiền
                      </>
                    )}
                  </button>
                )}
              </div>
            </CardHeader>

            <CardContent className="p-4 space-y-4 text-xs">
              {/* 4 KPI ngang thoáng */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-lg border bg-slate-50/80 p-3">
                  <span className="text-[11px] text-muted-foreground block">
                    1. Limit (Hạn mức công ty cấp)
                  </span>
                  <div className="text-base font-bold text-foreground mt-0.5">
                    {roleView === "PM" ? "Đã ẩn" : `${maxMandays} MD`}
                  </div>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {roleView === "PM"
                      ? "Bảo mật nội bộ"
                      : formatExactMoney(
                          isCreateMode
                            ? maxMandays > 0 &&
                              allowedCreateMaxMandays > 0 &&
                              maxMandays === allowedCreateMaxMandays
                              ? creditY
                              : maxMandays * effectiveRate
                            : maxMandays > 0 &&
                                allowedTotalMaxMandays > 0 &&
                                maxMandays === allowedTotalMaxMandays
                              ? detailMetrics?.totalInternalCreditVnd ?? creditY
                              : maxMandays * effectiveRate
                        )}
                  </span>
                </div>

                <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
                  <span className="text-[11px] text-primary font-medium block">
                    2. Target (Mục tiêu AM ép tiến độ)
                  </span>
                  <div className="text-base font-bold text-primary mt-0.5">
                    {amTargetMandays} MD
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {roleView === "PM"
                      ? "Mốc giao cho PM"
                      : `Dự phòng Buffer: +${amBufferMandays} MD`}
                  </span>
                </div>

                <div className="rounded-lg border bg-slate-50/80 p-3">
                  <span className="text-[11px] text-muted-foreground block">
                    3. Estimate (Dự toán kỹ thuật PM)
                  </span>
                  <div className="text-base font-bold text-foreground mt-0.5">
                    {totalScopeEstimatedMd} MD
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    Gộp lập trình &amp; bàn giao (HDSD)
                  </span>
                </div>

                <div className="rounded-lg border bg-slate-50/80 p-3">
                  <span className="text-[11px] text-muted-foreground block">
                    4. Real (Thực tế tiêu hao)
                  </span>
                  <div className="text-base font-bold text-emerald-700 mt-0.5">
                    {isCreateMode ? "0 MD" : `${detailMetrics?.effectiveRealMandays || 0} MD`}
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    Cộng dồn qua các kỳ Log MD
                  </span>
                </div>
              </div>

              {roleView !== "PM" && isCreateMode && (
                <div className="rounded-lg border bg-slate-50 p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900">
                        Quy đổi Credit Y &amp; Thông số khấu trừ hợp đồng
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        Tổng khấu trừ: <strong>{totalDeductionPercent}%</strong> • Credit Y:{" "}
                        <strong>{formatExactMoney(creditY)}</strong> • Trần tối đa theo Đơn giá hiện tại:{" "}
                        <strong>{allowedCreateMaxMandays} MD</strong>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleRecalcMandayRateByLimit}
                        title="Tính lại Đơn giá 1 MD = Credit Y ÷ Tổng Limit hiện tại (giữ nguyên Limit từng Mốc)"
                        className="h-7 text-[11px] bg-white border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                      >
                        Chia lại Đơn giá theo Limit
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => applyFinancialRecalc(scopeRows)}
                        title="Giữ Đơn giá 1 MD hiện tại và tự chia lại Limit từng Mốc theo tỷ trọng Phân bổ tiền"
                        className="h-7 text-[11px] bg-white"
                      >
                        Chia lại Limit theo tiền
                      </Button>
                    </div>
                  </div>

                  {/* 4 ô thông số tài chính trên 1 hàng ngang gọn gàng */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="space-y-1">
                      <Label className="text-[11px]">
                        Đơn giá 1 MD (VNĐ)
                      </Label>
                      {hidePrice ? (
                        <button
                          type="button"
                          onClick={togglePriceVisible}
                          className="flex h-8 w-full items-center justify-between rounded-md border border-dashed border-slate-300 bg-white px-2.5 text-xs text-slate-600 hover:bg-slate-100"
                        >
                          <span>{formatExactMoney(standardMandayRate)}</span>
                          <IconEye className="size-3.5 text-slate-400" />
                        </button>
                      ) : (
                        <Input
                          type="number"
                          step="any"
                          placeholder="Tự tính = Credit Y ÷ Limit"
                          value={standardMandayRate > 0 ? standardMandayRate : ""}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0)
                            setStandardMandayRate(val)
                            if (val > 0) {
                              applyFinancialRecalc(scopeRows, { standardMandayRate: val })
                            }
                          }}
                          className="h-8 text-xs tabular-nums bg-white"
                        />
                      )}
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px]">Quỹ rủi ro (%)</Label>
                      <div className="relative">
                        <Input
                          type="number"
                          min={0}
                          max={60}
                          step={0.5}
                          value={riskReservePercent}
                          onChange={(e) => {
                            const val = Math.min(
                              60,
                              Math.max(0, Number(e.target.value) || 0)
                            )
                            setRiskReservePercent(val)
                            syncRateFromCreditAndRows(scopeRows, {
                              riskReservePercent: val,
                            })
                          }}
                          className="h-8 text-xs pr-6 tabular-nums bg-white"
                        />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                          %
                        </span>
                      </div>
                      <div className="text-[10px] text-muted-foreground tabular-nums">
                        = {formatExactMoney(riskReserveAmount)}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px]">Chi phí cố định (%)</Label>
                      <div className="relative">
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          step={0.5}
                          value={fixedCostPercent}
                          onChange={(e) => {
                            const val = Math.min(
                              100,
                              Math.max(0, Number(e.target.value) || 0)
                            )
                            setFixedCostPercent(val)
                            syncRateFromCreditAndRows(scopeRows, {
                              fixedCostPercent: val,
                            })
                          }}
                          className="h-8 text-xs pr-6 tabular-nums bg-white"
                        />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                          %
                        </span>
                      </div>
                      <div className="text-[10px] text-muted-foreground tabular-nums">
                        = {formatExactMoney(effectiveFixedCost)}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[11px]">Hoa hồng Sale (%)</Label>
                      <div className="relative">
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          step={0.5}
                          value={salesCommissionPercent}
                          onChange={(e) => {
                            const val = Math.min(
                              100,
                              Math.max(0, Number(e.target.value) || 0)
                            )
                            setSalesCommissionPercent(val)
                            syncRateFromCreditAndRows(scopeRows, {
                              salesCommissionPercent: val,
                            })
                          }}
                          className="h-8 text-xs pr-6 tabular-nums bg-white"
                        />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                          %
                        </span>
                      </div>
                      <div className="text-[10px] text-muted-foreground tabular-nums">
                        = {formatExactMoney(effectiveSalesComm)}
                      </div>
                    </div>
                  </div>

                  {/* Hàng 2: Thuế VAT % & Thanh trượt nén Target đặt song song */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <div className="rounded-md border border-slate-200 bg-white p-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Label className="text-[11px] font-semibold text-slate-800">
                          Thuế suất VAT hợp đồng (%)
                        </Label>
                        <div className="flex items-center gap-1">
                          {[0, 5, 8, 10].map((pct) => (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => {
                                setContractVatRatePercent(pct)
                                syncRateFromCreditAndRows(scopeRows, {
                                  contractVatRatePercent: pct,
                                })
                              }}
                              className={cn(
                                "rounded px-2 py-0.5 text-[11px] font-semibold border transition-colors",
                                contractVatRatePercent === pct
                                  ? "bg-slate-900 text-white border-slate-900"
                                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                              )}
                            >
                              {pct}%
                            </button>
                          ))}
                          <div className="relative w-16 ml-1">
                            <Input
                              type="number"
                              min={0}
                              max={100}
                              step={0.5}
                              value={contractVatRatePercent}
                              onChange={(e) => {
                                const val = Math.min(
                                  100,
                                  Math.max(0, Number(e.target.value) || 0)
                                )
                                setContractVatRatePercent(val)
                                syncRateFromCreditAndRows(scopeRows, {
                                  contractVatRatePercent: val,
                                })
                              }}
                              className="h-6 text-[11px] pr-5 text-right tabular-nums"
                            />
                            <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400">
                              %
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-500 flex items-center justify-between">
                        <span>Tiền thuế VAT ({contractVatRatePercent}%):</span>
                        <strong className="text-slate-800 tabular-nums">
                          {formatMoney(createTaxBreakdown.totalVatTax)}
                        </strong>
                      </div>
                    </div>

                    <div className="rounded-md border border-slate-200 bg-white p-3 flex flex-col justify-center space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground font-medium">
                          Tỷ lệ nén Target tự động (% của Limit):
                        </span>
                        <span className="font-semibold text-primary tabular-nums">
                          {bufferCompressionPercent}% ({amTargetMandays} / {maxMandays} MD)
                        </span>
                      </div>
                      <Slider
                        min={50}
                        max={100}
                        step={5}
                        value={[bufferCompressionPercent]}
                        onValueChange={(v) =>
                          handleCompressionPercentChange(v[0] ?? 80)
                        }
                      />
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Khối 2B: MỐC BÀN GIAO KỸ THUẬT — FULL WIDTH 100%, ZERO CUỘN NGANG */}
          <Card className="shadow-none border bg-card overflow-hidden">
            <CardHeader className="py-3 px-4 border-b border-[#0f234a] bg-gradient-to-r from-[#0f234a] via-[#163468] to-[#1d427d] text-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-semibold text-white">
                    2B. Các Mốc Bàn Giao Kỹ Thuật (Scope Milestones • Có Người Phụ Trách Riêng)
                  </CardTitle>
                  <p className="text-[11px] text-blue-100/90 mt-0.5">
                    Chia theo module kỹ thuật (Foundation, Core, Đào tạo/UAT). Nhập đủ Phân bổ tiền, <strong className="text-white">Limit • Target • Estimate</strong> trên 1 màn hình rộng
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {roleView !== "PM" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1 bg-white text-[#0f234a] border-white/80 hover:bg-blue-50 font-semibold"
                      onClick={() =>
                        setHideMoneyAllocationCol((prev) => !prev)
                      }
                    >
                      {hideMoneyAllocationCol ? (
                        <>
                          <IconEye className="size-3.5" />
                          Hiện phân bổ tiền
                        </>
                      ) : (
                        <>
                          <IconEyeOff className="size-3.5" />
                          Ẩn phân bổ tiền
                        </>
                      )}
                    </Button>
                  )}
                  {!isCreateMode && roleView !== "PM" && (
                    <Button
                      size="sm"
                      variant={isEditingScope ? "default" : "outline"}
                      className="h-7 text-xs gap-1 bg-white text-[#0f234a] border-white/80 hover:bg-blue-50 font-semibold"
                      onClick={() => setIsEditingScope((prev) => !prev)}
                    >
                      <IconEdit className="size-3.5" />
                      {isEditingScope ? "Xong" : "Chỉnh sửa Mốc"}
                    </Button>
                  )}
                  {(isCreateMode || roleView !== "PM") && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1 bg-white text-[#0f234a] border-white/80 hover:bg-blue-50 font-semibold"
                      onClick={handleAddScopeRow}
                    >
                      <IconPlus className="size-3.5" />
                      Thêm Mốc bàn giao
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-50/90 border-b border-slate-200">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-[86px] pl-4 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        Mã Mốc
                      </TableHead>
                      <TableHead className="min-w-[230px] text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        Mốc bàn giao &amp; Người phụ trách (PIC)
                      </TableHead>
                      <TableHead className="w-[296px] text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        Thời hạn (Từ ngày → Đến ngày)
                      </TableHead>
                      {showMoneyAllocationCol && (
                        <TableHead className="w-[162px] text-right text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                          Phân bổ tiền
                        </TableHead>
                      )}
                      {roleView !== "PM" && (
                        <TableHead className="w-[86px] text-center text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                          Limit
                        </TableHead>
                      )}
                      <TableHead className="w-[86px] text-center text-[11px] font-semibold uppercase tracking-wide text-primary">
                        Target
                      </TableHead>
                      <TableHead className="w-[96px] text-center text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        Estimate
                      </TableHead>
                      {(isCreateMode || isEditingScope) && (
                        <TableHead className="w-[44px] pr-3" />
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-slate-200/80">
                    {displayedScopeRows.map((row, idx) => {
                      const hasDateRange = Boolean(row.startDate && row.dueDate)
                      const isInvalidDateRange = Boolean(
                        row.startDate && row.dueDate && row.dueDate < row.startDate
                      )
                      const durationDays =
                        hasDateRange && !isInvalidDateRange
                          ? Math.max(
                              1,
                              Math.round(
                                (new Date(`${row.dueDate}T00:00:00`).getTime() -
                                  new Date(`${row.startDate}T00:00:00`).getTime()) /
                                  (1000 * 60 * 60 * 24)
                              ) + 1
                            )
                          : null

                      return (
                      <TableRow
                        key={row.id}
                        className="hover:bg-slate-50/70 transition-colors"
                      >
                        {/* Cột 1: Mã Mốc */}
                        <TableCell className="pl-4 align-top py-3.5">
                          <span className="inline-flex h-8 items-center justify-center rounded-md border border-slate-200 bg-slate-100/90 px-2.5 font-mono text-xs font-bold text-[#0f234a] whitespace-nowrap">
                            {row.code}
                          </span>
                        </TableCell>

                        {/* Cột 2: Tên Mốc & Người phụ trách (PIC) */}
                        <TableCell className="text-xs whitespace-normal align-top py-3.5">
                          {isCreateMode || isEditingScope ? (
                            <div className="space-y-1.5">
                              <Input
                                value={row.title}
                                placeholder={`Nhập tên ${row.code} (VD: Phân tích, Core, UAT...)`}
                                onChange={(e) => {
                                  const next = [...scopeRows]
                                  next[idx] = { ...row, title: e.target.value }
                                  setScopeRows(next)
                                }}
                                className="h-8 text-xs font-medium bg-white"
                              />
                              <Select
                                value={row.ownerPic}
                                onValueChange={(v) => {
                                  const next = [...scopeRows]
                                  next[idx] = { ...row, ownerPic: v }
                                  setScopeRows(next)
                                }}
                              >
                                <SelectTrigger className="h-7 text-[11px] w-full bg-slate-50/80 text-slate-700 border-slate-200/90">
                                  <SelectValue placeholder="Chọn người phụ trách (PIC)" />
                                </SelectTrigger>
                                <SelectContent>
                                  {realUserSelectOptions.map((opt) => (
                                    <SelectItem key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          ) : (
                            <div>
                              <div className="font-medium text-foreground">
                                {row.title}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-muted-foreground">
                                <span className="inline-flex items-center gap-1 text-primary font-medium">
                                  <IconUserCheck className="size-3" />
                                  PIC: {row.ownerPic}
                                </span>
                                <span>•</span>
                                <span>
                                  Thuế:{" "}
                                  {row.vatCategory === "NON_VAT"
                                    ? "Không VAT"
                                    : row.vatCategory === "VAT_8"
                                      ? "VAT 8%"
                                      : "VAT 10%"}
                                </span>
                              </div>
                            </div>
                          )}
                        </TableCell>

                        {/* Cột 3: Thời hạn (Từ ngày → Đến ngày) */}
                        <TableCell className="align-top py-3.5">
                          {isCreateMode || isEditingScope ? (
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-1.5">
                                <Input
                                  type="date"
                                  aria-label={`Từ ngày ${row.code}`}
                                  title="Ngày bắt đầu Mốc"
                                  value={row.startDate}
                                  onChange={(e) => {
                                    const next = [...scopeRows]
                                    next[idx] = { ...row, startDate: e.target.value }
                                    setScopeRows(next)
                                  }}
                                  className="h-8 text-xs w-[132px] px-2 bg-white tabular-nums"
                                />
                                <span className="text-slate-400 text-xs font-medium shrink-0">
                                  →
                                </span>
                                <Input
                                  type="date"
                                  aria-label={`Đến ngày ${row.code}`}
                                  title="Hạn bàn giao Mốc"
                                  value={row.dueDate}
                                  onChange={(e) => {
                                    const next = [...scopeRows]
                                    next[idx] = { ...row, dueDate: e.target.value }
                                    setScopeRows(next)
                                  }}
                                  className={cn(
                                    "h-8 text-xs w-[132px] px-2 bg-white tabular-nums",
                                    isInvalidDateRange
                                      ? "border-red-500 text-red-700 bg-red-50/30"
                                      : ""
                                  )}
                                />
                              </div>
                              <div className="flex items-center justify-between text-[11px] h-7 px-0.5">
                                {isInvalidDateRange ? (
                                  <span className="text-red-600 font-medium">
                                    ⚠ Đến ngày phải ≥ Từ ngày
                                  </span>
                                ) : durationDays !== null ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200/70 px-2 py-0.5 text-[10px] font-semibold tabular-nums">
                                    Thời lượng: {durationDays} ngày
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground text-[10px]">
                                    Chọn ngày bắt đầu → hạn bàn giao
                                  </span>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <div className="font-mono text-xs text-slate-700 whitespace-nowrap">
                                {row.startDate && row.dueDate ? (
                                  <>
                                    {formatDateVi(row.startDate)}{" "}
                                    <span className="text-slate-400">→</span>{" "}
                                    <span className="font-semibold text-slate-900">
                                      {formatDateVi(row.dueDate)}
                                    </span>
                                  </>
                                ) : (
                                  formatDateVi(row.dueDate || row.startDate)
                                )}
                              </div>
                              {durationDays !== null && (
                                <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 tabular-nums">
                                  {durationDays} ngày
                                </span>
                              )}
                            </div>
                          )}
                        </TableCell>

                        {showMoneyAllocationCol && (
                          <TableCell className="text-xs font-medium align-top py-3.5">
                            {isCreateMode || isEditingScope ? (
                              hidePrice ? (
                                <button
                                  type="button"
                                  onClick={togglePriceVisible}
                                  title="Bấm để hiện số tiền và chỉnh sửa Phân bổ tiền"
                                  className="flex h-8 w-full min-w-[144px] items-center justify-between rounded-md border border-dashed border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-600 hover:bg-slate-100"
                                >
                                  <span className="tabular-nums">
                                    {formatMoney(row.amountBeforeVat)}
                                  </span>
                                  <IconEye className="size-3.5 text-slate-400 shrink-0" />
                                </button>
                              ) : (
                                <div className="space-y-1.5">
                                  <Input
                                    type="number"
                                    step={10_000_000}
                                    value={row.amountBeforeVat}
                                    onChange={(e) => {
                                      const val = Math.max(0, Number(e.target.value) || 0)
                                      const next = [...scopeRows]
                                      next[idx] = { ...row, amountBeforeVat: val }
                                      setScopeRows(next)
                                      syncRateFromCreditAndRows(next)
                                    }}
                                    className="h-8 text-xs font-semibold text-right tabular-nums min-w-[144px] bg-white"
                                  />
                                  <div className="flex items-center justify-end h-7 text-[11px] font-medium text-slate-500 tabular-nums">
                                    {formatMoney(row.amountBeforeVat)}
                                  </div>
                                </div>
                              )
                            ) : (
                              <div className="text-right tabular-nums">
                                {formatMoney(row.amountBeforeVat)}
                              </div>
                            )}
                          </TableCell>
                        )}

                        {/* 1. Limit MD */}
                        {roleView !== "PM" && (
                          <TableCell className="text-center text-xs font-bold align-top py-3.5">
                            {isCreateMode || isEditingScope ? (
                              <div className="space-y-1.5">
                                <Input
                                  type="number"
                                  step="any"
                                  min={0}
                                  value={row.limitMandays}
                                  onChange={(e) => {
                                    const nextMd = Math.max(0, Number(e.target.value) || 0)
                                    const next = [...scopeRows]
                                    next[idx] = {
                                      ...row,
                                      limitMandays: nextMd,
                                      targetMandays: computeCompressedTarget(
                                        nextMd,
                                        bufferCompressionPercent
                                      ),
                                    }
                                    setScopeRows(next)
                                    syncRateFromCreditAndRows(next)
                                  }}
                                  className="h-8 text-xs text-center font-bold tabular-nums min-w-[72px] bg-white"
                                />
                                <div className="flex items-center justify-center h-7 text-[10px] font-normal text-muted-foreground">
                                  MD trần
                                </div>
                              </div>
                            ) : (
                              `${row.limitMandays} MD`
                            )}
                          </TableCell>
                        )}

                        {/* 2. Target MD */}
                        <TableCell className="text-center text-xs font-bold text-primary align-top py-3.5">
                          {isCreateMode || isEditingScope ? (
                            <div className="space-y-1.5">
                              <Input
                                type="number"
                                step="any"
                                min={0}
                                max={row.limitMandays}
                                value={row.targetMandays}
                                onChange={(e) => {
                                  const rawMd = Math.max(0, Number(e.target.value) || 0)
                                  const clampedMd = Math.min(rawMd, row.limitMandays)
                                  if (rawMd > row.limitMandays) {
                                    toast.warning(
                                      `Mức giao PM (Target) không được vượt quá Limit (${row.limitMandays} MD) của ${row.code}!`
                                    )
                                  }
                                  const next = [...scopeRows]
                                  next[idx] = { ...row, targetMandays: clampedMd }
                                  setScopeRows(next)
                                }}
                                className="h-8 text-xs text-center font-bold tabular-nums min-w-[72px] bg-blue-50/40 border-blue-200/80 text-primary"
                              />
                              <div className="flex items-center justify-center h-7 text-[10px] font-medium text-blue-600/80 tabular-nums">
                                {row.limitMandays > 0
                                  ? `${exact2((row.targetMandays / row.limitMandays) * 100)}% Limit`
                                  : "AM giao"}
                              </div>
                            </div>
                          ) : (
                            `${row.targetMandays} MD`
                          )}
                        </TableCell>

                        {/* 3. Estimate MD (Gộp chung lập trình & bàn giao) */}
                        <TableCell className="text-center text-xs align-top py-3.5">
                          {isCreateMode || isEditingScope ? (
                            <div className="space-y-1.5">
                              <Input
                                type="number"
                                step="any"
                                min={0}
                                value={row.estimatedMandays}
                                onChange={(e) => {
                                  const md = Math.max(0, Number(e.target.value) || 0)
                                  const next = [...scopeRows]
                                  next[idx] = {
                                    ...row,
                                    estimatedMandays: md,
                                    handoverEstimatedMandays: 0,
                                  }
                                  setScopeRows(next)
                                }}
                                className="h-8 text-xs text-center tabular-nums min-w-[72px] bg-white"
                              />
                              <div className="flex items-center justify-center h-7 text-[10px] text-muted-foreground">
                                PM ước tính
                              </div>
                            </div>
                          ) : (
                            <div className="font-semibold">
                              {row.estimatedMandays} MD
                            </div>
                          )}
                        </TableCell>

                        {(isCreateMode || isEditingScope) && (
                          <TableCell className="pr-3 align-top py-3.5">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              title={`Xóa ${row.code}`}
                              disabled={scopeRows.length <= 1}
                              className="h-8 w-8 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                              onClick={() => {
                                if (scopeRows.length > 1) {
                                  applyFinancialRecalc(
                                    scopeRows.filter((r) => r.id !== row.id)
                                  )
                                }
                              }}
                            >
                              <IconTrash className="size-4" />
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>

              <div
                className={cn(
                  "px-4 py-3 border-t bg-slate-50/70 grid grid-cols-2 gap-3 text-xs",
                  roleView !== "PM" ? "sm:grid-cols-5" : "sm:grid-cols-4"
                )}
              >
                <div>
                  <span className="text-muted-foreground block">
                    Tổng Limit / Trần Credit Y:
                  </span>
                  <strong
                    className={
                      totalScopeLimitMd > allowedTotalMaxMandays
                        ? "text-red-600"
                        : "text-foreground"
                    }
                  >
                    {roleView === "PM"
                      ? "Đã ẩn"
                      : `${totalScopeLimitMd} / ${allowedTotalMaxMandays} MD`}
                  </strong>
                  {roleView !== "PM" && isCreateMode && (
                    <span className="block text-[10px] text-muted-foreground mt-0.5">
                      Còn khả dụng: {Math.max(0, exact2(allowedTotalMaxMandays - totalScopeLimitMd))} MD
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-muted-foreground block">
                    Tổng Target (AM ép tiến độ):
                  </span>
                  <strong className="text-primary">
                    {totalScopeTargetMd} MD
                  </strong>
                </div>
                <div>
                  <span className="text-muted-foreground block">
                    Tổng Estimate của PM:
                  </span>
                  <strong className="text-foreground">
                    {totalScopeEstimatedMd} MD (Đã gộp bàn giao)
                  </strong>
                </div>
                {roleView !== "PM" && (
                  <div>
                    <span className="text-muted-foreground block">
                      Ngân sách Tín dụng thực cấp cho dự án:
                    </span>
                    <strong className="text-emerald-700 text-sm tabular-nums">
                      {formatExactMoney(
                        isCreateMode
                          ? creditY
                          : detailMetrics?.baseInternalCreditVnd ?? creditY
                      )}
                    </strong>
                    <span className="block text-[10px] text-muted-foreground mt-0.5 tabular-nums">
                      Credit Y • Sau khấu trừ {totalDeductionPercent}%
                    </span>
                  </div>
                )}
                <div>
                  <span className="text-muted-foreground block">
                    Tổng giá trị HĐ cả thuế:
                  </span>
                  <strong className="text-primary text-sm tabular-nums">
                    {formatMoney(displayedTaxBreakdown.grandTotalWithTax)}
                  </strong>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ===================================================================== */}
      {/* BƯỚC 3: ĐỢT THANH TOÁN DÒNG TIỀN & CHECKLIST TRƯỚC KHI START DỰ ÁN    */}
      {/* ===================================================================== */}
      {wizardStep === 3 && (
        <div className="space-y-5">
          {/* Khối 3A: Lộ trình Đợt thanh toán (Full-Width, trình bày hàng ngang gọn) */}
          <Card className="shadow-none border bg-card overflow-hidden">
            <CardHeader className="py-3 px-4 border-b border-[#0f234a] bg-gradient-to-r from-[#0f234a] via-[#163468] to-[#1d427d] text-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-sm font-semibold text-white">
                      3A. Lộ Trình Đợt Thanh Toán (Đợt 1 Tạm Ứng • Các Đợt Sau Khóa Theo Mốc Bước 2)
                    </CardTitle>
                    <Badge
                      variant="outline"
                      className={
                        totalInstallmentPercent === 100
                          ? "bg-emerald-500 text-white border-emerald-400 font-semibold text-xs"
                          : "bg-amber-400 text-slate-950 border-amber-300 font-semibold text-xs"
                      }
                    >
                      Tổng: {totalInstallmentPercent}% / 100%
                    </Badge>
                  </div>
                  <p className="text-[11px] text-blue-100/90 mt-0.5">
                    Đợt 1 luôn là khoản Tạm ứng trước khi bắt đầu dự án. Các đợt Mốc phía sau khóa cứng theo Bước 2 (chỉnh % Đợt 1 sẽ tự chia lại phần còn lại).
                  </p>
                </div>

                {roleView !== "PM" && (
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {isCreateMode ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs gap-1 bg-white/95 text-[#0f234a] border-white/80 hover:bg-blue-50 font-semibold"
                          onClick={() => handleGoToStep(2)}
                        >
                          <IconArrowLeft className="size-3.5" />
                          Sửa Mốc ở Bước 2
                        </Button>
                        {scopeRows.length > 0 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs gap-1 bg-white text-[#0f234a] border-white/80 hover:bg-blue-50 font-semibold"
                            onClick={handleSyncInstallmentsFromMilestones}
                            title="Chia lại tỷ lệ % các Đợt Mốc theo đúng tỷ trọng tiền từ Bước 2"
                          >
                            <IconRefresh className="size-3.5" />
                            Chia lại % theo Bước 2
                          </Button>
                        )}
                      </>
                    ) : (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant={isEditingSchedule ? "default" : "outline"}
                          className="h-7 text-xs gap-1 bg-white text-[#0f234a] border-white/80 hover:bg-blue-50 font-semibold"
                          onClick={() => setIsEditingSchedule((prev) => !prev)}
                        >
                          <IconEdit className="size-3.5" />
                          {isEditingSchedule ? "Xong" : "Sửa"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs gap-1 bg-white text-[#0f234a] border-white/80 hover:bg-blue-50 font-semibold"
                          onClick={handleAddInstallmentRow}
                        >
                          <IconPlus className="size-3.5" />
                          Thêm đợt thanh toán
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </CardHeader>

            <CardContent className={isCreateMode ? "p-0" : "p-4 space-y-3"}>
              {isCreateMode ? (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader className="bg-slate-50/90 border-b border-slate-200">
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="w-[110px] pl-4 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                          Đợt TT
                        </TableHead>
                        <TableHead className="min-w-[320px] text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                          Nội dung &amp; Mốc bàn giao (Khóa cứng theo Bước 2)
                        </TableHead>
                        <TableHead className="w-[136px] text-right text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                          Tỷ lệ (%)
                        </TableHead>
                        <TableHead className="w-[176px] text-right text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                          Giá trị Đợt (VNĐ)
                        </TableHead>
                        <TableHead className="w-[184px] pr-4 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                          Hạn thanh toán
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-slate-200/80">
                      {installments.map((inst, idx) => {
                        const isAdvanceRow = idx === 0
                        const trancheAmount = exact2(
                          (baseContractValue * inst.percentage) / 100
                        )
                        const linkedScope = !isAdvanceRow
                          ? scopeRows.find(
                              (r) =>
                                r.id === inst.linkedMilestoneId ||
                                inst.linkedMilestoneIds.includes(r.id)
                            )
                          : undefined

                        return (
                          <TableRow
                            key={inst.id}
                            className={cn(
                              "transition-colors",
                              isAdvanceRow
                                ? "bg-blue-50/40 hover:bg-blue-50/60"
                                : "hover:bg-slate-50/70"
                            )}
                          >
                            {/* Cột 1: Đợt */}
                            <TableCell className="pl-4 align-middle py-3.5">
                              <div className="flex flex-col items-start gap-1">
                                <span
                                  className={cn(
                                    "inline-flex h-7 items-center justify-center rounded-md border px-2.5 font-mono text-xs font-bold whitespace-nowrap",
                                    isAdvanceRow
                                      ? "bg-blue-600 border-blue-700 text-white"
                                      : "bg-slate-100 border-slate-200 text-[#0f234a]"
                                  )}
                                >
                                  Đợt {idx + 1}
                                </span>
                                <span
                                  className={cn(
                                    "text-[10px] font-medium",
                                    isAdvanceRow ? "text-blue-700" : "text-slate-500"
                                  )}
                                >
                                  {isAdvanceRow ? "Tạm ứng" : "Theo Mốc"}
                                </span>
                              </div>
                            </TableCell>

                            {/* Cột 2: Nội dung & Mốc liên kết (Khóa cứng) */}
                            <TableCell className="align-middle py-3.5 whitespace-normal">
                              {isAdvanceRow ? (
                                <div className="space-y-1">
                                  <Input
                                    value={inst.name}
                                    onChange={(e) => {
                                      const next = [...installments]
                                      next[idx] = { ...inst, name: e.target.value }
                                      setInstallments(next)
                                    }}
                                    className="h-8 text-xs font-semibold bg-white border-blue-200/90"
                                  />
                                  <p className="text-[11px] text-blue-800/85">
                                    Khoản thanh toán trước khi bắt đầu dự án (mở khóa Kick-off) • Không gắn Mốc bàn giao
                                  </p>
                                </div>
                              ) : (
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span
                                      title="Mốc bàn giao khóa cứng theo Bước 2 — quay lại Bước 2 nếu muốn thay đổi"
                                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-[#0f234a]"
                                    >
                                      <IconLock className="size-3 text-slate-400" />
                                      {linkedScope?.code || `MỐC-0${idx}`}
                                    </span>
                                    <span className="text-xs font-semibold text-slate-900">
                                      {linkedScope?.title?.trim() || inst.name}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 tabular-nums">
                                    {roleView !== "PM" && linkedScope && (
                                      <span>
                                        Giá trị Mốc (B2):{" "}
                                        <strong className="text-slate-700">
                                          {formatMoney(linkedScope.amountBeforeVat)}
                                        </strong>
                                      </span>
                                    )}
                                    {linkedScope?.ownerPic && (
                                      <span>
                                        • PIC:{" "}
                                        <span className="text-slate-700">
                                          {linkedScope.ownerPic}
                                        </span>
                                      </span>
                                    )}
                                    {linkedScope?.startDate && linkedScope?.dueDate && (
                                      <span>
                                        • Lộ trình:{" "}
                                        <span className="text-slate-700">
                                          {formatDateVi(linkedScope.startDate)} →{" "}
                                          {formatDateVi(linkedScope.dueDate)}
                                        </span>
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}
                            </TableCell>

                            {/* Cột 3: Tỷ lệ (%) */}
                            <TableCell className="align-middle py-3.5 text-right">
                              <div className="inline-flex items-center justify-end relative w-[96px]">
                                <Input
                                  type="number"
                                  step="any"
                                  min={0}
                                  max={100}
                                  value={inst.percentage}
                                  onChange={(e) => {
                                    const nextPct = Math.min(
                                      100,
                                      Math.max(0, Number(e.target.value) || 0)
                                    )
                                    const next = [...installments]
                                    next[idx] = {
                                      ...inst,
                                      percentage: nextPct,
                                    }
                                    if (isAdvanceRow && next.length > 1) {
                                      const nextRemaining = Math.max(0, 100 - nextPct)
                                      const nextScopeWeights = computeScopeWeightsPercent(
                                        scopeRows,
                                        nextRemaining
                                      )
                                      for (let sIdx = 0; sIdx < scopeRows.length; sIdx += 1) {
                                        if (next[sIdx + 1]) {
                                          next[sIdx + 1] = {
                                            ...next[sIdx + 1],
                                            percentage: nextScopeWeights[sIdx] ?? 0,
                                          }
                                        }
                                      }
                                    }
                                    setInstallments(next)
                                  }}
                                  className={cn(
                                    "h-8 text-xs pr-6 text-right font-bold tabular-nums bg-white",
                                    isAdvanceRow ? "border-blue-300 text-blue-900" : ""
                                  )}
                                />
                                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-medium text-slate-400">
                                  %
                                </span>
                              </div>
                            </TableCell>

                            {/* Cột 4: Giá trị Đợt (VNĐ) */}
                            <TableCell className="align-middle py-3.5 text-right tabular-nums">
                              <span
                                className={cn(
                                  "text-xs font-bold",
                                  isAdvanceRow ? "text-blue-900" : "text-slate-900"
                                )}
                              >
                                {roleView === "PM" ? "Đã ẩn" : formatMoney(trancheAmount)}
                              </span>
                            </TableCell>

                            {/* Cột 5: Hạn thanh toán (Đợt 1 chỉnh được, Đợt Mốc khóa cứng theo Bước 2) */}
                            <TableCell className="pr-4 align-middle py-3.5 text-right">
                              {isAdvanceRow ? (
                                <div className="flex flex-col items-end gap-0.5">
                                  <Input
                                    type="date"
                                    value={inst.dueDate}
                                    onChange={(e) => {
                                      const next = [...installments]
                                      next[idx] = { ...inst, dueDate: e.target.value }
                                      setInstallments(next)
                                    }}
                                    className="h-8 text-xs w-[148px] bg-white border-blue-200/90 tabular-nums"
                                  />
                                  <span className="text-[10px] text-blue-700/80">
                                    Trước khi Start dự án
                                  </span>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 h-8 text-xs font-mono font-medium text-slate-700 tabular-nums">
                                  <IconLock className="size-3 text-slate-400 shrink-0" />
                                  <span>
                                    {linkedScope?.dueDate || inst.dueDate
                                      ? formatDateVi(linkedScope?.dueDate || inst.dueDate)
                                      : "Chưa đặt ở B2"}
                                  </span>
                                </div>
                              )}
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>

                  {/* Thanh tổng kết thẳng cột cuối bảng 3A */}
                  <div className="px-4 py-3 border-t bg-slate-50/80 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="text-slate-600">
                      Tổng cộng:{" "}
                      <strong className="text-slate-900">
                        {installments.length} đợt thanh toán
                      </strong>{" "}
                      (1 Đợt tạm ứng + {Math.max(0, installments.length - 1)} Đợt khóa theo Mốc Bước 2)
                    </div>
                    <div className="flex flex-wrap items-center gap-5 tabular-nums">
                      <div>
                        <span className="text-slate-500 mr-1.5">Tổng tỷ lệ:</span>
                        <strong
                          className={
                            totalInstallmentPercent === 100
                              ? "text-emerald-700"
                              : "text-amber-600"
                          }
                        >
                          {totalInstallmentPercent}% / 100%
                        </strong>
                      </div>
                      {roleView !== "PM" && (
                        <div>
                          <span className="text-slate-500 mr-1.5">Tổng giá trị HĐ:</span>
                          <strong className="text-primary text-sm">
                            {formatMoney(baseContractValue)}
                          </strong>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {(activeContract?.installments || []).map((inst) => {
                    const linkedMs = inst.linkedMilestoneId
                      ? activeContract?.scopeItems.find(
                        (s) => s.id === inst.linkedMilestoneId
                      )
                      : undefined
                    const isLinkedMsDone = Boolean(
                      linkedMs &&
                      (linkedMs.isAccepted || linkedMs.status === "COMPLETED")
                    )

                    return (
                      <div
                        key={inst.id}
                        className="rounded-md border bg-slate-50/60 px-3.5 py-2.5 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-semibold text-foreground flex flex-wrap items-center gap-1.5">
                              <span>{inst.name}</span>
                              {inst.percentage > 0 && (
                                <Badge variant="outline" className="text-[10px] bg-white">
                                  {inst.percentage}%
                                </Badge>
                              )}
                            </div>
                            <div className="text-[11px] text-muted-foreground mt-0.5 flex flex-wrap items-center gap-1.5">
                              <IconLink className="size-3 text-primary" />
                              <span>
                                Liên kết:{" "}
                                <strong className="text-foreground">
                                  {linkedMs
                                    ? `${linkedMs.code} (${linkedMs.ownerPic || "PM"})`
                                    : inst.triggerMilestoneName}
                                </strong>
                              </span>
                              {isLinkedMsDone && inst.paymentStatus !== "PAID" && (
                                <Badge className="bg-emerald-600 text-white border-0 text-[10px]">
                                  Mốc đã Finish → Đủ điều kiện thu tiền!
                                </Badge>
                              )}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            {roleView !== "PM" && (
                              <div className="font-bold text-foreground">
                                {formatMoney(inst.amount)}
                              </div>
                            )}
                            <div className="mt-0.5">
                              {inst.paymentStatus === "PAID" ? (
                                <span className="text-[11px] font-medium text-emerald-700">
                                  ✓ Đã thu ({inst.paidDate})
                                </span>
                              ) : inst.paymentStatus === "OVERDUE" ? (
                                <span className="text-[11px] font-medium text-red-600">
                                  Quá hạn ({inst.dueDate})
                                </span>
                              ) : (
                                <span className="text-[11px] text-muted-foreground">
                                  Hạn: {inst.dueDate}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Khối 3B: CHECKLIST KHỞI TẠO BẮT BUỘC TRƯỚC KHI KICK-OFF DỰ ÁN */}
          <Card
            className={
              draftChecklistCompletedCount === 4
                ? "shadow-none border-emerald-300 bg-emerald-50/40 overflow-hidden"
                : "shadow-none border-amber-300 bg-amber-50/40 overflow-hidden"
            }
          >
            <CardHeader
              className={
                draftChecklistCompletedCount === 4
                  ? "py-3 px-4 border-b border-emerald-800 bg-gradient-to-r from-emerald-700 to-emerald-800 text-white"
                  : "py-3 px-4 border-b border-amber-700 bg-gradient-to-r from-amber-600 to-amber-700 text-white"
              }
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <IconChecklist className="size-4 text-white" />
                    <CardTitle className="text-sm font-semibold text-white">
                      3B. Checklist Điều Kiện Bắt Buộc Trước Khi Start Dự Án (Pre-Kickoff Gatekeeper)
                    </CardTitle>
                    <Badge className="bg-white/20 text-white border border-white/30 text-[10px] font-semibold">
                      Đã đạt {draftChecklistCompletedCount}/4 nhóm điều kiện
                    </Badge>
                  </div>
                  <p className="text-xs text-white/90">
                    Rà soát nhanh 4 nhóm điều kiện chuẩn hóa (Google Drive 3 thư mục, Scope SRS, lịch Kick-off &amp; dự toán Bàn giao) trước khi lưu hợp đồng.
                  </p>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              {/* Điều kiện 1: Check Google Drive */}
              <div className="rounded-lg border bg-white p-3.5 space-y-2 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="font-semibold text-foreground flex items-center gap-1.5">
                    <IconBrandGoogleDrive className="size-4 text-emerald-600" />
                    <span>1. Check Google Drive (3 Thư mục)</span>
                  </div>
                  <div className="space-y-1.5 text-[11px]">
                    <label className="flex items-start gap-2 cursor-pointer">
                      <Checkbox
                        checked={effectiveChecklist.driveRootCreated}
                        onCheckedChange={(v) =>
                          handleToggleChecklistField({ driveRootCreated: Boolean(v) })
                        }
                      />
                      <span>[Folder 1] Đã tạo Thư mục gốc Hợp đồng</span>
                    </label>
                    <label className="flex items-start gap-2 cursor-pointer">
                      <Checkbox
                        checked={effectiveChecklist.driveTeamDocCreated}
                        onCheckedChange={(v) =>
                          handleToggleChecklistField({
                            driveTeamDocCreated: Boolean(v),
                          })
                        }
                      />
                      <span>[Folder 2] Thư mục nội bộ (Team Document)</span>
                    </label>
                    <label className="flex items-start gap-2 cursor-pointer">
                      <Checkbox
                        checked={effectiveChecklist.driveSharedDocCreated}
                        onCheckedChange={(v) =>
                          handleToggleChecklistField({
                            driveSharedDocCreated: Boolean(v),
                          })
                        }
                      />
                      <span>[Folder 3] Thư mục chia sẻ khách (Shared Document)</span>
                    </label>
                    <label className="flex items-start gap-2 cursor-pointer pt-1 border-t font-medium text-primary">
                      <Checkbox
                        checked={effectiveChecklist.drivePermissionsGranted}
                        onCheckedChange={(v) =>
                          handleToggleChecklistField({
                            drivePermissionsGranted: Boolean(v),
                          })
                        }
                      />
                      <span>Đã phân quyền chuẩn cho AM, PM, Dev & Khách</span>
                    </label>
                  </div>
                </div>
                {isCreateMode &&
                  (!googleDriveUrlDraft.trim() ||
                    !(
                      effectiveChecklist.driveRootCreated &&
                      effectiveChecklist.driveTeamDocCreated &&
                      effectiveChecklist.driveSharedDocCreated &&
                      effectiveChecklist.drivePermissionsGranted
                    )) && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleGoToStep(1)}
                      className="w-full h-7 text-[11px] gap-1 border-amber-300 bg-amber-50/70 text-amber-900 hover:bg-amber-100 mt-1"
                    >
                      <IconArrowLeft className="size-3" />
                      Quay lại Bước 1 gắn link Drive
                    </Button>
                  )}
              </div>

              {/* Điều kiện 2: Project Document */}
              <div className="rounded-lg border bg-white p-3.5 space-y-2 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="font-semibold text-foreground">
                    2. Project Document (Yêu cầu nghiệp vụ)
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Tài liệu SRS / Scope chi tiết đã được gửi vào Team Document và PM phụ trách xác nhận đã đọc hiểu đúng 100% phạm vi.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 rounded border bg-slate-50 p-2.5 cursor-pointer font-medium">
                    <Checkbox
                      checked={effectiveChecklist.pmConfirmedScope}
                      onCheckedChange={(v) =>
                        handleToggleChecklistField({ pmConfirmedScope: Boolean(v) })
                      }
                    />
                    <span>PM đã xác nhận hiểu đúng Scope dự án</span>
                  </label>
                  {isCreateMode && (!effectiveChecklist.pmConfirmedScope || draftDocs.length === 0) && (
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleGoToStep(1)}
                        className="flex-1 h-7 text-[11px] gap-1 border-amber-300 bg-amber-50/70 text-amber-900 hover:bg-amber-100"
                      >
                        <IconArrowLeft className="size-3" />
                        B1: Tải file SRS
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleGoToStep(2)}
                        className="flex-1 h-7 text-[11px] gap-1 border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      >
                        B2: Sửa Mốc
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {/* Điều kiện 3: Timeline & Lịch Kick-off */}
              <div className="rounded-lg border bg-white p-3.5 space-y-2 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="font-semibold text-foreground">
                    3. Timeline Chuẩn & Lịch Kick-off
                  </div>
                  <div className="space-y-1">
                    <span className="text-[11px] text-muted-foreground block">
                      Ngày họp Kick-off với khách:
                    </span>
                    <Input
                      type="date"
                      value={effectiveChecklist.kickoffDate || startDate}
                      onChange={(e) =>
                        handleToggleChecklistField({ kickoffDate: e.target.value })
                      }
                      className="h-7 text-xs"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 rounded border bg-slate-50 p-2.5 cursor-pointer font-medium">
                    <Checkbox
                      checked={effectiveChecklist.kickoffTimelineConfirmed}
                      onCheckedChange={(v) =>
                        handleToggleChecklistField({
                          kickoffTimelineConfirmed: Boolean(v),
                        })
                      }
                    />
                    <span>Đã có lịch Kick-off & Chốt Scope với khách</span>
                  </label>
                  {isCreateMode &&
                    (!effectiveChecklist.kickoffTimelineConfirmed ||
                      !startDate ||
                      !expectedEndDate) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleGoToStep(1)}
                        className="w-full h-7 text-[11px] gap-1 border-amber-300 bg-amber-50/70 text-amber-900 hover:bg-amber-100"
                      >
                        <IconArrowLeft className="size-3" />
                        Quay lại Bước 1 sửa ngày HĐ
                      </Button>
                    )}
                </div>
              </div>

              {/* Điều kiện 4: Handover Estimate */}
              <div className="rounded-lg border bg-white p-3.5 space-y-2 flex flex-col justify-between">
                <div className="space-y-1.5">
                  <div className="font-semibold text-foreground">
                    4. Ước Tính Phần Bàn Giao (Handover Estimate)
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-snug">
                    Bắt buộc PM phải tính cả thời gian bàn giao, họp nghiệm thu & hướng dẫn sử dụng (tránh mất cả tuần không tên gây trễ dự án).
                  </p>
                  <div className="flex items-center justify-between rounded bg-amber-50/80 border border-amber-200 px-2.5 py-1 text-[11px]">
                    <span>Tổng Estimate PM (đã gộp bàn giao):</span>
                    <strong className="text-amber-900">
                      {totalScopeEstimatedMd} MD
                    </strong>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 rounded border bg-slate-50 p-2.5 cursor-pointer font-medium">
                    <Checkbox
                      checked={effectiveChecklist.handoverEstimateConfirmed}
                      onCheckedChange={(v) =>
                        handleToggleChecklistField({
                          handoverEstimateConfirmed: Boolean(v),
                          handoverEstimateMandays: 0,
                        })
                      }
                    />
                    <span>PM đã cộng đủ thời gian Bàn giao / HDSD</span>
                  </label>
                  {isCreateMode &&
                    (!effectiveChecklist.handoverEstimateConfirmed ||
                      totalScopeEstimatedMd <= 0) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleGoToStep(2)}
                        className="w-full h-7 text-[11px] gap-1 border-amber-300 bg-amber-50/70 text-amber-900 hover:bg-amber-100"
                      >
                        <IconArrowLeft className="size-3" />
                        Quay lại Bước 2 nhập Estimate (MD)
                      </Button>
                    )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* THANH ĐIỀU HƯỚNG WIZARD DƯỚI CÙNG */}
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          {wizardStep > 1 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 text-xs gap-1.5"
              onClick={() => handleGoToStep((wizardStep - 1) as 1 | 2 | 3)}
            >
              <IconArrowLeft className="size-3.5" />
              Quay lại Bước {wizardStep - 1}
            </Button>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-9 text-xs text-slate-600"
              onClick={() => setActiveScreen("dashboard")}
            >
              Hủy & Về danh sách
            </Button>
          )}
        </div>

        <div className="text-xs text-slate-500 hidden sm:flex items-center gap-2">
          <span>
            Bước <strong className="text-slate-900">{wizardStep}</strong> / 3
          </span>
          {wizardStep === 1 && !isStep1Valid && (
            <span className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-medium text-amber-800">
              Cần nhập đủ: {step1MissingReasons.join(", ")}
            </span>
          )}
          {wizardStep === 2 && !isStep2Valid && (
            <span className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-medium text-amber-800">
              Cần hoàn thành: {step2MissingReasons.join(", ")}
            </span>
          )}
          {wizardStep === 3 && !isStep3Valid && (
            <span className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-medium text-amber-800">
              Cần hoàn thành: {step3MissingReasons.join(", ")}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {wizardStep < 3 ? (
            <Button
              type="button"
              size="sm"
              disabled={wizardStep === 1 ? !isStep1Valid : !isStep2Valid}
              title={
                wizardStep === 1 && !isStep1Valid
                  ? `Cần hoàn thành Bước 1 (thiếu: ${step1MissingReasons.join(", ")})`
                  : wizardStep === 2 && !isStep2Valid
                    ? `Cần hoàn thành Bước 2 (thiếu: ${step2MissingReasons.join(", ")})`
                    : undefined
              }
              onClick={handleNextStep}
              className="h-9 text-xs gap-1.5 bg-primary hover:bg-primary/90 text-white px-4"
            >
              {(wizardStep === 1 && !isStep1Valid) ||
              (wizardStep === 2 && !isStep2Valid) ? (
                <IconLock className="size-3.5" />
              ) : null}
              {wizardStep === 1
                ? "Tiếp theo: Mốc bàn giao & Tài chính"
                : "Tiếp theo: Đợt thanh toán & Rà soát"}
              <IconArrowRight className="size-3.5" />
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={!isStep3Valid || createContractMutation.isPending}
              title={
                !isStep3Valid
                  ? `Cần hoàn thành Bước 3 (thiếu: ${step3MissingReasons.join(", ")})`
                  : undefined
              }
              onClick={handleCreateContractSubmit}
              className="h-9 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-4"
            >
              {!isStep3Valid ? (
                <IconLock className="size-4" />
              ) : (
                <IconDeviceFloppy className="size-4" />
              )}
              {createContractMutation.isPending
                ? "Đang khởi tạo..."
                : "Hoàn tất & Lưu Hợp Đồng"}
            </Button>
          )}
        </div>
      </div>

      {/* Modal Thêm Khách Hàng */}
      <Dialog open={newCustomerModalOpen} onOpenChange={setNewCustomerModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Thêm Khách Hàng Mới</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label className="text-xs">Tên doanh nghiệp</Label>
              <Input
                value={newCustName}
                onChange={(e) => setNewCustName(e.target.value)}
                placeholder="VD: Công ty Cổ phần Đầu tư..."
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Mã số thuế</Label>
              <Input
                value={newCustTax}
                onChange={(e) => setNewCustTax(e.target.value)}
                placeholder="031..."
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label className="text-xs">Đầu mối Kỹ thuật (Họ tên)</Label>
                <Input
                  value={newCustTechName}
                  onChange={(e) => setNewCustTechName(e.target.value)}
                  placeholder="VD: Anh Minh (IT)"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">SĐT Đầu mối Kỹ thuật</Label>
                <Input
                  value={newCustTechPhone}
                  onChange={(e) => setNewCustTechPhone(e.target.value)}
                  placeholder="0909..."
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label className="text-xs">Đầu mối Kế toán (Họ tên)</Label>
                <Input
                  value={newCustAccName}
                  onChange={(e) => setNewCustAccName(e.target.value)}
                  placeholder="VD: Chị Lan (KT)"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Email Kế toán nhận HĐ VAT</Label>
                <Input
                  value={newCustAccEmail}
                  onChange={(e) => setNewCustAccEmail(e.target.value)}
                  placeholder="accounting@company.vn"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewCustomerModalOpen(false)}>
              Hủy
            </Button>
            <Button onClick={handleQuickCreateCustomer}>Lưu Khách Hàng</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
