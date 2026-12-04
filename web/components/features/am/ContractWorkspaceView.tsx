"use client"

import * as React from "react"
import {
  IconArrowLeft,
  IconArrowUpRight,
  IconBrandGoogleDrive,
  IconCheck,
  IconChecklist,
  IconCopy,
  IconDownload,
  IconEdit,
  IconExternalLink,
  IconFileText,
  IconHistory,
  IconLock,
  IconLockOpen,
  IconPlayerPlay,
  IconPlus,
  IconReceipt,
  IconRefresh,
  IconSparkles,
  IconTag,
  IconTrash,
  IconUpload,
  IconX,
} from "@tabler/icons-react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { useAuth } from "@/components/providers/auth-provider"
import { usePostApiV1FilesUpload } from "@/lib/api/generated/files/files"
import { useGetApiV1CustomersId } from "@/lib/api/generated/customers/customers"
import { useGetApiV1UsersOptions } from "@/lib/api/generated/users/users"
import {
  useDeleteApiV1ContractsIdDocumentsDocId,
  useGetApiV1Contracts,
  useGetApiV1ContractsId,
  usePatchApiV1ContractsId,
  usePostApiV1ContractsIdChangeRequests,
  usePostApiV1ContractsIdClose,
  usePostApiV1ContractsIdDocuments,
  usePostApiV1ContractsIdKickoff,
  usePostApiV1ContractsIdScopeItems,
} from "@/lib/api/generated/contracts/contracts"
import { formatDateTimeVi, formatDateVi } from "@/lib/utils/format-date"
import {
  usePatchApiV1ScopeItemsId,
  usePostApiV1ScopeItemsIdDisburseBonus,
  usePostApiV1ScopeItemsIdFinish,
  usePostApiV1ScopeItemsIdLogs,
  usePostApiV1ScopeItemsIdReopen,
} from "@/lib/api/generated/scope-items/scope-items"
import {
  usePatchApiV1InstallmentsIdPay,
  usePatchApiV1InstallmentsIdVat,
} from "@/lib/api/generated/installments/installments"
import { usePatchApiV1ChangeRequestsId } from "@/lib/api/generated/change-requests/change-requests"
import {
  isUuidString,
  mapApiContractDetailToProject,
  mapApiContractSummaryToProject,
} from "@/lib/api/contract-mapper"
import { Badge } from "@/components/ui/badge"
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { useWorkspaceUi } from "@/components/providers/workspace-ui-provider"
import { useWorkspaceRole } from "@/lib/hooks/use-workspace-data"
import {
  MandayBulletBar,
  PersonAvatar,
} from "@/components/features/am/ProductiveHomeDashboard"
import {
  calculateContractMetrics,
  ChangeRequestItem,
  ChangeRequestType,
  classifyInstallmentCollectionStatus,
  ContractProject,
  evaluateKickoffChecklist,
  FREE_SUPPORT_MAX_MD_PER_MILESTONE,
  getEffectiveMandayRate,
  getMilestoneFourMetrics,
  getMilestoneFreeSupportUsedMd,
  getTodayLocalDateStr,
  PaymentInstallment,
  PreKickoffChecklist,
  ProjectDocCategory,
  ScopeItem,
  VatCategory,
} from "@/lib/mock/am-types"
import { cn } from "@/lib/utils"

const DOC_CATEGORY_LABELS: Record<ProjectDocCategory, string> = {
  CONTRACT_SCAN: "Bản scan Hợp đồng",
  SCOPE_SRS: "Phụ lục Scope / SRS",
  CLIENT_INPUT: "Tài liệu khách gửi",
  OTHER: "Hồ sơ khác",
}

const QUICK_TAG_SUGGESTIONS = [
  "Khách khó tính",
  "Chờ sếp duyệt",
  "Nguy cơ trễ",
  "Ưu tiên VIP",
  "Khách hay đổi ý",
  "Chờ tạm ứng",
]

interface ContractWorkspaceViewProps {
  contractIdParam?: string
}

const EMPTY_CONTRACT_SHELL: ContractProject = {
  id: "",
  contractCode: "",
  projectName: "",
  customerId: "",
  customerName: "",
  signedDate: "",
  startDate: "",
  expectedEndDate: "",
  amOwner: "",
  pmOwner: "",
  phase: "PRE_PROJECT",
  googleDriveUrl: "",
  drivePermissionsVerified: false,
  baseContractValue: 0,
  approvedUpsellValue: 0,
  fixedCostAllocation: 0,
  salesCommissionAmount: 0,
  riskReservePercent: 0,
  standardMandayRate: 0,
  initialMaxMandays: 0,
  upsellAddedMandays: 0,
  amTargetMandays: 0,
  pmEstimatedMandays: 0,
  actualConsumedMandays: 0,
  hasVatItems: false,
  hasNonVatItems: true,
  vatRatePercent: 0,
  vatPortionAmount: 0,
  nonVatPortionAmount: 0,
  invoiceMethod: "BY_INSTALLMENT",
  externalAccountantNote: "",
  manualForceRedFlag: false,
  quickActionBlocker: "",
  installments: [],
  scopeItems: [],
  changeRequests: [],
  handover: {
    sourceCodeDelivered: false,
    userGuideAndVideoDelivered: false,
    signedAcceptanceScanUploaded: false,
  },
  kpiBonusSplitPercent: 50,
}

export function ContractWorkspaceView({ contractIdParam }: ContractWorkspaceViewProps = {}) {
  const queryClient = useQueryClient()
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth()
  const canQueryRealApi = isAuthenticated && !isAuthLoading
  const {
    hasRole,
    isBodOrAdmin,
    isPmRole,
    canConfirmAccountantOps: canConfirmBonusPayout,
  } = useWorkspaceRole()
  const uploadScanMutation = usePostApiV1FilesUpload()
  const addDocumentMutation = usePostApiV1ContractsIdDocuments()
  const deleteDocumentMutation = useDeleteApiV1ContractsIdDocumentsDocId()
  const bbntScanInputRef = React.useRef<HTMLInputElement | null>(null)
  const docUploadInputRef = React.useRef<HTMLInputElement | null>(null)

  const usersOptionsQuery = useGetApiV1UsersOptions(undefined, {
    query: { enabled: canQueryRealApi },
  })
  const realUserOptions = React.useMemo(() => {
    const raw = usersOptionsQuery.data?.data || []
    return raw
      .filter((u) => Boolean(u.full_name))
      .map((u) => ({
        id: u.user_id || u.username || u.full_name || "",
        name: String(u.full_name || "").trim(),
        label: `${u.full_name}${u.role ? ` (${u.role})` : ""}`,
      }))
  }, [usersOptionsQuery.data])

  const { openContractDetail, setActiveScreen, formatMoney } = useWorkspaceUi()
  const roleView: "AM" | "BOD" | "PM" = isPmRole
    ? "PM"
    : isBodOrAdmin
      ? "BOD"
      : "AM"

  const effectiveId = contractIdParam || ""
  const isApiContract = canQueryRealApi && isUuidString(effectiveId)

  const apiContractDetailQuery = useGetApiV1ContractsId(effectiveId, {
    query: { enabled: isApiContract },
  })
  const apiContractListQuery = useGetApiV1Contracts(
    { page: 1, limit: 100 },
    { query: { enabled: canQueryRealApi } }
  )

  const kickoffMutation = usePostApiV1ContractsIdKickoff()
  const updateContractMutation = usePatchApiV1ContractsId()
  const logMandaysMutation = usePostApiV1ScopeItemsIdLogs()
  const finishMutation = usePostApiV1ScopeItemsIdFinish()
  const reopenMutation = usePostApiV1ScopeItemsIdReopen()
  const disburseBonusMutation = usePostApiV1ScopeItemsIdDisburseBonus()
  const payInstallmentMutation = usePatchApiV1InstallmentsIdPay()
  const updateInstallmentVatMutation = usePatchApiV1InstallmentsIdVat()
  const patchScopeMutation = usePatchApiV1ScopeItemsId()
  const createScopeMutation = usePostApiV1ContractsIdScopeItems()
  const createCrMutation = usePostApiV1ContractsIdChangeRequests()
  const resolveCrMutation = usePatchApiV1ChangeRequestsId()
  const closeContractMutation = usePostApiV1ContractsIdClose()
  const [approvingCrId, setApprovingCrId] = React.useState<string | null>(null)
  const canApproveChangeRequest = hasRole("ADMIN", "BOD", "AM")

  const contracts = React.useMemo(() => {
    return (apiContractListQuery.data?.data?.items || []).map(
      mapApiContractSummaryToProject
    )
  }, [apiContractListQuery.data])

  const resolvedRealContract = React.useMemo(() => {
    if (isApiContract && apiContractDetailQuery.data?.data) {
      return mapApiContractDetailToProject(apiContractDetailQuery.data.data)
    }
    return null
  }, [isApiContract, apiContractDetailQuery.data])

  const contract = resolvedRealContract || EMPTY_CONTRACT_SHELL

  const handlePersistHandoverPatch = React.useCallback(
    async (patch: Partial<ContractProject["handover"]>, successMsg?: string) => {
      if (!isApiContract || contract.phase === "CLOSED") return
      const nextHandover = {
        ...contract.handover,
        ...patch,
      }
      try {
        await updateContractMutation.mutateAsync({
          id: contract.id,
          data: { handover: nextHandover },
        })
        queryClient.invalidateQueries({ queryKey: ["/api/v1/contracts"] })
        queryClient.invalidateQueries({
          queryKey: [`/api/v1/contracts/${effectiveId}`],
        })
        if (successMsg) toast.success(successMsg)
      } catch {
        toast.error("Không thể lưu Checklist Bàn giao xuống cơ sở dữ liệu")
      }
    },
    [
      isApiContract,
      contract.phase,
      contract.handover,
      contract.id,
      updateContractMutation,
      queryClient,
      effectiveId,
    ]
  )

  const handleUpdateCustomTags = React.useCallback(
    async (nextTags: string[], successMsg: string) => {
      if (!isApiContract) return
      try {
        await updateContractMutation.mutateAsync({
          id: contract.id,
          data: { am_custom_tags: nextTags },
        })
        queryClient.invalidateQueries({ queryKey: ["/api/v1/contracts"] })
        queryClient.invalidateQueries({
          queryKey: [`/api/v1/contracts/${effectiveId}`],
        })
        toast.success(successMsg)
      } catch {
        toast.error("Không thể cập nhật nhãn hợp đồng")
      }
    },
    [isApiContract, updateContractMutation, contract.id, queryClient, effectiveId]
  )

  const invalidateCurrentContract = React.useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["/api/v1/contracts"] })
    queryClient.invalidateQueries({
      queryKey: [`/api/v1/contracts/${effectiveId}`],
    })
  }, [queryClient, effectiveId])
  const metrics = React.useMemo(
    () => calculateContractMetrics(contract),
    [contract]
  )
  const kickoffEval = React.useMemo(
    () => evaluateKickoffChecklist(contract),
    [contract]
  )

  // 5 Tab chính trên trang Chi tiết dự án (tự reset theo effectiveId & tự ẩn billing với PM)
  const [tabState, setTabState] = React.useState<{
    contractId: string
    tab: "milestones" | "crs" | "billing" | "docs" | "setup"
  }>({ contractId: effectiveId, tab: "milestones" })
  const rawActiveTab =
    tabState.contractId === effectiveId ? tabState.tab : "milestones"
  const activeTab =
    isPmRole && rawActiveTab === "billing" ? "milestones" : rawActiveTab
  const setActiveTab = React.useCallback(
    (tab: "milestones" | "crs" | "billing" | "docs" | "setup") => {
      setTabState({ contractId: effectiveId, tab })
    },
    [effectiveId]
  )

  const setupCustomerDetailQuery = useGetApiV1CustomersId(
    contract.customerId || "",
    {
      query: {
        enabled:
          canQueryRealApi &&
          activeTab === "setup" &&
          isUuidString(contract.customerId),
      },
    }
  )
  const setupCustomerDetail = setupCustomerDetailQuery.data?.data

  // Bộ lọc & Form tạo CR trong Tab 2 (Tổng hợp Phát sinh CR & Hỗ trợ 0đ)
  const [crTabFilter, setCrTabFilter] = React.useState<
    "ALL" | "PENDING" | "FREE_SUPPORT" | "UPSELL" | "REJECTED"
  >("ALL")
  const [tabAddCrState, setTabAddCrState] = React.useState<{
    contractId: string
    open: boolean
  }>({ contractId: effectiveId, open: false })
  const tabAddCrOpen =
    tabAddCrState.contractId === effectiveId && tabAddCrState.open
  const setTabAddCrOpen = React.useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      setTabAddCrState((prev) => {
        const currentOpen = prev.contractId === effectiveId && prev.open
        const resolved = typeof next === "function" ? next(currentOpen) : next
        return { contractId: effectiveId, open: resolved }
      })
    },
    [effectiveId]
  )
  const [tabCrScopeId, setTabCrScopeId] = React.useState("")
  const [tabCrType, setTabCrType] =
    React.useState<ChangeRequestType>("FREE_SUPPORT")
  const [tabCrTitle, setTabCrTitle] = React.useState("")
  const [tabCrDevMd, setTabCrDevMd] = React.useState("0.5")
  const [tabCrTargetMd, setTabCrTargetMd] = React.useState("1")
  const [tabCrQuoteVnd, setTabCrQuoteVnd] = React.useState("15000000")

  // Quick + Log MD Dialog 1-click trực tiếp từ dòng Mốc ở Tab 1
  const [quickLogScopeId, setQuickLogScopeId] = React.useState<string | null>(
    null
  )
  const [quickLogDeltaMd, setQuickLogDeltaMd] = React.useState("1")
  const [quickLogDate, setQuickLogDate] = React.useState(
    new Date().toISOString().slice(0, 10)
  )
  const [quickLogNote, setQuickLogNote] = React.useState("")

  // Tab 4: Upload tài liệu mới cho dự án
  const [docUploadCategory, setDocUploadCategory] =
    React.useState<ProjectDocCategory>("CONTRACT_SCAN")
  const [payingInstallmentId, setPayingInstallmentId] = React.useState<
    string | null
  >(null)

  // Slide-over Drawers
  const [selectedScopeId, setSelectedScopeId] = React.useState<string | null>(
    null
  )
  const [kickoffDrawerOpen, setKickoffDrawerOpen] = React.useState(false)
  const [handoverDrawerOpen, setHandoverDrawerOpen] = React.useState(false)
  const [tagModalOpen, setTagModalOpen] = React.useState(false)
  const [newTagDraft, setNewTagDraft] = React.useState("")
  const [vatModalOpen, setVatModalOpen] = React.useState(false)
  const [vatRateDraft, setVatRateDraft] = React.useState<string>("0")

  // Modal Sửa thông tin chung dự án (Tên HĐ, PM tổng, Hạn kết thúc, Link Drive, Chu kỳ check-in)
  const [editProjectOpen, setEditProjectOpen] = React.useState(false)
  const [editProjectName, setEditProjectName] = React.useState("")
  const [editProjectPmId, setEditProjectPmId] = React.useState("")
  const [editProjectStartDate, setEditProjectStartDate] = React.useState("")
  const [editProjectEndDate, setEditProjectEndDate] = React.useState("")
  const [editProjectDriveUrl, setEditProjectDriveUrl] = React.useState("")
  const [editProjectCycleDays, setEditProjectCycleDays] = React.useState("7")

  // Modal Xuất / Sửa Hóa đơn VAT ngay trong Tab 3 của Dự án
  const instVatFileInputRef = React.useRef<HTMLInputElement | null>(null)
  const [issuingVatInstallment, setIssuingVatInstallment] =
    React.useState<PaymentInstallment | null>(null)
  const [instVatStatusDraft, setInstVatStatusDraft] = React.useState<
    "ISSUED" | "SENT_TO_ACCOUNTANT"
  >("ISSUED")
  const [instVatNumberDraft, setInstVatNumberDraft] = React.useState("")
  const [instVatUrlDraft, setInstVatUrlDraft] = React.useState("")
  const [instVatFileIdDraft, setInstVatFileIdDraft] = React.useState<
    string | null
  >(null)

  // Modal + Thêm Mốc bàn giao mới
  const [addScopeOpen, setAddScopeOpen] = React.useState(false)
  const [newScopeCode, setNewScopeCode] = React.useState("")
  const [newScopeTitle, setNewScopeTitle] = React.useState("")
  const [newScopePic, setNewScopePic] = React.useState(contract.pmOwner)
  const [newScopeLimitMd, setNewScopeLimitMd] = React.useState("20")
  const [newScopeTargetMd, setNewScopeTargetMd] = React.useState("16")
  const [newScopeEstMd, setNewScopeEstMd] = React.useState("16")
  const [newScopeStartDate, setNewScopeStartDate] = React.useState(
    contract.startDate || ""
  )
  const [newScopeDueDate, setNewScopeDueDate] = React.useState(
    contract.expectedEndDate || ""
  )
  const [newScopePrice, setNewScopePrice] = React.useState("60000000")
  const [newScopeVat, setNewScopeVat] = React.useState<VatCategory>("NON_VAT")

  // State trong Drawer Chi tiết Mốc bàn giao
  const [logModeOpen, setLogModeOpen] = React.useState(false)
  const [logDeltaMd, setLogDeltaMd] = React.useState("3")
  const [logDate, setLogDate] = React.useState(
    new Date().toISOString().slice(0, 10)
  )
  const [logNote, setLogNote] = React.useState("")

  const [editScopeMode, setEditScopeMode] = React.useState(false)
  const [editPic, setEditPic] = React.useState("")
  const [editStartDate, setEditStartDate] = React.useState("")
  const [editDueDate, setEditDueDate] = React.useState("")
  const [editLimitMd, setEditLimitMd] = React.useState("")
  const [editTargetMd, setEditTargetMd] = React.useState("")
  const [editEstMd, setEditEstMd] = React.useState("")

  // State Ghi nhận Phát sinh (Upsell / Hỗ trợ 0đ <= 1 MD) ngay trong Drawer
  const [addCrMode, setAddCrMode] = React.useState(false)
  const [crType, setCrType] = React.useState<ChangeRequestType>("FREE_SUPPORT")
  const [crTitle, setCrTitle] = React.useState("")
  const [crDevMd, setCrDevMd] = React.useState("0.5")
  const [crTargetMd] = React.useState("1")
  const [crQuoteVnd, setCrQuoteVnd] = React.useState("15000000")

  // State Sửa báo giá & Từ chối (kèm lý do) cho CR đang chờ duyệt
  const [editingCrId, setEditingCrId] = React.useState<string | null>(null)
  const [editCrEstMd, setEditCrEstMd] = React.useState("")
  const [editCrAllocMd, setEditCrAllocMd] = React.useState("")
  const [editCrQuoteVnd, setEditCrQuoteVnd] = React.useState("")
  const [editCrNote, setEditCrNote] = React.useState("")
  const [rejectingCrId, setRejectingCrId] = React.useState<string | null>(null)
  const [rejectCrReason, setRejectCrReason] = React.useState("")
  const [mutatingCrId, setMutatingCrId] = React.useState<string | null>(null)

  // State Mở lại Mốc (Reopen Milestone)
  const [reopenModeOpen, setReopenModeOpen] = React.useState(false)
  const [reopenReason, setReopenReason] = React.useState("")

  const activeScope = React.useMemo(
    () => contract.scopeItems.find((s) => s.id === selectedScopeId) || null,
    [contract.scopeItems, selectedScopeId]
  )

  const quickLogScope = React.useMemo(
    () => contract.scopeItems.find((s) => s.id === quickLogScopeId) || null,
    [contract.scopeItems, quickLogScopeId]
  )

  const effectiveNewScopePic =
    newScopePic || contract.pmOwner || realUserOptions[0]?.name || ""

  const picDropdownOptions = React.useMemo(() => {
    const seen = new Set<string>()
    const list: Array<{ value: string; label: string }> = []
    realUserOptions.forEach((u) => {
      if (u.name && !seen.has(u.name)) {
        seen.add(u.name)
        list.push({ value: u.name, label: u.label })
      }
    })
    ;[contract.pmOwner, editPic, effectiveNewScopePic].forEach((fallbackName) => {
      const clean = (fallbackName || "").trim()
      if (clean && !seen.has(clean)) {
        seen.add(clean)
        list.push({ value: clean, label: clean })
      }
    })
    return list
  }, [realUserOptions, contract.pmOwner, editPic, effectiveNewScopePic])

  const allProgressLogs = React.useMemo(() => {
    const merged: Array<{
      id: string
      scopeCode: string
      scopeTitle: string
      updatedAt: string
      updatedBy: string
      deltaMandays?: number
      newActualMandays: number
      note?: string
    }> = []
    contract.scopeItems.forEach((s, idx) => {
      ;(s.progressLogs || []).forEach((lg) => {
        merged.push({
          id: `${s.id}-${lg.id}`,
          scopeCode: s.code || `M${idx + 1}`,
          scopeTitle: s.title,
          updatedAt: lg.updatedAt,
          updatedBy: lg.updatedBy,
          deltaMandays: lg.deltaMandays,
          newActualMandays: lg.newActualMandays,
          note: lg.note,
        })
      })
    })
    return merged.sort((a, b) =>
      String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))
    )
  }, [contract.scopeItems])

          const pendingCrCount = React.useMemo(
            () =>
              contract.changeRequests.filter(
                (cr) => cr.status === "PM_ESTIMATING" || cr.status === "AM_QUOTING"
              ).length,
            [contract.changeRequests]
          )

          const handleSubmitQuickLog = async () => {
            if (!quickLogScope || !isApiContract) return
            const delta = Number(quickLogDeltaMd)
            if (isNaN(delta) || delta <= 0) {
              toast.error("Vui lòng nhập số ngày công tiêu hao > 0")
              return
            }
            const noteText =
              quickLogNote.trim() ||
              `Cập nhật nhanh ngày công ${quickLogScope.code}: +${delta} MD`
            try {
              await logMandaysMutation.mutateAsync({
                id: quickLogScope.id,
                data: {
                  delta_mandays: delta,
                  check_date: quickLogDate,
                  note: noteText,
                },
              })
              invalidateCurrentContract()
              toast.success(
                `Đã ghi nhận +${delta} ngày công cho ${quickLogScope.code}!`
              )
              setQuickLogNote("")
              setQuickLogDeltaMd("1")
              setQuickLogScopeId(null)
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

          const handleSubmitTabCr = async () => {
            if (!isApiContract) return
            const targetScope = contract.scopeItems.find((s) => s.id === tabCrScopeId)
            if (!targetScope) {
              toast.error("Vui lòng chọn Mốc bàn giao áp dụng phát sinh")
              return
            }
            if (!tabCrTitle.trim()) {
              toast.error("Vui lòng nhập nội dung yêu cầu phát sinh")
              return
            }
            const devMd = Number(tabCrDevMd) || 0
            if (devMd <= 0) {
              toast.error("Vui lòng nhập khối lượng ngày công > 0")
              return
            }
            if (tabCrType === "FREE_SUPPORT") {
              const usedFree = getMilestoneFreeSupportUsedMd(contract, targetScope.id)
              if (usedFree + devMd > FREE_SUPPORT_MAX_MD_PER_MILESTONE + 1e-6) {
                toast.error(
                  `Mốc ${targetScope.code} đã dùng ${usedFree}/${FREE_SUPPORT_MAX_MD_PER_MILESTONE} ngày Hỗ trợ 0đ! Phần vượt mức bắt buộc chuyển sang Phụ lục thu phí.`
                )
                return
              }
            }
            try {
              await createCrMutation.mutateAsync({
                id: contract.id,
                data: {
                  target_scope_item_id: targetScope.id,
                  cr_type: tabCrType,
                  title: tabCrTitle.trim(),
                  description: `Phát sinh tại mốc ${targetScope.code}: ${tabCrTitle.trim()}`,
                  requested_by_client_contact: contract.customerName,
                  dev_mandays: devMd,
                  pm_estimated_mandays: devMd,
                  am_allocated_to_pm_mandays:
                    tabCrType === "UPSELL"
                      ? Math.max(0.5, Number(tabCrTargetMd) || devMd)
                      : devMd,
                  quoted_price_vnd:
                    tabCrType === "UPSELL" ? Math.max(0, Number(tabCrQuoteVnd) || 0) : 0,
                  vat_category:
                    Number(contract.vatRatePercent || 0) === 0
                      ? "NON_VAT"
                      : Number(contract.vatRatePercent) === 8
                        ? "VAT_8"
                        : "VAT_10",
                  timeline_impact_days: tabCrType === "UPSELL" ? 5 : 0,
                },
              })
              invalidateCurrentContract()
              toast.success(
                `Đã ghi nhận ${tabCrType === "FREE_SUPPORT" ? "Hỗ trợ 0đ" : "Phụ lục Upsell"} cho ${targetScope.code}!`
              )
              setTabCrTitle("")
              setTabAddCrOpen(false)
            } catch (err) {
              const axiosErr = err as {
                response?: { data?: { errors?: Array<{ message?: string }> } }
              }
              toast.error(
                axiosErr?.response?.data?.errors?.[0]?.message ||
                "Không thể ghi nhận phát sinh"
              )
            }
          }

          const handleCopyContractGoodwillEvidence = () => {
            const freeCrs = contract.changeRequests.filter(
              (cr) =>
                cr.crType === "FREE_SUPPORT" || cr.status === "APPROVED_FREE_GOODWILL"
            )
            if (freeCrs.length === 0) {
              toast.info("Dự án này chưa có khoản hỗ trợ 0đ nào.")
              return
            }
            const totalRealDays = freeCrs.reduce(
              (sum, cr) => sum + Number(cr.pmEstimatedMandays || 0),
              0
            )
            const lines = freeCrs.map(
              (cr, idx) =>
                `${idx + 1}. ${cr.title} (${formatDateVi(cr.requestedDate)}): ${cr.devMandays ?? cr.pmEstimatedMandays} MD hỗ trợ 0đ (1:1)`
            )
            const body = `Kính gửi Quý khách hàng ${contract.customerName},\nDự án: ${contract.projectName} (${contract.contractCode})\n\nTrong quá trình triển khai vừa qua, bên em đã ưu tiên hỗ trợ miễn phí (0 đồng) cho Quý khách ${freeCrs.length} hạng mục phát sinh ngoài phạm vi hợp đồng (tổng cộng ${totalRealDays} ngày công thực tế):\n${lines.join("\n")}\n\nRất mong Anh/Chị hỗ trợ bên em hoàn tất nghiệm thu / thanh toán đợt tiếp theo. Trân trọng cảm ơn Anh/Chị!`
            navigator.clipboard?.writeText(body)
            toast.success("Đã sao chép bằng chứng hỗ trợ 0đ vào bộ nhớ tạm!")
          }

          const handleUploadContractDocument = async (file: File) => {
            if (!isApiContract) return
            try {
              const uploaded = await uploadScanMutation.mutateAsync({
                data: {
                  file,
                  contract_id: contract.id,
                  category: docUploadCategory,
                },
              })
              const fileData = uploaded?.data
              const fileUrl =
                fileData?.url ||
                (fileData?.file_id ? `/api/v1/files/${fileData.file_id}` : "")
              if (!fileUrl) {
                toast.error("Tải file thành công nhưng thiếu đường dẫn lưu hồ sơ")
                return
              }
              const readableSize =
                file.size >= 1024 * 1024
                  ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
                  : `${Math.max(1, Math.round(file.size / 1024))} KB`
              await addDocumentMutation.mutateAsync({
                id: contract.id,
                data: {
                  doc_type: docUploadCategory,
                  title: file.name,
                  url: fileUrl,
                  file_id: fileData?.file_id || null,
                  file_size: readableSize,
                },
              })
              invalidateCurrentContract()
              toast.success(`Đã tải lên và gắn tài liệu "${file.name}" vào hồ sơ dự án!`)
            } catch (err) {
              const axiosErr = err as {
                response?: { data?: { errors?: Array<{ message?: string }> } }
              }
              toast.error(
                axiosErr?.response?.data?.errors?.[0]?.message ||
                "Không thể tải tài liệu lên (PDF/Ảnh/DOCX/XLSX ≤ 15MB)"
              )
            }
          }

          const handleMarkInstallmentPaid = async (instId: string, instName: string) => {
            if (!isApiContract) return
            setPayingInstallmentId(instId)
            try {
              await payInstallmentMutation.mutateAsync({
                id: instId,
              })
              invalidateCurrentContract()
              toast.success(`Đã xác nhận thanh toán (PAID) cho ${instName}!`)
            } catch (err) {
              const axiosErr = err as {
                response?: { data?: { errors?: Array<{ message?: string }> } }
              }
              toast.error(
                axiosErr?.response?.data?.errors?.[0]?.message ||
                "Không thể xác nhận thanh toán đợt này"
              )
            } finally {
              setPayingInstallmentId(null)
            }
          }

          const handleOpenEditProject = () => {
            const matchedPm = realUserOptions.find(
              (u) =>
                isUuidString(u.id) &&
                (u.id === contract.pmOwnerId ||
                  u.name.toLowerCase() === contract.pmOwner.split("(")[0].trim().toLowerCase())
            )
            setEditProjectName(contract.projectName || "")
            setEditProjectPmId(
              contract.pmOwnerId && isUuidString(contract.pmOwnerId)
                ? contract.pmOwnerId
                : matchedPm?.id || "__UNASSIGNED__"
            )
            setEditProjectStartDate(
              contract.startDate ? String(contract.startDate).slice(0, 10) : ""
            )
            setEditProjectEndDate(
              contract.expectedEndDate
                ? String(contract.expectedEndDate).slice(0, 10)
                : ""
            )
            setEditProjectDriveUrl(contract.googleDriveUrl || "")
            setEditProjectCycleDays(String(contract.checkCycleDays || 7))
            setEditProjectOpen(true)
          }

          const handleSaveProjectInfo = async () => {
            if (!isApiContract) return
            const trimmedName = editProjectName.trim()
            if (trimmedName.length < 2) {
              toast.error("Tên dự án / hợp đồng cần tối thiểu 2 ký tự")
              return
            }
            const parsedCycle = Math.max(
              1,
              Math.min(30, Math.round(Number(editProjectCycleDays) || 7))
            )
            const trimmedDrive = editProjectDriveUrl.trim()
            if (
              trimmedDrive &&
              !/^https?:\/\//i.test(trimmedDrive)
            ) {
              toast.error("Link Google Drive phải bắt đầu bằng https:// hoặc http://")
              return
            }
            if (
              editProjectStartDate &&
              editProjectEndDate &&
              editProjectEndDate < editProjectStartDate
            ) {
              toast.error("Hạn hoàn thành dự kiến phải lớn hơn hoặc bằng Ngày bắt đầu")
              return
            }
            try {
              await updateContractMutation.mutateAsync({
                id: contract.id,
                data: {
                  name: trimmedName,
                  owner_pm_id:
                    editProjectPmId &&
                    editProjectPmId !== "__UNASSIGNED__" &&
                    isUuidString(editProjectPmId)
                      ? editProjectPmId
                      : null,
                  start_date: editProjectStartDate.trim() || null,
                  end_date: editProjectEndDate.trim() || null,
                  drive_root_url: trimmedDrive || null,
                  check_cycle_days: parsedCycle,
                },
              })
              invalidateCurrentContract()
              setEditProjectOpen(false)
              toast.success("Đã cập nhật thông tin chung dự án!")
            } catch (err) {
              const axiosErr = err as {
                response?: { data?: { errors?: Array<{ message?: string }> } }
              }
              toast.error(
                axiosErr?.response?.data?.errors?.[0]?.message ||
                  "Không thể cập nhật thông tin dự án"
              )
            }
          }

          const handleOpenInstallmentVatModal = (inst: PaymentInstallment) => {
            setIssuingVatInstallment(inst)
            setInstVatStatusDraft(
              inst.vatInvoiceStatus === "SENT_TO_ACCOUNTANT"
                ? "SENT_TO_ACCOUNTANT"
                : "ISSUED"
            )
            setInstVatNumberDraft(inst.vatInvoiceNumber || "")
            setInstVatUrlDraft(inst.vatInvoiceFileUrl || "")
            setInstVatFileIdDraft(null)
          }

          const handleUploadInstallmentVatFile = async (file: File) => {
            if (!isApiContract || !issuingVatInstallment) return
            try {
              const uploaded = await uploadScanMutation.mutateAsync({
                data: {
                  file,
                  contract_id: contract.id,
                  installment_id: issuingVatInstallment.id,
                  category: "INVOICE",
                },
              })
              const fileData = uploaded?.data
              const fileUrl =
                fileData?.url ||
                (fileData?.file_id ? `/api/v1/files/${fileData.file_id}` : "")
              if (!fileUrl) {
                toast.error("Tải file thành công nhưng thiếu đường dẫn tệp")
                return
              }
              setInstVatUrlDraft(fileUrl)
              setInstVatFileIdDraft(fileData?.file_id || null)
              toast.success(`Đã tải file Hóa đơn VAT "${file.name}"!`)
            } catch (err) {
              const axiosErr = err as {
                response?: { data?: { errors?: Array<{ message?: string }> } }
              }
              toast.error(
                axiosErr?.response?.data?.errors?.[0]?.message ||
                  "Không thể tải file Hóa đơn VAT (PDF/Ảnh ≤ 15MB)"
              )
            }
          }

          const handleConfirmInstallmentVat = async () => {
            if (!isApiContract || !issuingVatInstallment) return
            const trimmedNumber = instVatNumberDraft.trim()
            if (instVatStatusDraft === "ISSUED" && !trimmedNumber) {
              toast.error("Vui lòng nhập Số hóa đơn VAT trước khi xác nhận Đã xuất")
              return
            }
            try {
              await updateInstallmentVatMutation.mutateAsync({
                id: issuingVatInstallment.id,
                data: {
                  vat_invoice_status: instVatStatusDraft,
                  vat_invoice_number: trimmedNumber || null,
                  vat_invoice_file_id: instVatFileIdDraft || null,
                  vat_invoice_file_url: instVatUrlDraft.trim() || null,
                },
              })
              invalidateCurrentContract()
              queryClient.invalidateQueries({
                queryKey: ["/api/v1/installments/queue"],
              })
              toast.success(
                instVatStatusDraft === "ISSUED"
                  ? `Đã lưu Hóa đơn VAT #${trimmedNumber} cho ${issuingVatInstallment.name}!`
                  : `Đã chuyển phiếu xuất VAT cho Kế toán (${issuingVatInstallment.name})!`
              )
              setIssuingVatInstallment(null)
              setInstVatFileIdDraft(null)
            } catch (err) {
              const axiosErr = err as {
                response?: { data?: { errors?: Array<{ message?: string }> } }
              }
              toast.error(
                axiosErr?.response?.data?.errors?.[0]?.message ||
                  "Không thể cập nhật thông tin Hóa đơn VAT"
              )
            }
          }

          const handleOpenScopeDrawer = (item: ScopeItem) => {
            const four = getMilestoneFourMetrics(item, contract)
            setSelectedScopeId(item.id)
            setLogModeOpen(false)
            setEditScopeMode(false)
            setAddCrMode(false)
            setEditingCrId(null)
            setRejectingCrId(null)
            setRejectCrReason("")
            setReopenModeOpen(false)
            setReopenReason("")
            setEditPic(item.ownerPic || contract.pmOwner)
            setEditStartDate(item.startDate || "")
            setEditDueDate(item.dueDate || "")
            setEditLimitMd(String(four.limitMandays))
            setEditTargetMd(String(four.targetMandays))
            setEditEstMd(String(four.estimateMandays))
          }

          const handleSubmitPeriodicLog = async () => {
            if (!activeScope) return
            const delta = Number(logDeltaMd)
            if (isNaN(delta) || delta <= 0) {
              toast.error("Vui lòng nhập số Manday tiêu hao > 0")
              return
            }
            const noteText =
              logNote.trim() ||
              `Check-in định kỳ ${activeScope.code || "Mốc"}: +${delta} MD`

            if (!isApiContract) return
            try {
              await logMandaysMutation.mutateAsync({
                id: activeScope.id,
                data: {
                  delta_mandays: delta,
                  check_date: logDate,
                  note: noteText,
                },
              })
              invalidateCurrentContract()
              toast.success(`Đã ghi nhận +${delta} ngày công cho ${activeScope.code}!`)
              setLogNote("")
              setLogModeOpen(false)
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

          const handleSaveScopeConfig = async () => {
            if (!activeScope || !isApiContract) return
            if (editStartDate && editDueDate && editDueDate < editStartDate) {
              toast.error("Đến ngày (Hạn bàn giao) không được nhỏ hơn Từ ngày của Mốc")
              return
            }
            const limitVal = Math.max(1, Number(editLimitMd) || 1)
            const targetVal = Math.max(1, Number(editTargetMd) || 1)
            const estVal = Math.max(0, Number(editEstMd) || 0)

            try {
              await patchScopeMutation.mutateAsync({
                id: activeScope.id,
                data: {
                  owner_pic: editPic.trim() || contract.pmOwner,
                  start_date: editStartDate || null,
                  due_date: editDueDate || null,
                  ...(isBodOrAdmin ? { limit_mandays: limitVal } : {}),
                  ...(!isPmRole ? { target_mandays: targetVal } : {}),
                  estimated_mandays: estVal,
                  handover_estimated_mandays: 0,
                },
              })
              invalidateCurrentContract()
              setEditScopeMode(false)
              toast.success("Đã cập nhật cấu hình 4 chỉ số của Mốc bàn giao!")
            } catch (err) {
              const axiosErr = err as {
                response?: { data?: { errors?: Array<{ message?: string }> } }
              }
              toast.error(
                axiosErr?.response?.data?.errors?.[0]?.message ||
                "Không thể cập nhật chỉ số Mốc"
              )
            }
          }

          const handleCreateScopeItem = async () => {
            if (!isApiContract) return
            if (!newScopeTitle.trim()) {
              toast.error("Vui lòng nhập Tên mốc bàn giao")
              return
            }
            if (newScopeStartDate && newScopeDueDate && newScopeDueDate < newScopeStartDate) {
              toast.error("Đến ngày (Hạn bàn giao) không được nhỏ hơn Từ ngày của Mốc")
              return
            }
            const nextIdx = contract.scopeItems.length + 1
            const code = newScopeCode.trim() || `M${nextIdx}`
            const limitVal = Math.max(1, Number(newScopeLimitMd) || 15)
            const targetVal = Math.max(1, Number(newScopeTargetMd) || 12)
            const estVal = Math.max(0, Number(newScopeEstMd) || 12)
            const priceVal = Math.max(0, Number(newScopePrice) || 0)

            try {
              await createScopeMutation.mutateAsync({
                id: contract.id,
                data: {
                  code,
                  title: newScopeTitle.trim(),
                  owner_pic: effectiveNewScopePic.trim() || contract.pmOwner,
                  start_date: newScopeStartDate || null,
                  due_date: newScopeDueDate || null,
                  amount_before_vat: priceVal,
                  vat_category: newScopeVat,
                  limit_mandays: limitVal,
                  target_mandays: targetVal,
                  estimated_mandays: estVal,
                  handover_estimated_mandays: 0,
                },
              })
              invalidateCurrentContract()
              toast.success(`Đã thêm mốc ${code} vào hợp đồng!`)
              setAddScopeOpen(false)
              setNewScopeCode("")
              setNewScopeTitle("")
            } catch (err) {
              const axiosErr = err as {
                response?: { data?: { errors?: Array<{ message?: string }> } }
              }
              toast.error(
                axiosErr?.response?.data?.errors?.[0]?.message ||
                  "Không thể thêm Mốc bàn giao"
              )
            }
          }

          const handleSubmitScopeCr = async () => {
                if (!activeScope || !isApiContract) return
                if (!crTitle.trim()) {
                  toast.error("Vui lòng nhập nội dung yêu cầu phát sinh")
                  return
                }
                const devMd = Number(crDevMd) || 0
                if (devMd <= 0) {
                  toast.error("Vui lòng nhập khối lượng ngày công > 0")
                  return
                }
                if (crType === "FREE_SUPPORT") {
                  const usedFreeOnScope = getMilestoneFreeSupportUsedMd(
                    contract,
                    activeScope.id
                  )
                  if (
                    usedFreeOnScope + devMd >
                    FREE_SUPPORT_MAX_MD_PER_MILESTONE + 1e-6
                  ) {
                    toast.error(
                      `Mốc ${activeScope.code} đã dùng ${usedFreeOnScope}/${FREE_SUPPORT_MAX_MD_PER_MILESTONE} ngày Hỗ trợ 0đ! Phần vượt quá 1 MD Dev/mốc bắt buộc chuyển sang Phụ lục thu phí (Upsell).`
                    )
                    return
                  }
                }

                try {
                  await createCrMutation.mutateAsync({
                    id: contract.id,
                    data: {
                      target_scope_item_id: activeScope.id,
                      cr_type: crType,
                      title: crTitle.trim(),
                      description: `Phát sinh tại mốc ${activeScope.code}: ${crTitle.trim()}`,
                      requested_by_client_contact: contract.customerName,
                      dev_mandays: devMd,
                      pm_estimated_mandays: devMd,
                      am_allocated_to_pm_mandays:
                        crType === "UPSELL" ? Math.max(1, Number(crTargetMd) || devMd) : devMd,
                      quoted_price_vnd:
                        crType === "UPSELL" ? Math.max(0, Number(crQuoteVnd) || 0) : 0,
                      vat_category:
                        Number(contract.vatRatePercent || 0) === 0
                          ? "NON_VAT"
                          : Number(contract.vatRatePercent) === 8
                            ? "VAT_8"
                            : "VAT_10",
                      timeline_impact_days: crType === "UPSELL" ? 5 : 0,
                    },
                  })
                  invalidateCurrentContract()
                  toast.success(`Đã ghi nhận ${crType === "FREE_SUPPORT" ? "Hỗ trợ 0đ" : "Phụ lục Upsell"} cho ${activeScope.code}!`)
                  setCrTitle("")
                  setAddCrMode(false)
                } catch (err) {
                  const axiosErr = err as {
                    response?: { data?: { errors?: Array<{ message?: string }> } }
                  }
                  toast.error(
                    axiosErr?.response?.data?.errors?.[0]?.message ||
                    "Không thể ghi nhận phát sinh"
                  )
                }
              }

              const handleApproveChangeRequest = async (cr: ChangeRequestItem) => {
                if (!canApproveChangeRequest) {
                  toast.error("Chỉ AM / BOD / Admin được duyệt phụ lục phát sinh")
                  return
                }
                if (!isApiContract || !isUuidString(cr.id)) return
                const effectiveAllocMd = Math.max(
                  0.5,
                  Number(cr.amAllocatedToPmMandays || cr.pmEstimatedMandays || 1)
                )
                const effectiveQuotedPrice =
                  Number(cr.quotedPriceVnd || 0) > 0
                    ? Number(Number(cr.quotedPriceVnd).toFixed(2))
                    : Number(
                        (
                          effectiveAllocMd *
                          Math.max(0.01, getEffectiveMandayRate(contract))
                        ).toFixed(2)
                      )

                setApprovingCrId(cr.id)
                try {
                  await resolveCrMutation.mutateAsync({
                    id: cr.id,
                    data: {
                      status: "APPROVED_UPSELL",
                      am_allocated_to_pm_mandays: effectiveAllocMd,
                      quoted_price_vnd: effectiveQuotedPrice,
                    },
                  })
                  invalidateCurrentContract()
                  toast.success(`Đã duyệt phụ lục ${cr.code} và cộng Trần ngày vào Mốc!`)
                } catch (err) {
                  const axiosErr = err as {
                    response?: { data?: { errors?: Array<{ message?: string }> } }
                  }
                  toast.error(
                    axiosErr?.response?.data?.errors?.[0]?.message ||
                    "Không thể duyệt phụ lục phát sinh"
                  )
                } finally {
                  setApprovingCrId(null)
                }
              }

              const handleStartEditCrQuote = (cr: ChangeRequestItem) => {
                setRejectingCrId(null)
                setRejectCrReason("")
                setEditingCrId(cr.id)
                setEditCrEstMd(String(cr.pmEstimatedMandays || 0))
                setEditCrAllocMd(String(cr.amAllocatedToPmMandays || cr.pmEstimatedMandays || 0))
                setEditCrQuoteVnd(String(cr.quotedPriceVnd || 0))
                setEditCrNote(cr.amNegotiationNote || "")
              }

              const handleSaveCrQuote = async (cr: ChangeRequestItem) => {
                if (!canApproveChangeRequest) {
                  toast.error("Chỉ AM / BOD / Admin được sửa báo giá phát sinh")
                  return
                }
                if (!isApiContract || !isUuidString(cr.id)) return
                const estVal = Math.max(0.5, Number(editCrEstMd) || 0)
                const allocVal = Math.max(0.5, Number(editCrAllocMd) || estVal)
                const quoteVal = Math.max(0, Number(Number(editCrQuoteVnd || 0).toFixed(2)))
                if (cr.crType === "UPSELL" && quoteVal <= 0) {
                  toast.error("Giá báo khách (VNĐ) cho phụ lục thu phí phải lớn hơn 0")
                  return
                }

                setMutatingCrId(cr.id)
                try {
                  await resolveCrMutation.mutateAsync({
                    id: cr.id,
                    data: {
                      status: "AM_QUOTING",
                      pm_estimated_mandays: estVal,
                      am_allocated_to_pm_mandays: allocVal,
                      quoted_price_vnd: quoteVal,
                      am_negotiation_note: editCrNote.trim(),
                    },
                  })
                  invalidateCurrentContract()
                  setEditingCrId(null)
                  toast.success(`Đã cập nhật báo giá cho ${cr.code}!`)
                } catch (err) {
                  const axiosErr = err as {
                    response?: { data?: { errors?: Array<{ message?: string }> } }
                  }
                  toast.error(
                    axiosErr?.response?.data?.errors?.[0]?.message ||
                    "Không thể cập nhật báo giá phát sinh"
                  )
                } finally {
                  setMutatingCrId(null)
                }
              }

              const handleRejectChangeRequest = async (cr: ChangeRequestItem) => {
                if (!canApproveChangeRequest) {
                  toast.error("Chỉ AM / BOD / Admin được từ chối yêu cầu phát sinh")
                  return
                }
                if (!isApiContract || !isUuidString(cr.id)) return
                if (!rejectCrReason.trim()) {
                  toast.error("Vui lòng nhập lý do từ chối yêu cầu phát sinh")
                  return
                }

                setMutatingCrId(cr.id)
                try {
                  await resolveCrMutation.mutateAsync({
                    id: cr.id,
                    data: {
                      status: "REJECTED",
                      am_negotiation_note: rejectCrReason.trim(),
                    },
                  })
                  invalidateCurrentContract()
                  setRejectingCrId(null)
                  setRejectCrReason("")
                  toast.warning(`Đã từ chối yêu cầu phát sinh ${cr.code}`)
                } catch (err) {
                  const axiosErr = err as {
                    response?: { data?: { errors?: Array<{ message?: string }> } }
                  }
                  toast.error(
                    axiosErr?.response?.data?.errors?.[0]?.message ||
                    "Không thể từ chối yêu cầu phát sinh"
                  )
                } finally {
                  setMutatingCrId(null)
                }
              }

              const handlePersistKickoffPatch = async (
                checklistPatch: Partial<PreKickoffChecklist>,
                extra?: {
                  drive_permissions_verified?: boolean
                  bod_allow_kickoff_without_advance?: boolean
                }
              ) => {
                if (!isApiContract) return
                const mergedChecklist = {
                  ...kickoffEval.checklist,
                  ...checklistPatch,
                }

                try {
                  const res = await updateContractMutation.mutateAsync({
                    id: contract.id,
                    data: {
                      kickoff_checklist: mergedChecklist,
                      ...(extra?.drive_permissions_verified !== undefined
                        ? { drive_permissions_verified: extra.drive_permissions_verified }
                        : {}),
                      ...(extra?.bod_allow_kickoff_without_advance !== undefined
                        ? {
                          bod_allow_kickoff_without_advance:
                            extra.bod_allow_kickoff_without_advance,
                        }
                        : {}),
                    },
                  })
                  invalidateCurrentContract()
                  const updatedPhase = (
                    res as { data?: { phase?: string } } | undefined
                  )?.data?.phase
                  if (updatedPhase === "IN_PROJECT" && contract.phase === "PRE_PROJECT") {
                    toast.success(
                      "Đã đạt đủ điều kiện Pre-Project — Hệ thống tự động chuyển dự án sang Đang triển khai (IN_PROJECT)!"
                    )
                    setKickoffDrawerOpen(false)
                  } else if (extra?.bod_allow_kickoff_without_advance) {
                    toast.success("Ban Giám Đốc đã duyệt ngoại lệ khởi động dự án!")
                  } else {
                    toast.success("Đã cập nhật Hồ sơ khởi động dự án!")
                  }
                } catch (err) {
                  const axiosErr = err as {
                    response?: { data?: { errors?: Array<{ message?: string }> } }
                  }
                  toast.error(
                    axiosErr?.response?.data?.errors?.[0]?.message ||
                    "Không thể cập nhật Hồ sơ khởi động"
                  )
                }
              }

              // Đếm tiến độ Checklist Kick-off & Handover để hiện trên nút Header
              const kickoffReadyCount = kickoffEval.completedCount

              const handoverReadyCount = [
                contract.handover.sourceCodeDelivered,
                contract.handover.userGuideAndVideoDelivered,
                contract.handover.signedAcceptanceScanUploaded,
              ].filter(Boolean).length

              const paidInstallmentCount = contract.installments.filter(
                (i) => i.paymentStatus === "PAID"
              ).length

              if (isApiContract && apiContractDetailQuery.isLoading) {
                return (
                  <div className="flex-1 flex items-center justify-center p-12 text-sm text-slate-500">
                    Đang tải chi tiết Dự án từ máy chủ...
                  </div>
                )
              }

              if (!resolvedRealContract) {
                return (
                  <div className="flex-1 flex items-center justify-center p-10">
                    <div className="max-w-md w-full rounded-xl border border-slate-200 bg-white p-6 text-center space-y-3">
                      <div className="text-base font-semibold text-slate-900">
                        Không tìm thấy Dự án
                      </div>
                      <p className="text-sm text-slate-500">
                        Mã dự án &ldquo;{effectiveId || "—"}&rdquo; không tồn tại trên hệ thống hoặc đã bị xóa.
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setActiveScreen("contracts")}
                      >
                        Quay lại Danh sách Dự án
                      </Button>
                    </div>
                  </div>
                )
              }

              return (
                <div className="flex flex-col min-h-full bg-slate-50">
                  {/* 1. CLEAN 1-LINE PROJECT HEADER (Productive.io Pure) */}
                  <div className="bg-white border-b border-slate-200 px-6 lg:px-8 py-3.5">
                    <div className="w-full flex flex-wrap items-center justify-between gap-4">
                      {/* Left: Back + Project Switcher + Code + Client */}
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setActiveScreen("contracts")}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                        >
                          <IconArrowLeft className="size-4" />
                          Danh sách Dự án
                        </button>

                        <Select
                          value={contract.id}
                          onValueChange={(val) => openContractDetail(val)}
                        >
                          <SelectTrigger className="h-9 w-[300px] text-sm font-semibold text-slate-900 border-slate-200 bg-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {contracts.map((c) => (
                              <SelectItem key={c.id} value={c.id} className="text-sm">
                                {c.contractCode} — {c.projectName}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>

                        <span className="rounded-md bg-slate-100 px-2.5 py-1 font-mono text-xs font-medium text-slate-700">
                          {contract.contractCode}
                        </span>

                        <span className="text-sm text-slate-500 hidden lg:inline">
                          {contract.customerName}
                        </span>

                        <button
                          type="button"
                          onClick={() => setTagModalOpen(true)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <IconTag className="size-3.5" />
                          Nhãn ({(contract.amCustomTags || []).length})
                        </button>

                        {canApproveChangeRequest && contract.phase !== "CLOSED" && (
                          <button
                            type="button"
                            onClick={handleOpenEditProject}
                            title="Sửa Tên HĐ, PM tổng, Hạn kết thúc và Link Google Drive"
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                          >
                            <IconEdit className="size-3.5" />
                            <span>Sửa dự án</span>
                          </button>
                        )}
                      </div>

                      {/* Right: Drawer Triggers & Primary Action */}
                      <div className="flex flex-wrap items-center gap-2.5">
                        {/* Button 1: Checklist Kick-off Drawer */}
                        <button
                          type="button"
                          onClick={() => setKickoffDrawerOpen(true)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors",
                            kickoffReadyCount === 4
                              ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                              : "border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100/70"
                          )}
                        >
                          <IconChecklist className="size-4" />
                          <span>Hồ sơ khởi động ({kickoffReadyCount}/4)</span>
                        </button>

                        {contract.phase === "PRE_PROJECT" && (
                          <Button
                            size="sm"
                            disabled={
                              !metrics.canKickoffToInProject || kickoffMutation.isPending
                            }
                            onClick={async () => {
                              try {
                                await kickoffMutation.mutateAsync({ id: contract.id })
                                invalidateCurrentContract()
                                toast.success(
                                  "Đã Start Dự Án (Kick-off) chuyển sang giai đoạn In-Project!"
                                )
                              } catch (err) {
                                const axiosErr = err as {
                                  response?: {
                                    data?: { errors?: Array<{ message?: string }> }
                                  }
                                }
                                toast.error(
                                  axiosErr?.response?.data?.errors?.[0]?.message ||
                                  "Chưa đủ điều kiện Start Dự Án"
                                )
                              }
                            }}
                            className="h-8 gap-1.5 text-xs"
                          >
                            {metrics.canKickoffToInProject ? (
                              <>
                                <IconPlayerPlay className="size-3.5" />
                                <span>Start Dự Án</span>
                              </>
                            ) : (
                              <>
                                <IconLock className="size-3.5" />
                                <span>Chờ đủ Kick-off & Đợt 1</span>
                              </>
                            )}
                          </Button>
                        )}

                        {/* Button 2: Checklist Handover & Close Project Drawer */}
                        <button
                          type="button"
                          onClick={() => setHandoverDrawerOpen(true)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors",
                            contract.phase === "CLOSED"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          )}
                        >
                          {contract.phase === "CLOSED" ? (
                            <IconLock className="size-4 text-emerald-600" />
                          ) : (
                            <IconLockOpen className="size-4 text-slate-500" />
                          )}
                          <span>Bàn giao & Đóng DA ({handoverReadyCount}/3)</span>
                        </button>

                        {/* Primary Button: + Thêm Mốc bàn giao */}
                        {contract.phase !== "CLOSED" && (
                          <Button
                            onClick={() => setAddScopeOpen(true)}
                            className="h-9 px-3.5 text-sm font-medium bg-slate-900 hover:bg-slate-800 text-white gap-1.5 rounded-lg"
                          >
                            <IconPlus className="size-4" />
                            Thêm Mốc
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 1B. THANH 4 TAB RÕ RÀNG DƯỚI TIÊU ĐỀ DỰ ÁN */}
                  <div className="bg-white border-b border-slate-200 px-6 lg:px-8">
                    <div className="flex items-center gap-1 overflow-x-auto">
                      {[
                        {
                          id: "milestones" as const,
                          label: "Mốc bàn giao & 4 chỉ số",
                          badge: `${metrics.acceptedScopeCount}/${metrics.totalScopeCount}`,
                          badgeTone: "neutral" as const,
                          show: true,
                        },
                        {
                          id: "crs" as const,
                          label: "Phát sinh CR & Hỗ trợ 0đ",
                          badge:
                            pendingCrCount > 0
                              ? `${pendingCrCount} chờ duyệt`
                              : `${contract.changeRequests.length}`,
                          badgeTone:
                            pendingCrCount > 0 ? ("amber" as const) : ("neutral" as const),
                          show: true,
                        },
                        {
                          id: "billing" as const,
                          label: "Lộ trình Thanh toán & VAT",
                          badge: `${paidInstallmentCount}/${contract.installments.length}`,
                          badgeTone: "neutral" as const,
                          show: !isPmRole,
                        },
                        {
                          id: "docs" as const,
                          label: "Hồ sơ, File HĐ/SRS & Lịch sử",
                          badge: `${(contract.documents || []).length} file`,
                          badgeTone: "neutral" as const,
                          show: true,
                        },
                        {
                          id: "setup" as const,
                          label: "Thông tin khởi tạo dự án",
                          badge: `${kickoffReadyCount}/4`,
                          badgeTone:
                            kickoffReadyCount < 4
                              ? ("amber" as const)
                              : ("neutral" as const),
                          show: true,
                        },
                      ]
                        .filter((t) => t.show)
                        .map((tab) => {
                          const isActive = activeTab === tab.id
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setActiveTab(tab.id)}
                              className={cn(
                                "relative inline-flex items-center gap-2 px-4 py-3 text-sm whitespace-nowrap transition-colors",
                                isActive
                                  ? "font-semibold text-[#0f234a]"
                                  : "font-medium text-slate-600 hover:text-slate-900"
                              )}
                            >
                              <span>{tab.label}</span>
                              <span
                                className={cn(
                                  "rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                                  tab.badgeTone === "amber"
                                    ? "bg-amber-100 text-amber-800"
                                    : isActive
                                      ? "bg-[#0f234a]/10 text-[#0f234a]"
                                      : "bg-slate-100 text-slate-600"
                                )}
                              >
                                {tab.badge}
                              </span>
                              {isActive && (
                                <span className="absolute bottom-0 inset-x-0 h-[2.5px] rounded-t bg-[#0f234a]" />
                              )}
                            </button>
                          )
                        })}
                    </div>
                  </div>

                  {/* 2. MAIN WORKSPACE CANVAS: 4 TABS */}
                  <div className="flex-1 px-6 lg:px-8 py-6 w-full space-y-5">
                    {activeTab === "milestones" && (
                      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                        {/* Card Header with Highlighted Section Title Bar */}
                        <div className="px-5 py-3.5 border-b border-[#0f234a] bg-gradient-to-r from-[#0f234a] via-[#163468] to-[#1d427d] text-white flex flex-wrap items-center justify-between gap-4">
                          <div>
                            <div className="flex items-center gap-2.5">
                              <h2 className="text-base font-semibold text-white">
                                Bảng Cân Đối 4 Chỉ Số Theo Từng Mốc Bàn Giao
                              </h2>
                              <span className="rounded-md bg-white/15 border border-white/25 px-2.5 py-0.5 text-xs font-semibold text-white">
                                {metrics.acceptedScopeCount}/{metrics.totalScopeCount} Mốc hoàn thành
                              </span>
                            </div>
                            <p className="text-xs text-blue-100/90 mt-1">
                              Bấm vào bất kỳ dòng Mốc bàn giao (M1, M2, M3...) nào để mở khay Cập nhật ngày công, Hoàn thành Mốc hoặc ghi nhận Phát sinh (Tính phí / Hỗ trợ 0đ ≤ 1 ngày).
                            </p>
                          </div>

                          {/* Clean High-Contrast Summary Strip */}
                          <div className="flex flex-wrap items-center gap-5 text-sm">
                            <div className="text-blue-100">
                              PM tổng:{" "}
                              <strong className="font-semibold text-white">
                                {contract.pmOwner.split("(")[0].trim()}
                              </strong>
                            </div>

                            {roleView !== "PM" && (
                              <div className="text-blue-100">
                                Dôi dư ngày công:{" "}
                                <strong
                                  className={cn(
                                    "font-semibold tabular-nums",
                                    metrics.surplusMandays < 0
                                      ? "text-red-300"
                                      : "text-emerald-300"
                                  )}
                                >
                                  {metrics.surplusMandays > 0
                                    ? `Dư +${metrics.surplusMandays} ngày`
                                    : metrics.surplusMandays < 0
                                      ? `Vượt ${Math.abs(metrics.surplusMandays)} ngày`
                                      : "0 ngày"}
                                </strong>
                              </div>
                            )}

                            <div className="text-blue-100">
                              Hỗ trợ 0đ (1:1 • Cột riêng):{" "}
                              <strong className="font-semibold text-white tabular-nums">
                                {metrics.totalFreeSupportRealMd} ngày ({metrics.totalFreeSupportCount} lần)
                              </strong>
                            </div>
                          </div>
                        </div>

                        {/* Clean 14px Monochrome Table */}
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="border-b border-slate-200 text-[13px] font-medium text-slate-500">
                                <th className="py-3 pl-5 pr-3 font-medium">Trạng thái</th>
                                <th className="py-3 px-3 font-medium">Mã</th>
                                <th className="py-3 px-3 font-medium">Tên Mốc bàn giao</th>
                                <th className="py-3 px-3 font-medium">Người phụ trách</th>
                                <th className="py-3 px-3 font-medium">Thời hạn (Từ → Đến)</th>
                                <th className="py-3 px-3 text-right font-medium">
                                  Tiến độ Ngày công (Thực tiêu / Trần)
                                </th>
                                <th className="py-3 px-3 text-right font-medium">
                                  Hỗ trợ 0đ (1:1)
                                </th>
                                <th className="py-3 px-3 text-right font-medium">
                                  Dôi dư / Vượt trần
                                </th>
                                <th className="py-3 pl-3 pr-5 text-right font-medium sticky right-0 bg-white shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.12)]">
                                  Thao tác nhanh
                                </th>
                              </tr>
                            </thead>

                            <tbody className="divide-y divide-slate-100 text-sm">
                              {contract.scopeItems.map((scopeItem, idx) => {
                                const four =
                                  metrics.milestoneMetricsById[scopeItem.id] ||
                                  getMilestoneFourMetrics(scopeItem, contract)
                                const picName = scopeItem.ownerPic || contract.pmOwner

                                const isFinished = four.isFinished
                                const isInProgress =
                                  !isFinished &&
                                  (scopeItem.status === "IN_PROGRESS" ||
                                    four.realMandays > 0)

                                const remainingMd =
                                  roleView === "PM"
                                    ? four.balanceVsTargetMandays
                                    : four.balanceVsLimitMandays
                                const burnPct =
                                  roleView === "PM"
                                    ? Math.round(
                                      (four.realMandays / Math.max(1, four.targetMandays)) *
                                      100
                                    )
                                    : Math.round(
                                      (four.realMandays / Math.max(1, four.limitMandays)) *
                                      100
                                    )
                                const isOver = remainingMd < 0

                                const scopeCrs = contract.changeRequests.filter(
                                  (cr) => cr.milestoneId === scopeItem.id
                                )

                                return (
                                  <tr
                                    key={scopeItem.id}
                                    onClick={() => handleOpenScopeDrawer(scopeItem)}
                                    className="hover:bg-slate-50/90 cursor-pointer transition-colors group whitespace-nowrap"
                                  >
                                    {/* 1. Status Pill */}
                                    <td className="py-3.5 pl-5 pr-3">
                                      {isFinished ? (
                                        <span className="inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/70">
                                          <IconCheck className="size-3.5" />
                                          Hoàn thành
                                        </span>
                                      ) : isOver ? (
                                        <span className="inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-medium bg-red-50 text-red-700 border border-red-200/70">
                                          Vượt trần
                                        </span>
                                      ) : isInProgress ? (
                                        <span className="inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-medium bg-slate-100 text-slate-800">
                                          Đang làm
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-medium bg-slate-100 text-slate-500">
                                          Chưa bắt đầu
                                        </span>
                                      )}
                                    </td>

                                    {/* 2. Mã Mốc (M1, M2, M3...) */}
                                    <td className="py-3.5 px-3 font-mono text-xs font-semibold text-slate-600">
                                      {scopeItem.code || `M${idx + 1}`}
                                    </td>

                                    {/* 3. Tên Mốc bàn giao */}
                                    <td className="py-3.5 px-3 max-w-[260px]">
                                      <div className="flex items-center gap-2 max-w-full">
                                        <span
                                          className="font-semibold text-slate-900 group-hover:underline truncate"
                                          title={scopeItem.title}
                                        >
                                          {scopeItem.title}
                                        </span>
                                        {scopeCrs.length > 0 && (
                                          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600 shrink-0">
                                            +{scopeCrs.length} Phát sinh
                                          </span>
                                        )}
                                      </div>
                                    </td>

                                    {/* 4. Người phụ trách */}
                                    <td className="py-3.5 px-3 max-w-[165px]">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <PersonAvatar name={picName} />
                                        <span
                                          className="text-slate-700 truncate"
                                          title={picName}
                                        >
                                          {picName.split("(")[0].trim()}
                                        </span>
                                      </div>
                                    </td>

                                    {/* 5. Thời hạn Mốc (Từ ngày → Đến ngày) */}
                                    <td className="py-3.5 px-3 tabular-nums whitespace-nowrap text-slate-600">
                                      {scopeItem.startDate && scopeItem.dueDate ? (
                                        <span className="text-xs">
                                          {formatDateVi(scopeItem.startDate)} →{" "}
                                          <strong className="font-medium text-slate-800">
                                            {formatDateVi(scopeItem.dueDate)}
                                          </strong>
                                        </span>
                                      ) : scopeItem.startDate ? (
                                        <span className="text-xs">
                                          Từ {formatDateVi(scopeItem.startDate)}
                                        </span>
                                      ) : (
                                        formatDateVi(scopeItem.dueDate)
                                      )}
                                    </td>

                                    {/* 6. Tiến độ Ngày công (Thực tiêu / Trần) */}
                                    <td className="py-3.5 px-3 text-right">
                                      <div className="inline-flex flex-col items-end gap-1">
                                        <div className="flex items-center justify-end gap-2.5 tabular-nums">
                                          <span
                                            className={cn(
                                              "font-semibold",
                                              four.isOverLimit
                                                ? "text-red-600"
                                                : "text-slate-900"
                                            )}
                                          >
                                            {four.realMandays}
                                            <span className="text-slate-500 font-normal">
                                              {" "}
                                              /{" "}
                                              {roleView === "PM"
                                                ? `${four.targetMandays} ngày`
                                                : `${four.limitMandays} ngày`}
                                            </span>
                                          </span>
                                          <MandayBulletBar
                                            realMd={four.realMandays}
                                            targetMd={four.targetMandays}
                                            limitMd={four.limitMandays}
                                          />
                                          <span
                                            className={cn(
                                              "w-9 text-right text-xs tabular-nums",
                                              isOver
                                                ? "text-red-600 font-semibold"
                                                : "text-slate-600"
                                            )}
                                          >
                                            {burnPct}%
                                          </span>
                                        </div>
                                        <span className="text-[11px] text-slate-500 tabular-nums">
                                          Giao PM: {four.targetMandays}d • Ước tính:{" "}
                                          {four.estimateMandays}d
                                        </span>
                                      </div>
                                    </td>

                                    {/* 6b. Cột riêng: Hỗ trợ 0đ (1:1, tối đa 1 MD Dev/mốc) */}
                                    <td className="py-3.5 px-3 text-right tabular-nums">
                                      {four.supportMandays > 0 ? (
                                        <span
                                          className={cn(
                                            "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium border",
                                            four.supportMandays >=
                                              FREE_SUPPORT_MAX_MD_PER_MILESTONE
                                              ? "bg-amber-50 text-amber-800 border-amber-200"
                                              : "bg-blue-50 text-blue-700 border-blue-200"
                                          )}
                                        >
                                          {four.supportMandays} / {FREE_SUPPORT_MAX_MD_PER_MILESTONE}d
                                        </span>
                                      ) : (
                                        <span className="text-xs text-slate-400">0 / {FREE_SUPPORT_MAX_MD_PER_MILESTONE}d</span>
                                      )}
                                    </td>

                                    {/* 7. Số dư Quỹ */}
                                    <td className="py-3.5 px-3 text-right tabular-nums">
                                      <span
                                        className={cn(
                                          "inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-semibold",
                                          isOver
                                            ? "bg-red-50 text-red-700 border border-red-200/80"
                                            : "bg-emerald-50/70 text-emerald-800 border border-emerald-200/70"
                                        )}
                                      >
                                        {remainingMd > 0
                                          ? `Dư +${remainingMd} ngày`
                                          : remainingMd < 0
                                            ? `Vượt ${Math.abs(remainingMd)} ngày`
                                            : "0 ngày"}
                                      </span>
                                    </td>

                                    {/* 8. Nút + Log MD 1-click ngay trên dòng Mốc */}
                                    <td
                                      className="py-3.5 pl-3 pr-5 text-right sticky right-0 bg-white group-hover:bg-slate-50/90 shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.12)]"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      {!isFinished &&
                                        contract.phase !== "PRE_PROJECT" &&
                                        contract.phase !== "CLOSED" ? (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setQuickLogScopeId(scopeItem.id)
                                            setQuickLogDeltaMd("1")
                                            setQuickLogDate(
                                              new Date().toISOString().slice(0, 10)
                                            )
                                            setQuickLogNote("")
                                          }}
                                          className="inline-flex items-center gap-1 rounded-md bg-[#0f234a] hover:bg-[#163468] text-white px-2.5 py-1 text-xs font-semibold transition-colors shadow-2xs"
                                          title={`Cập nhật nhanh ngày công cho ${scopeItem.code}`}
                                        >
                                          <IconPlus className="size-3.5" />
                                          <span>Log MD</span>
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => handleOpenScopeDrawer(scopeItem)}
                                          className="inline-flex items-center rounded-md border border-slate-200 bg-white hover:bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600"
                                        >
                                          Chi tiết
                                        </button>
                                      )}
                                    </td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* ================================================================= */}
                    {/* TAB 2: TỔNG HỢP PHÁT SINH CR & HỖ TRỢ 0Đ CỦA TOÀN DỰ ÁN          */}
                    {/* ================================================================= */}
                    {activeTab === "crs" && (() => {
                      const scopeById = new Map(contract.scopeItems.map((s) => [s.id, s]))
                      const filteredCrs = contract.changeRequests.filter((cr) => {
                        if (crTabFilter === "PENDING") {
                          return cr.status === "PM_ESTIMATING" || cr.status === "AM_QUOTING"
                        }
                        if (crTabFilter === "FREE_SUPPORT") {
                          return (
                            cr.crType === "FREE_SUPPORT" ||
                            cr.status === "APPROVED_FREE_GOODWILL"
                          )
                        }
                        if (crTabFilter === "UPSELL") {
                          return cr.crType === "UPSELL" && cr.status !== "REJECTED"
                        }
                        if (crTabFilter === "REJECTED") {
                          return cr.status === "REJECTED"
                        }
                        return true
                      })

                      return (
                        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                          <div className="px-5 py-3.5 border-b border-[#0f234a] bg-gradient-to-r from-[#0f234a] via-[#163468] to-[#1d427d] text-white flex flex-wrap items-center justify-between gap-4">
                            <div>
                              <div className="flex items-center gap-2.5">
                                <IconSparkles className="size-4 text-blue-200" />
                                <h2 className="text-base font-semibold text-white">
                                  Tổng hợp Phát sinh CR &amp; Hỗ trợ 0đ của cả Dự án
                                </h2>
                                <span className="rounded-md bg-white/15 border border-white/25 px-2.5 py-0.5 text-xs font-semibold text-white">
                                  {contract.changeRequests.length} yêu cầu
                                </span>
                              </div>
                              <p className="text-xs text-blue-100/90 mt-1">
                                Duyệt phụ lục, sửa báo giá hoặc từ chối (kèm lý do) tập trung tại một chỗ — không cần bấm mở từng Mốc.
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={handleCopyContractGoodwillEvidence}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-white/30 bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                              >
                                <IconCopy className="size-3.5" />
                                <span>Sao chép bằng chứng 0đ</span>
                              </button>

                              {contract.phase !== "PRE_PROJECT" &&
                                contract.phase !== "CLOSED" && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (!tabCrScopeId && contract.scopeItems[0]?.id) {
                                        setTabCrScopeId(contract.scopeItems[0].id)
                                      }
                                      setTabAddCrOpen((prev) => !prev)
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-white hover:bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#0f234a] transition-colors shadow-2xs"
                                  >
                                    <IconPlus className="size-3.5" />
                                    <span>Ghi nhận Phát sinh / Hỗ trợ 0đ</span>
                                  </button>
                                )}
                            </div>
                          </div>

                          {/* Bộ lọc trạng thái CR */}
                          <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {[
                                { id: "ALL" as const, label: `Tất cả (${contract.changeRequests.length})` },
                                { id: "PENDING" as const, label: `Chờ duyệt (${pendingCrCount})` },
                                {
                                  id: "FREE_SUPPORT" as const,
                                  label: `Hỗ trợ 0đ (${metrics.totalFreeSupportCount})`,
                                },
                                { id: "UPSELL" as const, label: "Phụ lục thu phí" },
                                {
                                  id: "REJECTED" as const,
                                  label: `Đã từ chối (${contract.changeRequests.filter((c) => c.status === "REJECTED").length})`,
                                },
                              ].map((f) => (
                                <button
                                  key={f.id}
                                  type="button"
                                  onClick={() => setCrTabFilter(f.id)}
                                  className={cn(
                                    "rounded-md px-3 py-1 text-xs font-medium border transition-colors",
                                    crTabFilter === f.id
                                      ? "bg-[#0f234a] text-white border-[#0f234a]"
                                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                                  )}
                                >
                                  {f.label}
                                </button>
                              ))}
                            </div>

                            <div className="text-xs text-slate-600 tabular-nums">
                              Tổng Hỗ trợ 0đ: <strong className="text-slate-900">{metrics.totalFreeSupportRealMd} ngày</strong>
                              {!isPmRole && (
                                <>
                                  {" "}• Giá trị Upsell đã duyệt:{" "}
                                  <strong className="text-emerald-700">
                                    {formatMoney(contract.approvedUpsellValue)}
                                  </strong>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Form ghi nhận nhanh Phát sinh / Hỗ trợ 0đ từ Tab 2 */}
                          {tabAddCrOpen && (
                            <div className="p-5 border-b border-slate-200 bg-blue-50/30 space-y-3">
                              <div className="flex items-center justify-between">
                                <div className="text-sm font-bold text-slate-900">
                                  Ghi nhận Phát sinh mới cho Dự án {contract.contractCode}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setTabAddCrOpen(false)}
                                  className="text-xs text-slate-500 hover:text-slate-800"
                                >
                                  Đóng
                                </button>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                                <div>
                                  <Label className="text-xs text-slate-700">Mốc bàn giao áp dụng *</Label>
                                  <Select value={tabCrScopeId} onValueChange={setTabCrScopeId}>
                                    <SelectTrigger className="h-9 text-xs bg-white mt-1">
                                      <SelectValue placeholder="Chọn mốc bàn giao" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {contract.scopeItems.map((s) => (
                                        <SelectItem key={s.id} value={s.id} className="text-xs">
                                          {s.code} — {s.title}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                                <div>
                                  <Label className="text-xs text-slate-700">Loại phát sinh</Label>
                                  <div className="flex items-center gap-2 mt-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setTabCrType("FREE_SUPPORT")
                                        setTabCrDevMd("0.5")
                                      }}
                                      className={cn(
                                        "flex-1 h-9 rounded-md text-xs font-semibold border transition-colors",
                                        tabCrType === "FREE_SUPPORT"
                                          ? "bg-[#0f234a] text-white border-[#0f234a]"
                                          : "bg-white text-slate-700 border-slate-200"
                                      )}
                                    >
                                      Hỗ trợ 0đ (≤ 1d)
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setTabCrType("UPSELL")
                                        setTabCrDevMd("3")
                                        setTabCrTargetMd("3")
                                      }}
                                      className={cn(
                                        "flex-1 h-9 rounded-md text-xs font-semibold border transition-colors",
                                        tabCrType === "UPSELL"
                                          ? "bg-[#0f234a] text-white border-[#0f234a]"
                                          : "bg-white text-slate-700 border-slate-200"
                                      )}
                                    >
                                      Phụ lục thu phí
                                    </button>
                                  </div>
                                </div>
                                <div>
                                  <Label className="text-xs text-slate-700">
                                    Khối lượng (ngày công) *
                                  </Label>
                                  <Input
                                    type="number"
                                    step="0.25"
                                    min={0.25}
                                    value={tabCrDevMd}
                                    onChange={(e) => setTabCrDevMd(e.target.value)}
                                    className="h-9 text-xs bg-white mt-1"
                                  />
                                </div>
                                <div className={tabCrType === "UPSELL" ? "md:col-span-2" : "md:col-span-3"}>
                                  <Label className="text-xs text-slate-700">
                                    Nội dung khách hàng yêu cầu thêm *
                                  </Label>
                                  <Input
                                    value={tabCrTitle}
                                    onChange={(e) => setTabCrTitle(e.target.value)}
                                    placeholder="VD: Thêm màn hình xuất báo cáo theo chi nhánh..."
                                    className="h-9 text-xs bg-white mt-1"
                                  />
                                </div>
                                {tabCrType === "UPSELL" && !isPmRole && (
                                  <div>
                                    <Label className="text-xs text-slate-700">Giá báo khách (VNĐ)</Label>
                                    <Input
                                      type="number"
                                      step={1_000_000}
                                      value={tabCrQuoteVnd}
                                      onChange={(e) => setTabCrQuoteVnd(e.target.value)}
                                      className="h-9 text-xs bg-white mt-1 tabular-nums"
                                    />
                                  </div>
                                )}
                              </div>
                              <div className="flex justify-end gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-8 text-xs"
                                  onClick={() => setTabAddCrOpen(false)}
                                >
                                  Hủy
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={createCrMutation.isPending}
                                  onClick={handleSubmitTabCr}
                                  className="h-8 text-xs bg-[#0f234a] hover:bg-[#163468] text-white"
                                >
                                  Lưu yêu cầu phát sinh
                                </Button>
                              </div>
                            </div>
                          )}

                          {/* Danh sách toàn bộ CR của Dự án */}
                          <div className="p-5">
                            {filteredCrs.length === 0 ? (
                              <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
                                Chưa có yêu cầu Phát sinh hoặc Hỗ trợ 0đ nào trong bộ lọc này.
                              </div>
                            ) : (
                              <div className="space-y-3">
                                {filteredCrs.map((cr) => {
                                  const linkedScope = cr.milestoneId
                                    ? scopeById.get(cr.milestoneId)
                                    : undefined
                                  const isPendingReview =
                                    cr.status === "PM_ESTIMATING" || cr.status === "AM_QUOTING"
                                  const isApproved =
                                    cr.status === "APPROVED_UPSELL" ||
                                    cr.status === "APPROVED_FREE_GOODWILL"
                                  const isEditingThisCr = editingCrId === cr.id
                                  const isRejectingThisCr = rejectingCrId === cr.id
                                  const isBusy =
                                    approvingCrId === cr.id || mutatingCrId === cr.id
                                  const statusLabel =
                                    cr.status === "APPROVED_UPSELL"
                                      ? "Đã duyệt phụ lục"
                                      : cr.status === "APPROVED_FREE_GOODWILL"
                                        ? "Đã duyệt Hỗ trợ 0đ"
                                        : cr.status === "REJECTED"
                                          ? "Đã từ chối"
                                          : cr.status === "AM_QUOTING"
                                            ? "Đang báo giá"
                                            : "Chờ duyệt"

                                  return (
                                    <div
                                      key={cr.id}
                                      className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 space-y-2.5"
                                    >
                                      <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div className="min-w-0 space-y-1">
                                          <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-mono text-xs font-bold text-slate-700">
                                              {cr.code}
                                            </span>
                                            {linkedScope && (
                                              <span className="rounded bg-[#0f234a] px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                                                {linkedScope.code}
                                              </span>
                                            )}
                                            <span
                                              className={cn(
                                                "rounded px-2 py-0.5 text-[11px] font-semibold border",
                                                cr.crType === "FREE_SUPPORT"
                                                  ? "bg-blue-50 text-blue-700 border-blue-200"
                                                  : "bg-purple-50 text-purple-700 border-purple-200"
                                              )}
                                            >
                                              {cr.crType === "FREE_SUPPORT"
                                                ? "Hỗ trợ 0đ (1:1)"
                                                : "Phụ lục thu phí"}
                                            </span>
                                            <span className="text-sm font-semibold text-slate-900">
                                              {cr.title}
                                            </span>
                                          </div>
                                          <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                                            <span>
                                              Ngày yêu cầu: <strong>{formatDateVi(cr.requestedDate)}</strong>
                                            </span>
                                            <span>
                                              Khối lượng: <strong className="tabular-nums">{cr.pmEstimatedMandays} ngày</strong>
                                            </span>
                                            {cr.crType === "UPSELL" && !isPmRole && (
                                              <span>
                                                Báo giá:{" "}
                                                <strong className="tabular-nums text-slate-900">
                                                  {formatMoney(cr.quotedPriceVnd)}
                                                </strong>
                                              </span>
                                            )}
                                            {linkedScope && (
                                              <span className="text-slate-500">
                                                Mốc: {linkedScope.title}
                                              </span>
                                            )}
                                          </div>
                                        </div>

                                        <span
                                          className={cn(
                                            "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold border whitespace-nowrap",
                                            isApproved
                                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                              : cr.status === "REJECTED"
                                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                                : "bg-amber-50 text-amber-800 border-amber-200"
                                          )}
                                        >
                                          {isApproved && <IconCheck className="size-3.5" />}
                                          {cr.status === "REJECTED" && <IconX className="size-3.5" />}
                                          {statusLabel}
                                        </span>
                                      </div>

                                      {cr.amNegotiationNote &&
                                        !isEditingThisCr &&
                                        !isRejectingThisCr && (
                                          <div
                                            className={cn(
                                              "rounded-md border px-3 py-1.5 text-xs",
                                              cr.status === "REJECTED"
                                                ? "border-rose-200 bg-rose-50/70 text-rose-900"
                                                : "border-slate-200 bg-white text-slate-700"
                                            )}
                                          >
                                            <strong className="font-semibold">
                                              {cr.status === "REJECTED"
                                                ? "Lý do từ chối: "
                                                : "Ghi chú thương lượng: "}
                                            </strong>
                                            {cr.amNegotiationNote}
                                          </div>
                                        )}

                                      {isPendingReview &&
                                        canApproveChangeRequest &&
                                        contract.phase !== "CLOSED" &&
                                        !isEditingThisCr &&
                                        !isRejectingThisCr && (
                                          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200/70">
                                            <Button
                                              type="button"
                                              size="sm"
                                              variant="outline"
                                              disabled={isBusy}
                                              className="h-8 px-3 text-xs border-rose-200 text-rose-700 hover:bg-rose-50 gap-1"
                                              onClick={() => {
                                                setEditingCrId(null)
                                                setRejectingCrId(cr.id)
                                                setRejectCrReason("")
                                              }}
                                            >
                                              <IconX className="size-3.5" />
                                              Từ chối
                                            </Button>

                                            <Button
                                              type="button"
                                              size="sm"
                                              variant="outline"
                                              disabled={isBusy}
                                              className="h-8 px-3 text-xs bg-white border-slate-300 text-slate-800 hover:bg-slate-100 gap-1"
                                              onClick={() => handleStartEditCrQuote(cr)}
                                            >
                                              <IconEdit className="size-3.5" />
                                              Sửa báo giá
                                            </Button>

                                            <Button
                                              type="button"
                                              size="sm"
                                              disabled={isBusy}
                                              className="h-8 px-3.5 text-xs bg-[#0f234a] hover:bg-[#163468] text-white"
                                              onClick={() => handleApproveChangeRequest(cr)}
                                            >
                                              {approvingCrId === cr.id
                                                ? "Đang duyệt..."
                                                : "Duyệt phụ lục (+Trần ngày)"}
                                            </Button>
                                          </div>
                                        )}

                                      {isEditingThisCr && (
                                        <div className="rounded-md border border-blue-200 bg-white p-3.5 space-y-2.5">
                                          <div className="text-xs font-semibold text-slate-900">
                                            Cập nhật báo giá &amp; khối lượng — {cr.code}
                                          </div>
                                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                            <div className="space-y-1">
                                              <Label className="text-[11px] text-slate-600">
                                                Khối lượng ước tính (ngày)
                                              </Label>
                                              <Input
                                                type="number"
                                                min={0.5}
                                                step={0.5}
                                                value={editCrEstMd}
                                                onChange={(e) => setEditCrEstMd(e.target.value)}
                                                className="h-8 text-xs tabular-nums"
                                              />
                                            </div>
                                            <div className="space-y-1">
                                              <Label className="text-[11px] text-slate-600">
                                                Target giao PM (ngày)
                                              </Label>
                                              <Input
                                                type="number"
                                                min={0.5}
                                                step={0.5}
                                                value={editCrAllocMd}
                                                onChange={(e) => setEditCrAllocMd(e.target.value)}
                                                className="h-8 text-xs tabular-nums"
                                              />
                                            </div>
                                            <div className="space-y-1">
                                              <Label className="text-[11px] text-slate-600">
                                                Giá báo khách (VNĐ)
                                              </Label>
                                              <Input
                                                type="number"
                                                min={0}
                                                step={1_000_000}
                                                value={editCrQuoteVnd}
                                                onChange={(e) => setEditCrQuoteVnd(e.target.value)}
                                                className="h-8 text-xs tabular-nums"
                                              />
                                              <div className="text-[10px] text-slate-500 tabular-nums">
                                                = {formatMoney(Math.max(0, Number(editCrQuoteVnd) || 0))}
                                              </div>
                                            </div>
                                          </div>
                                          <div className="space-y-1">
                                            <Label className="text-[11px] text-slate-600">
                                              Ghi chú thương lượng
                                            </Label>
                                            <Input
                                              value={editCrNote}
                                              onChange={(e) => setEditCrNote(e.target.value)}
                                              placeholder="VD: Đã chốt lại báo giá với khách..."
                                              className="h-8 text-xs"
                                            />
                                          </div>
                                          <div className="flex justify-end gap-2 pt-1">
                                            <Button
                                              type="button"
                                              size="sm"
                                              variant="outline"
                                              className="h-7 text-xs"
                                              disabled={isBusy}
                                              onClick={() => setEditingCrId(null)}
                                            >
                                              Hủy
                                            </Button>
                                            <Button
                                              type="button"
                                              size="sm"
                                              className="h-7 text-xs bg-[#0f234a] hover:bg-[#163468] text-white"
                                              disabled={isBusy}
                                              onClick={() => handleSaveCrQuote(cr)}
                                            >
                                              {mutatingCrId === cr.id ? "Đang lưu..." : "Lưu báo giá"}
                                            </Button>
                                          </div>
                                        </div>
                                      )}

                                      {isRejectingThisCr && (
                                        <div className="rounded-md border border-rose-200 bg-rose-50/50 p-3.5 space-y-2.5">
                                          <div className="text-xs font-semibold text-rose-900">
                                            Từ chối yêu cầu phát sinh — {cr.code}
                                          </div>
                                          <div className="space-y-1">
                                            <Label className="text-[11px] text-rose-900">
                                              Lý do từ chối *
                                            </Label>
                                            <Input
                                              value={rejectCrReason}
                                              onChange={(e) => setRejectCrReason(e.target.value)}
                                              placeholder="VD: Khách hàng hủy yêu cầu do vượt ngân sách..."
                                              className="h-8 text-xs bg-white"
                                            />
                                          </div>
                                          <div className="flex justify-end gap-2 pt-1">
                                            <Button
                                              type="button"
                                              size="sm"
                                              variant="outline"
                                              className="h-7 text-xs bg-white"
                                              disabled={isBusy}
                                              onClick={() => {
                                                setRejectingCrId(null)
                                                setRejectCrReason("")
                                              }}
                                            >
                                              Hủy
                                            </Button>
                                            <Button
                                              type="button"
                                              size="sm"
                                              className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white"
                                              disabled={isBusy}
                                              onClick={() => handleRejectChangeRequest(cr)}
                                            >
                                              {mutatingCrId === cr.id
                                                ? "Đang từ chối..."
                                                : "Xác nhận Từ chối"}
                                            </Button>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  )
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })()}

                    {/* ================================================================= */}
                    {/* TAB 3: LỘ TRÌNH THANH TOÁN & VAT CỦA RIÊNG DỰ ÁN                  */}
                    {/* ================================================================= */}
                    {activeTab === "billing" && !isPmRole && (() => {
                      const collectedAmount = metrics.totalPaidAmount
                      const todayStr = getTodayLocalDateStr()
                      const finishedScopeIdSet = new Set(
                        contract.scopeItems
                          .filter((s) => s.isAccepted || s.status === "COMPLETED")
                          .map((s) => s.id)
                      )
                      return (
                        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                          <div className="px-5 py-3.5 border-b border-[#0f234a] bg-gradient-to-r from-[#0f234a] via-[#163468] to-[#1d427d] text-white flex flex-wrap items-center justify-between gap-4">
                            <div>
                              <div className="flex items-center gap-2.5">
                                <IconReceipt className="size-4 text-blue-200" />
                                <h2 className="text-base font-semibold text-white">
                                  Lộ trình Thanh toán &amp; Hóa đơn VAT — {contract.contractCode}
                                </h2>
                                <span className="rounded-md bg-white/15 border border-white/25 px-2.5 py-0.5 text-xs font-semibold text-white">
                                  {paidInstallmentCount}/{contract.installments.length} đợt đã thu
                                </span>
                              </div>
                              <p className="text-xs text-blue-100/90 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span>
                                  Tổng giá trị HĐ (gồm VAT {contract.vatRatePercent ?? 0}%):{" "}
                                  <strong className="text-white tabular-nums">
                                    {formatMoney(metrics.totalContractValue)}
                                  </strong>
                                </span>
                                <span>•</span>
                                <span>
                                  Đã thu:{" "}
                                  <strong className="text-emerald-300 tabular-nums">
                                    {formatMoney(collectedAmount)}
                                  </strong>
                                </span>
                                <span>•</span>
                                <span>
                                  Quá hạn ({metrics.overdueCount}):{" "}
                                  <strong className="text-rose-300 tabular-nums">
                                    {formatMoney(metrics.overdueAmount)}
                                  </strong>
                                </span>
                                <span>•</span>
                                <span>
                                  Cần đòi ({metrics.readyToCollectCount}):{" "}
                                  <strong className="text-amber-300 tabular-nums">
                                    {formatMoney(metrics.readyToCollectAmount)}
                                  </strong>
                                </span>
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={contract.phase === "CLOSED"}
                                onClick={() => {
                                  setVatRateDraft(String(contract.vatRatePercent ?? 0))
                                  setVatModalOpen(true)
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-white/30 bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold text-white transition-colors disabled:opacity-60"
                              >
                                <span>Sửa Thuế VAT: {contract.vatRatePercent ?? 0}%</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setActiveScreen("billing-vat")}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-white hover:bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#0f234a] transition-colors"
                              >
                                <span>Mở sổ Tài chính toàn công ty</span>
                                <IconArrowUpRight className="size-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                              <thead>
                                <tr className="border-b border-slate-200 text-[13px] font-medium text-slate-500">
                                  <th className="py-3 pl-5 pr-3">Đợt thanh toán</th>
                                  <th className="py-3 px-3 text-right">Tỷ lệ</th>
                                  <th className="py-3 px-3 text-right">Giá trị đợt (gồm VAT)</th>
                                  <th className="py-3 px-3">Mốc bàn giao liên kết</th>
                                  <th className="py-3 px-3">Hạn thanh toán</th>
                                  <th className="py-3 px-3">Hóa đơn VAT</th>
                                  <th className="py-3 px-3">Trạng thái thu</th>
                                  <th className="py-3 pl-3 pr-5 text-right sticky right-0 bg-white shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.12)]">
                                    Thao tác
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 text-sm">
                                {contract.installments.length === 0 ? (
                                  <tr>
                                    <td
                                      colSpan={8}
                                      className="py-8 text-center text-slate-500 text-sm"
                                    >
                                      Hợp đồng này chưa có đợt thanh toán nào.
                                    </td>
                                  </tr>
                                ) : (
                                  contract.installments.map((inst) => {
                                    const linkedIds =
                                      inst.linkedMilestoneIds && inst.linkedMilestoneIds.length > 0
                                        ? inst.linkedMilestoneIds
                                        : inst.linkedMilestoneId
                                          ? [inst.linkedMilestoneId]
                                          : []
                                    const allLinkedDone =
                                      linkedIds.length > 0 &&
                                      linkedIds.every((id) => finishedScopeIdSet.has(id))
                                    const collectionStatus = classifyInstallmentCollectionStatus(
                                      inst,
                                      allLinkedDone,
                                      todayStr
                                    )
                                    const isPaid = collectionStatus === "PAID"
                                    const hasFullVat =
                                      inst.vatInvoiceStatus === "ISSUED" &&
                                      Boolean(inst.vatInvoiceNumber?.trim())
                                    const vatHref =
                                      inst.vatInvoiceFileUrl &&
                                      (inst.vatInvoiceFileUrl.startsWith("/") ||
                                        inst.vatInvoiceFileUrl.startsWith("http"))
                                        ? inst.vatInvoiceFileUrl
                                        : null

                                    return (
                                      <tr
                                        key={inst.id}
                                        className="hover:bg-slate-50/80 whitespace-nowrap group"
                                      >
                                        <td className="py-3.5 pl-5 pr-3 font-semibold text-slate-900 max-w-[220px]">
                                          <div className="truncate" title={inst.name}>
                                            {inst.name}
                                          </div>
                                        </td>
                                        <td className="py-3.5 px-3 text-right tabular-nums text-slate-600">
                                          {inst.percentage}%
                                        </td>
                                        <td className="py-3.5 px-3 text-right tabular-nums font-semibold text-slate-900">
                                          {formatMoney(inst.amount)}
                                        </td>
                                        <td className="py-3.5 px-3 text-slate-600 max-w-[210px]">
                                          <div
                                            className="truncate"
                                            title={inst.triggerMilestoneName || "—"}
                                          >
                                            {inst.triggerMilestoneName || "—"}
                                          </div>
                                        </td>
                                        <td className="py-3.5 px-3 tabular-nums text-slate-600">
                                          {formatDateVi(inst.dueDate)}
                                        </td>
                                        <td className="py-3.5 px-3 text-xs">
                                          {hasFullVat ? (
                                            vatHref ? (
                                              <a
                                                href={vatHref}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                                                title="Mở file Hóa đơn VAT đã tải lên"
                                              >
                                                ✓ #{inst.vatInvoiceNumber}
                                              </a>
                                            ) : (
                                              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 border border-emerald-200">
                                                ✓ Đã xuất (#{inst.vatInvoiceNumber})
                                              </span>
                                            )
                                          ) : inst.vatInvoiceStatus === "SENT_TO_ACCOUNTANT" ? (
                                            <span className="inline-flex items-center rounded bg-blue-50 px-2 py-0.5 font-medium text-blue-700 border border-blue-200">
                                              Đã gửi kế toán
                                            </span>
                                          ) : (
                                            <span className="text-slate-400">Chưa xuất VAT</span>
                                          )}
                                        </td>
                                        <td className="py-3.5 px-3">
                                          {collectionStatus === "PAID" ? (
                                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold">
                                              <IconCheck className="size-3.5" />
                                              Đã thu {inst.paidDate ? `(${formatDateVi(inst.paidDate)})` : ""}
                                            </span>
                                          ) : collectionStatus === "OVERDUE" ? (
                                            <span className="inline-flex items-center rounded-md bg-red-50 text-red-700 border border-red-200 px-2.5 py-0.5 text-xs font-semibold">
                                              Quá hạn
                                            </span>
                                          ) : collectionStatus === "READY_TO_COLLECT" ? (
                                            <span className="inline-flex items-center rounded-md bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold">
                                              Cần đòi
                                            </span>
                                          ) : (
                                            <span className="inline-flex items-center rounded-md bg-slate-100 text-slate-600 px-2.5 py-0.5 text-xs font-medium">
                                              Chờ nghiệm thu
                                            </span>
                                          )}
                                        </td>
                                        <td className="py-3.5 pl-3 pr-5 text-right sticky right-0 bg-white group-hover:bg-slate-50/80 shadow-[-6px_0_10px_-6px_rgba(15,23,42,0.12)]">
                                          <div className="inline-flex items-center justify-end gap-1.5">
                                            {contract.phase !== "CLOSED" && (
                                              <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                disabled={!canConfirmBonusPayout}
                                                title={
                                                  canConfirmBonusPayout
                                                    ? "Xuất hoặc cập nhật số Hóa đơn VAT & File PDF"
                                                    : "Chỉ Kế toán / AM / BOD / Admin được xuất VAT"
                                                }
                                                onClick={() =>
                                                  handleOpenInstallmentVatModal(inst)
                                                }
                                                className="h-7 px-2.5 text-xs border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                                              >
                                                {hasFullVat ? "Sửa VAT" : "+ Xuất VAT"}
                                              </Button>
                                            )}
                                            {!isPaid && contract.phase !== "CLOSED" && (
                                              <Button
                                                type="button"
                                                size="sm"
                                                disabled={
                                                  payingInstallmentId === inst.id ||
                                                  payInstallmentMutation.isPending
                                                }
                                                onClick={() =>
                                                  handleMarkInstallmentPaid(inst.id, inst.name)
                                                }
                                                className="h-7 px-2.5 text-xs bg-emerald-700 hover:bg-emerald-800 text-white"
                                              >
                                                {payingInstallmentId === inst.id
                                                  ? "Đang lưu..."
                                                  : "✓ Đã thu"}
                                              </Button>
                                            )}
                                            {contract.phase === "CLOSED" && (
                                              <span className="text-xs text-slate-400">—</span>
                                            )}
                                          </div>
                                        </td>
                                      </tr>
                                    )
                                  })
                                )}
                              </tbody>
                            </table>
                          </div>

                          <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
                            <span>
                              Dôi dư ngày công dự án:{" "}
                              <strong
                                className={cn(
                                  "tabular-nums",
                                  metrics.surplusMandays < 0
                                    ? "text-red-600"
                                    : "text-emerald-700"
                                )}
                              >
                                {metrics.surplusMandays > 0
                                  ? `Dư +${metrics.surplusMandays} ngày`
                                  : metrics.surplusMandays < 0
                                    ? `Vượt ${Math.abs(metrics.surplusMandays)} ngày`
                                    : "0 ngày"}
                              </strong>
                            </span>
                            <span>
                              Hỗ trợ 0đ (1:1 • Tách cột riêng):{" "}
                              <strong className="text-slate-900 tabular-nums">
                                {metrics.totalFreeSupportRealMd} ngày ({metrics.totalFreeSupportCount} lần)
                              </strong>
                            </span>
                          </div>
                        </div>
                      )
                    })()}

                    {/* ================================================================= */}
                    {/* TAB 4: HỒ SƠ, FILE HỢP ĐỒNG / SRS & LỊCH SỬ NGÀY CÔNG             */}
                    {/* ================================================================= */}
                    {activeTab === "docs" && (
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                        {/* Cột trái (7/12): File Hợp đồng / SRS / Drive */}
                        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
                          <div className="px-5 py-3.5 border-b border-[#0f234a] bg-gradient-to-r from-[#0f234a] via-[#163468] to-[#1d427d] text-white flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <IconFileText className="size-4 text-blue-200" />
                                <h2 className="text-base font-semibold text-white">
                                  Hồ sơ &amp; File Hợp đồng / SRS đính kèm
                                </h2>
                                <span className="rounded-md bg-white/15 border border-white/25 px-2 py-0.5 text-xs font-semibold">
                                  {(contract.documents || []).length} tài liệu
                                </span>
                              </div>
                              <p className="text-xs text-blue-100/90 mt-0.5">
                                Xem trực tiếp hoặc tải xuống bản scan Hợp đồng, phụ lục SRS và biên bản nghiệm thu.
                              </p>
                            </div>

                            {contract.googleDriveUrl?.trim() && (
                              <a
                                href={contract.googleDriveUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg bg-white hover:bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#0f234a] transition-colors"
                              >
                                <IconBrandGoogleDrive className="size-4 text-emerald-600" />
                                <span>Mở Google Drive</span>
                                <IconExternalLink className="size-3.5" />
                              </a>
                            )}
                          </div>

                          {/* Thanh upload file mới */}
                          {contract.phase !== "CLOSED" && (
                            <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center gap-2.5">
                              <Select
                                value={docUploadCategory}
                                onValueChange={(v) =>
                                  setDocUploadCategory(v as ProjectDocCategory)
                                }
                              >
                                <SelectTrigger className="h-9 w-[200px] text-xs bg-white">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="CONTRACT_SCAN" className="text-xs">
                                    Bản scan Hợp đồng
                                  </SelectItem>
                                  <SelectItem value="SCOPE_SRS" className="text-xs">
                                    Phụ lục Scope / SRS
                                  </SelectItem>
                                  <SelectItem value="CLIENT_INPUT" className="text-xs">
                                    Tài liệu khách gửi
                                  </SelectItem>
                                  <SelectItem value="OTHER" className="text-xs">
                                    Hồ sơ / Biên bản khác
                                  </SelectItem>
                                </SelectContent>
                              </Select>

                              <input
                                ref={docUploadInputRef}
                                type="file"
                                accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0]
                                  if (f) void handleUploadContractDocument(f)
                                  e.target.value = ""
                                }}
                              />

                              <Button
                                type="button"
                                size="sm"
                                disabled={
                                  uploadScanMutation.isPending ||
                                  addDocumentMutation.isPending
                                }
                                onClick={() => docUploadInputRef.current?.click()}
                                className="h-9 px-3.5 text-xs bg-[#0f234a] hover:bg-[#163468] text-white gap-1.5"
                              >
                                <IconUpload className="size-3.5" />
                                <span>
                                  {uploadScanMutation.isPending ||
                                    addDocumentMutation.isPending
                                    ? "Đang tải lên..."
                                    : "Tải file lên hệ thống"}
                                </span>
                              </Button>
                              <span className="text-[11px] text-slate-500">
                                Hỗ trợ PDF, Ảnh, Word, Excel (tối đa 15MB)
                              </span>
                            </div>
                          )}

                          <div className="p-5">
                            {(contract.documents || []).length === 0 ? (
                              <div className="rounded-lg border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                                Chưa có file đính kèm nào trên hệ thống cho hợp đồng này.
                              </div>
                            ) : (
                              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                                {(contract.documents || []).map((doc) => (
                                  <div
                                    key={doc.id}
                                    className="p-3.5 bg-white hover:bg-slate-50/70 flex items-center justify-between gap-3"
                                  >
                                    <div className="flex items-center gap-3 min-w-0">
                                      <span className="inline-flex size-9 items-center justify-center rounded-lg bg-slate-100 text-[#0f234a] shrink-0">
                                        <IconFileText className="size-5" />
                                      </span>
                                      <div className="min-w-0">
                                        <div
                                          className="text-sm font-semibold text-slate-900 truncate"
                                          title={doc.fileName}
                                        >
                                          {doc.fileName}
                                        </div>
                                        <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 mt-0.5">
                                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                                            {DOC_CATEGORY_LABELS[doc.category] || "Hồ sơ"}
                                          </span>
                                          <span>{doc.fileSize}</span>
                                          <span>• {formatDateVi(doc.uploadedAt)}</span>
                                          <span>• {doc.uploadedBy}</span>
                                        </div>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {doc.url ? (
                                        <a
                                          href={doc.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-[#0f234a]"
                                          title="Xem hoặc tải xuống tài liệu"
                                        >
                                          <IconDownload className="size-3.5" />
                                          <span>Xem / Tải</span>
                                        </a>
                                      ) : (
                                        <span className="text-xs text-slate-400 px-2">
                                          Chưa có file
                                        </span>
                                      )}

                                      {!isPmRole &&
                                        contract.phase !== "CLOSED" &&
                                        isUuidString(doc.id) && (
                                          <button
                                            type="button"
                                            disabled={deleteDocumentMutation.isPending}
                                            onClick={async () => {
                                              try {
                                                await deleteDocumentMutation.mutateAsync({
                                                  id: contract.id,
                                                  docId: doc.id,
                                                })
                                                invalidateCurrentContract()
                                                toast.success(
                                                  `Đã gỡ tài liệu "${doc.fileName}"`
                                                )
                                              } catch {
                                                toast.error("Không thể xóa tài liệu này")
                                              }
                                            }}
                                            className="inline-flex size-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200"
                                            title="Xóa tài liệu"
                                          >
                                            <IconTrash className="size-3.5" />
                                          </button>
                                        )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Cột phải (5/12): Lịch sử cập nhật ngày công toàn Dự án */}
                        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden">
                          <div className="px-5 py-3.5 border-b border-[#0f234a] bg-gradient-to-r from-[#0f234a] via-[#163468] to-[#1d427d] text-white flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <IconHistory className="size-4 text-blue-200" />
                              <h2 className="text-base font-semibold text-white">
                                Lịch sử cập nhật ngày công
                              </h2>
                            </div>
                            <span className="rounded-md bg-white/15 border border-white/25 px-2 py-0.5 text-xs font-semibold tabular-nums">
                              {allProgressLogs.length} lượt
                            </span>
                          </div>

                          <div className="p-4 max-h-[540px] overflow-y-auto space-y-2.5">
                            {allProgressLogs.length === 0 ? (
                              <div className="rounded-lg border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
                                Chưa có nhật ký cập nhật ngày công nào cho dự án này.
                              </div>
                            ) : (
                              allProgressLogs.map((log) => (
                                <div
                                  key={log.id}
                                  className="rounded-lg border border-slate-200 bg-slate-50/40 p-3 flex items-start justify-between gap-3 text-xs"
                                >
                                  <div className="min-w-0 space-y-1">
                                    <div className="flex items-center gap-1.5">
                                      <span className="rounded bg-[#0f234a] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                                        {log.scopeCode}
                                      </span>
                                      <span className="font-semibold text-slate-900 leading-snug">
                                        {log.note || "Cập nhật tiến độ ngày công"}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      {formatDateTimeVi(log.updatedAt)} • Bởi: {log.updatedBy}
                                    </div>
                                  </div>
                                  <span className="rounded bg-white border border-slate-200 px-2 py-1 font-mono text-xs font-bold text-slate-800 whitespace-nowrap shrink-0">
                                    {log.deltaMandays
                                      ? `+${log.deltaMandays} ngày`
                                      : `${log.newActualMandays} ngày`}
                                  </span>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* ================================================================= */}
                    {/* TAB 5: THÔNG TIN KHỞI TẠO DỰ ÁN (TỔNG HỢP BƯỚC 1 • 2 • 3)          */}
                    {/* ================================================================= */}
                    {activeTab === "setup" && (() => {
                      const rawDto = apiContractDetailQuery.data?.data as
                        | {
                            fixed_cost_allocation?: number | null
                            sales_commission_amount?: number | null
                            risk_reserve_percent?: number | null
                            compression_ratio?: number | null
                          }
                        | undefined
                      const hasBodCostStructure =
                        rawDto?.fixed_cost_allocation !== null &&
                        rawDto?.fixed_cost_allocation !== undefined
                      const firstAdvanceInst = contract.installments[0]
                      const phaseBadgeLabel =
                        contract.phase === "PRE_PROJECT"
                          ? "Chuẩn bị (PRE_PROJECT)"
                          : contract.phase === "IN_PROJECT"
                            ? "Đang triển khai (IN_PROJECT)"
                            : contract.phase === "POST_PROJECT"
                              ? "Bàn giao / Nghiệm thu (POST_PROJECT)"
                              : "Đã đóng sổ (CLOSED)"

                      return (
                        <div className="space-y-5">
                          {/* Banner tổng quan & nút sửa nhanh */}
                          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                            <div className="px-5 py-4 border-b border-[#0f234a] bg-gradient-to-r from-[#0f234a] via-[#163468] to-[#1d427d] text-white flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <h2 className="text-base font-semibold text-white">
                                    Thông Tin Khởi Tạo Dự Án (Hồ Sơ Gốc Hợp Đồng)
                                  </h2>
                                  <span className="rounded-full bg-white/15 border border-white/25 px-2.5 py-0.5 text-xs font-semibold text-white">
                                    {phaseBadgeLabel}
                                  </span>
                                </div>
                                <p className="text-xs text-blue-100/90 mt-1">
                                  Toàn bộ thông số đã thiết lập lúc khởi tạo dự án: Hồ sơ &amp; Khách hàng, Cấu hình Tài chính &amp; Credit Y, Checklist Khởi động 4 điều kiện.
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                {roleView !== "PM" && contract.phase !== "CLOSED" && (
                                  <>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={handleOpenEditProject}
                                      className="h-8 text-xs gap-1.5 bg-white text-[#0f234a] border-white/80 hover:bg-blue-50 font-semibold"
                                    >
                                      <IconEdit className="size-3.5" />
                                      Sửa thông tin chung &amp; Drive
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={() => {
                                        setVatRateDraft(String(contract.vatRatePercent ?? 0))
                                        setVatModalOpen(true)
                                      }}
                                      className="h-8 text-xs gap-1.5 bg-white/95 text-[#0f234a] border-white/80 hover:bg-blue-50 font-semibold"
                                    >
                                      <IconReceipt className="size-3.5" />
                                      Sửa thuế VAT ({contract.vatRatePercent ?? 0}%)
                                    </Button>
                                  </>
                                )}
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setKickoffDrawerOpen(true)}
                                  className="h-8 text-xs gap-1.5 bg-white/10 text-white border-white/30 hover:bg-white/20 font-semibold"
                                >
                                  <IconChecklist className="size-3.5" />
                                  Hồ sơ khởi động ({kickoffReadyCount}/4)
                                </Button>
                              </div>
                            </div>

                            {/* KHỐI 1: HỒ SƠ HỢP ĐỒNG, KHÁCH HÀNG & LỘ TRÌNH */}
                            <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
                              <div className="lg:col-span-7 space-y-4">
                                <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                                  1. Thông tin Hợp đồng, Nhân sự &amp; Lộ trình
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                                    <span className="text-[11px] text-slate-500 block">
                                      Mã Hợp đồng
                                    </span>
                                    <strong className="font-mono text-sm text-slate-900 mt-0.5 block">
                                      {contract.contractCode}
                                    </strong>
                                  </div>
                                  <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                                    <span className="text-[11px] text-slate-500 block">
                                      Tên dự án / Hợp đồng
                                    </span>
                                    <strong className="text-sm text-slate-900 mt-0.5 block">
                                      {contract.projectName}
                                    </strong>
                                  </div>
                                  <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                                    <span className="text-[11px] text-slate-500 block">
                                      AM phụ trách &amp; PM Tổng
                                    </span>
                                    <div className="mt-1 space-y-0.5 text-slate-800">
                                      <div>
                                        AM: <strong>{contract.amOwner || "Chưa gán"}</strong>
                                      </div>
                                      <div>
                                        PM tổng: <strong>{contract.pmOwner || "Chưa gán"}</strong>
                                      </div>
                                    </div>
                                  </div>
                                  <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                                    <span className="text-[11px] text-slate-500 block">
                                      Lộ trình &amp; Chu kỳ kiểm tra
                                    </span>
                                    <div className="mt-1 space-y-0.5 text-slate-800 tabular-nums">
                                      <div>
                                        Ngày ký: <strong>{formatDateVi(contract.signedDate)}</strong>
                                      </div>
                                      <div>
                                        Triển khai:{" "}
                                        <strong>
                                          {formatDateVi(contract.startDate)} →{" "}
                                          {formatDateVi(contract.expectedEndDate)}
                                        </strong>
                                      </div>
                                      <div>
                                        Chu kỳ check-in:{" "}
                                        <strong>{contract.checkCycleDays || 7} ngày / lần</strong>
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 flex flex-wrap items-center justify-between gap-2">
                                  <div className="min-w-0 flex items-center gap-2">
                                    <IconBrandGoogleDrive className="size-4 text-emerald-600 shrink-0" />
                                    <div className="min-w-0">
                                      <span className="text-[11px] text-slate-500 block">
                                        Thư mục gốc Google Drive (3 folder chuẩn)
                                      </span>
                                      {contract.googleDriveUrl?.trim() ? (
                                        <a
                                          href={contract.googleDriveUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="font-mono text-xs text-primary hover:underline inline-flex items-center gap-1 break-all"
                                        >
                                          <span>{contract.googleDriveUrl}</span>
                                          <IconExternalLink className="size-3 shrink-0" />
                                        </a>
                                      ) : (
                                        <span className="text-amber-700 font-medium">
                                          Chưa gắn link Google Drive
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  {roleView !== "PM" &&
                                    contract.phase !== "CLOSED" &&
                                    !contract.googleDriveUrl?.trim() && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={handleOpenEditProject}
                                        className="h-7 text-[11px] border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                                      >
                                        Gắn link ngay
                                      </Button>
                                    )}
                                </div>
                              </div>

                              {/* Thông tin Khách hàng & 2 Đầu mối */}
                              <div className="lg:col-span-5 space-y-4">
                                <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                                  Khách hàng &amp; Đầu mối liên hệ
                                </div>
                                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 space-y-3">
                                  <div>
                                    <span className="text-[11px] text-slate-500 block">
                                      Khách hàng
                                    </span>
                                    <strong className="text-sm text-slate-900 mt-0.5 block">
                                      {setupCustomerDetail?.name || contract.customerName || "—"}
                                    </strong>
                                    {setupCustomerDetail?.tax_code && (
                                      <span className="text-[11px] font-mono text-slate-500">
                                        MST: {setupCustomerDetail.tax_code}
                                      </span>
                                    )}
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-200/80">
                                    <div className="rounded-md border border-slate-200/80 bg-white p-2.5 space-y-0.5">
                                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 block">
                                        Đầu mối Kỹ thuật
                                      </span>
                                      <div className="font-semibold text-slate-900">
                                        {setupCustomerDetail?.tech_contact?.name || "Chưa cập nhật"}
                                      </div>
                                      <div className="text-[11px] text-slate-500">
                                        {setupCustomerDetail?.tech_contact?.phone || "—"}
                                      </div>
                                      {setupCustomerDetail?.tech_contact?.email && (
                                        <div className="text-[11px] text-slate-500 truncate">
                                          {setupCustomerDetail.tech_contact.email}
                                        </div>
                                      )}
                                    </div>
                                    <div className="rounded-md border border-slate-200/80 bg-white p-2.5 space-y-0.5">
                                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 block">
                                        Đầu mối Kế toán
                                      </span>
                                      <div className="font-semibold text-slate-900">
                                        {setupCustomerDetail?.accounting_contact?.name || "Chưa cập nhật"}
                                      </div>
                                      <div className="text-[11px] text-slate-500">
                                        {setupCustomerDetail?.accounting_contact?.phone || "—"}
                                      </div>
                                      {setupCustomerDetail?.accounting_contact?.email && (
                                        <div className="text-[11px] text-slate-500 truncate">
                                          {setupCustomerDetail.accounting_contact.email}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* KHỐI 2: CẤU HÌNH TÀI CHÍNH, KHẤU TRỪ & CREDIT Y */}
                          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                                2. Cấu hình Tài chính, Credit Y &amp; 4 Chỉ Số Khởi Tạo
                              </div>
                              {roleView !== "PM" && (
                                <span className="rounded-md bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                                  VAT áp dụng: <strong>{contract.vatRatePercent ?? 0}%</strong> • Xuất HĐ:{" "}
                                  <strong>
                                    {contract.invoiceMethod === "LUMP_SUM_ON_ACCEPTANCE"
                                      ? "Gộp khi nghiệm thu"
                                      : "Theo từng đợt thanh toán"}
                                  </strong>
                                </span>
                              )}
                            </div>

                            {roleView !== "PM" ? (
                              <>
                                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                                    <span className="text-[11px] text-slate-500 block">
                                      Tổng giá trị HĐ (gồm VAT)
                                    </span>
                                    <strong className="text-base font-bold text-slate-900 tabular-nums mt-1 block">
                                      {formatMoney(metrics.totalContractValue)}
                                    </strong>
                                    <span className="text-[11px] text-slate-500 tabular-nums">
                                      Gốc: {formatMoney(contract.baseContractValue)}
                                      {contract.approvedUpsellValue > 0
                                        ? ` + Upsell ${formatMoney(contract.approvedUpsellValue)}`
                                        : ""}
                                    </span>
                                  </div>

                                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5">
                                    <span className="text-[11px] text-emerald-800 font-medium block">
                                      Ngân sách Tín dụng thực cấp (Credit Y)
                                    </span>
                                    <strong className="text-base font-bold text-emerald-800 tabular-nums mt-1 block">
                                      {formatMoney(metrics.totalInternalCreditVnd)}
                                    </strong>
                                    <span className="text-[11px] text-emerald-700/80 tabular-nums">
                                      HĐ gốc: {formatMoney(metrics.baseInternalCreditVnd)}
                                    </span>
                                  </div>

                                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                                    <span className="text-[11px] text-slate-500 block">
                                      Đơn giá 1 MD động
                                    </span>
                                    <strong className="text-base font-bold text-slate-900 tabular-nums mt-1 block">
                                      {metrics.effectiveMandayRate > 0
                                        ? `${formatMoney(metrics.effectiveMandayRate)} / MD`
                                        : "Chưa tính"}
                                    </strong>
                                    <span className="text-[11px] text-slate-500 tabular-nums">
                                      Credit Y ÷ {metrics.totalMaxMandays} MD trần
                                    </span>
                                  </div>

                                  <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-3.5">
                                    <span className="text-[11px] text-blue-900 font-medium block">
                                      Tổng 4 chỉ số Ngày công
                                    </span>
                                    <strong className="text-base font-bold text-blue-950 tabular-nums mt-1 block">
                                      {metrics.totalMaxMandays} MD trần
                                    </strong>
                                    <span className="text-[11px] text-blue-800/80 tabular-nums">
                                      Target: {metrics.effectiveTargetMandays} • Est: {metrics.effectiveEstimateMandays} • Real: {metrics.effectiveRealMandays}
                                    </span>
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                                  <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 flex items-center justify-between">
                                    <span className="text-slate-600">
                                      Quỹ rủi ro{" "}
                                      {hasBodCostStructure
                                        ? `(${contract.riskReservePercent ?? 0}%)`
                                        : ""}
                                    </span>
                                    <strong className="tabular-nums text-slate-900">
                                      {hasBodCostStructure
                                        ? formatMoney(metrics.riskReserveAmount)
                                        : "Bảo mật BOD"}
                                    </strong>
                                  </div>
                                  <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 flex items-center justify-between">
                                    <span className="text-slate-600">Chi phí cố định</span>
                                    <strong className="tabular-nums text-slate-900">
                                      {hasBodCostStructure
                                        ? formatMoney(contract.fixedCostAllocation)
                                        : "Bảo mật BOD"}
                                    </strong>
                                  </div>
                                  <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 flex items-center justify-between">
                                    <span className="text-slate-600">Hoa hồng Sale</span>
                                    <strong className="tabular-nums text-slate-900">
                                      {hasBodCostStructure
                                        ? formatMoney(contract.salesCommissionAmount)
                                        : "Bảo mật BOD"}
                                    </strong>
                                  </div>
                                </div>
                              </>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-3.5">
                                  <span className="text-[11px] text-blue-900 font-medium block">
                                    Mục tiêu AM giao (Target)
                                  </span>
                                  <strong className="text-base font-bold text-blue-950 tabular-nums mt-1 block">
                                    {metrics.effectiveTargetMandays} ngày
                                  </strong>
                                </div>
                                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                                  <span className="text-[11px] text-slate-500 block">
                                    Tổng PM ước tính (Estimate)
                                  </span>
                                  <strong className="text-base font-bold text-slate-900 tabular-nums mt-1 block">
                                    {metrics.effectiveEstimateMandays} ngày
                                  </strong>
                                </div>
                                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                                  <span className="text-[11px] text-slate-500 block">
                                    Thực tế đã tiêu (Real)
                                  </span>
                                  <strong className="text-base font-bold text-slate-900 tabular-nums mt-1 block">
                                    {metrics.effectiveRealMandays} ngày
                                  </strong>
                                </div>
                              </div>
                            )}
                          </div>

                          {/* KHỐI 3: CHECKLIST KHỞI ĐỘNG 4 ĐIỀU KIỆN & TẠM ỨNG ĐỢT 1 */}
                          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                                3. Hồ sơ Khởi động (4 Điều kiện Pre-Kickoff) &amp; Tạm ứng Đợt 1
                              </div>
                              <span
                                className={cn(
                                  "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                                  kickoffReadyCount === 4
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : "bg-amber-50 text-amber-800 border border-amber-200"
                                )}
                              >
                                Đạt {kickoffReadyCount}/4 điều kiện
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                              {[
                                {
                                  title: "1. Google Drive (3 thư mục)",
                                  ready: kickoffEval.isDriveReady,
                                  detail: contract.googleDriveUrl?.trim()
                                    ? "Đã gắn thư mục gốc Drive"
                                    : "Chưa gắn link Drive",
                                  onFix:
                                    roleView !== "PM" && contract.phase !== "CLOSED"
                                      ? handleOpenEditProject
                                      : undefined,
                                },
                                {
                                  title: "2. Phạm vi & Mốc bàn giao",
                                  ready: kickoffEval.isProjectDocReady,
                                  detail: `${contract.scopeItems.length} Mốc bàn giao đã thiết lập`,
                                  onFix:
                                    contract.phase !== "CLOSED"
                                      ? () => setActiveTab("milestones")
                                      : undefined,
                                },
                                {
                                  title: "3. Lộ trình & Lịch Kick-off",
                                  ready: kickoffEval.isTimelineReady,
                                  detail: `${formatDateVi(contract.startDate)} → ${formatDateVi(contract.expectedEndDate)}`,
                                  onFix:
                                    roleView !== "PM" && contract.phase !== "CLOSED"
                                      ? handleOpenEditProject
                                      : undefined,
                                },
                                {
                                  title: "4. PM ước tính Bàn giao",
                                  ready: kickoffEval.isHandoverEstimateReady,
                                  detail: `Tổng Estimate: ${metrics.effectiveEstimateMandays} ngày`,
                                  onFix:
                                    contract.phase !== "CLOSED"
                                      ? () => {
                                          setActiveTab("milestones")
                                          const firstScope = contract.scopeItems[0]
                                          if (firstScope) {
                                            handleOpenScopeDrawer(firstScope)
                                            setEditScopeMode(true)
                                          }
                                        }
                                      : undefined,
                                },
                              ].map((cond) => (
                                <div
                                  key={cond.title}
                                  className={cn(
                                    "rounded-lg border p-3 flex flex-col justify-between gap-2",
                                    cond.ready
                                      ? "border-emerald-200/80 bg-emerald-50/40"
                                      : "border-amber-200 bg-amber-50/40"
                                  )}
                                >
                                  <div className="space-y-1">
                                    <div className="flex items-center justify-between gap-1.5">
                                      <span className="font-semibold text-slate-900">
                                        {cond.title}
                                      </span>
                                      <span
                                        className={cn(
                                          "rounded px-1.5 py-0.5 text-[10px] font-semibold shrink-0",
                                          cond.ready
                                            ? "bg-emerald-100 text-emerald-700"
                                            : "bg-amber-100 text-amber-800"
                                        )}
                                      >
                                        {cond.ready ? "Đạt" : "Còn thiếu"}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-slate-600">
                                      {cond.detail}
                                    </div>
                                  </div>
                                  {!cond.ready && cond.onFix && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={cond.onFix}
                                      className="h-7 text-[11px] w-full border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
                                    >
                                      Bổ sung ngay
                                    </Button>
                                  )}
                                </div>
                              ))}
                            </div>

                            {roleView !== "PM" && firstAdvanceInst && (
                              <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                                <div className="space-y-0.5">
                                  <div className="font-semibold text-slate-900">
                                    Khoản tạm ứng mở khóa dự án ({firstAdvanceInst.name})
                                  </div>
                                  <div className="text-[11px] text-slate-600 tabular-nums">
                                    Tỷ lệ: <strong>{firstAdvanceInst.percentage}%</strong> • Giá trị:{" "}
                                    <strong>{formatMoney(firstAdvanceInst.amount)}</strong> • Hạn:{" "}
                                    <strong>{formatDateVi(firstAdvanceInst.dueDate)}</strong>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span
                                    className={cn(
                                      "rounded-md px-2.5 py-1 text-xs font-semibold",
                                      metrics.isFirstInstallmentPaid
                                        ? "bg-emerald-100 text-emerald-800"
                                        : "bg-amber-100 text-amber-800"
                                    )}
                                  >
                                    {metrics.isFirstInstallmentPaid
                                      ? `✓ Đã thu tiền (${formatDateVi(firstAdvanceInst.paidDate, "PAID")})`
                                      : "Chưa thu tiền"}
                                  </span>
                                  {!metrics.isFirstInstallmentPaid && (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={() => setActiveTab("billing")}
                                      className="h-7 text-xs"
                                    >
                                      Mở Tab Thanh toán →
                                    </Button>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })()}
                  </div>

                  {/* ===================================================================== */}
                  {/* DRAWER 1: CHI TIẾT MỐC BÀN GIAO (M1, M2, M3...) KHI CLICK VÀO DÒNG     */}
                  {/* ===================================================================== */}
                  <Sheet
                    open={!!activeScope}
                    onOpenChange={(open) => !open && setSelectedScopeId(null)}
                  >
                    <SheetContent className="w-full sm:!max-w-2xl overflow-y-auto p-6">
                      {activeScope &&
                        (() => {
                          const four = getMilestoneFourMetrics(activeScope, contract)
                          const picName = activeScope.ownerPic || contract.pmOwner
                          const linkedInstallments = four.linkedInstallments
                          const unpaidLinkedInstallments = linkedInstallments.filter(
                            (i) => i.paymentStatus !== "PAID"
                          )
                          const scopeCrs = contract.changeRequests.filter(
                            (cr) => cr.milestoneId === activeScope.id
                          )
                          const usedFreeOnScope = getMilestoneFreeSupportUsedMd(
                            contract,
                            activeScope.id
                          )
                          const remainingFreeOnScope = Math.max(
                            0,
                            Number(
                              (FREE_SUPPORT_MAX_MD_PER_MILESTONE - usedFreeOnScope).toFixed(
                                2
                              )
                            )
                          )
                          const isFinished = four.isFinished

                          return (
                            <div className="space-y-5 pb-8">
                              <SheetHeader className="p-0 border-b border-slate-200 pb-4">
                                <div className="flex items-center gap-2 pr-8">
                                  <span className="rounded bg-slate-900 px-2.5 py-0.5 font-mono text-xs font-bold text-white whitespace-nowrap shrink-0">
                                    {activeScope.code}
                                  </span>
                                  <Badge
                                    variant="outline"
                                    className={cn(
                                      "whitespace-nowrap shrink-0 text-xs font-medium",
                                      isFinished
                                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                        : "bg-slate-100 text-slate-700 border-slate-200"
                                    )}
                                  >
                                    {isFinished
                                      ? "Hoàn thành (Đã nghiệm thu)"
                                      : "Đang triển khai"}
                                  </Badge>
                                </div>
                                <SheetTitle className="text-lg font-bold text-slate-900 mt-1.5 leading-snug">
                                  {activeScope.title}
                                </SheetTitle>
                                <SheetDescription className="text-sm text-slate-600 mt-0.5">
                                  Người phụ trách: <strong className="text-slate-900">{picName}</strong> • Thời hạn:{" "}
                                  <strong className="text-slate-900">
                                    {activeScope.startDate && activeScope.dueDate
                                      ? `${formatDateVi(activeScope.startDate)} → ${formatDateVi(activeScope.dueDate)}`
                                      : activeScope.startDate
                                        ? `Từ ${formatDateVi(activeScope.startDate)}`
                                        : formatDateVi(activeScope.dueDate, "Chưa gán")}
                                  </strong>
                                </SheetDescription>
                              </SheetHeader>

                              {/* 4 CHỈ SỐ NGÀY CÔNG CỦA MỐC */}
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                {roleView !== "PM" && (
                                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                                    <div className="text-xs font-medium text-slate-500 whitespace-nowrap">
                                      1. Trần tối đa
                                    </div>
                                    <div className="text-lg font-bold font-mono text-slate-900 mt-1 whitespace-nowrap">
                                      {four.limitMandays} ngày
                                    </div>
                                  </div>
                                )}
                                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                                  <div className="text-xs font-medium text-slate-500 whitespace-nowrap">
                                    2. Mức giao PM
                                  </div>
                                  <div className="text-lg font-bold font-mono text-slate-900 mt-1 whitespace-nowrap">
                                    {four.targetMandays} ngày
                                  </div>
                                </div>
                                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                                  <div className="text-xs font-medium text-slate-500 whitespace-nowrap">
                                    3. PM ước tính
                                  </div>
                                  <div className="text-lg font-bold font-mono text-slate-900 mt-1 whitespace-nowrap">
                                    {four.estimateMandays} ngày
                                  </div>
                                  <div className="text-[11px] text-slate-500 mt-0.5">
                                    Gộp lập trình &amp; bàn giao
                                  </div>
                                </div>
                                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                                  <div className="text-xs font-medium text-slate-500 whitespace-nowrap">
                                    4. Thực tế tiêu
                                  </div>
                                  <div className="text-lg font-bold font-mono text-slate-900 mt-1 whitespace-nowrap">
                                    {four.realMandays} ngày
                                  </div>
                                </div>
                              </div>

                              {/* CỘT RIÊNG: HỖ TRỢ 0Đ THEO MỐC */}
                              <div className="rounded-lg border border-blue-200/80 bg-blue-50/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-semibold text-blue-950">
                                    Hỗ trợ 0đ (1:1)
                                  </span>
                                  <span className="text-blue-700/80">
                                    • Tách cột riêng, không trừ vào Thực tế tiêu
                                  </span>
                                </div>
                                <span className="inline-flex items-center gap-1.5 rounded-md bg-white/90 border border-blue-200 px-2 py-0.5 font-mono text-[11px] font-bold text-blue-900 whitespace-nowrap tabular-nums">
                                  <span>
                                    {usedFreeOnScope} / {FREE_SUPPORT_MAX_MD_PER_MILESTONE} ngày
                                  </span>
                                  <span className="text-blue-400">•</span>
                                  <span className="text-blue-700">
                                    Còn {remainingFreeOnScope} ngày
                                  </span>
                                </span>
                              </div>

                              {/* CÁC NÚT HÀNH ĐỘNG CHÍNH (Lưới 2x2 cân đối, không rớt nút lẻ) */}
                              {contract.phase === "PRE_PROJECT" && (
                                <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                                  Dự án đang ở giai đoạn <strong>Chuẩn bị (PRE_PROJECT)</strong>. Vui lòng hoàn tất 4/4 Checklist & nhấn <strong>Start Dự Án</strong> trước khi Log Mandays hoặc Finish Mốc.
                                </div>
                              )}
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <Button
                                  size="sm"
                                  disabled={
                                    contract.phase === "PRE_PROJECT" ||
                                    contract.phase === "CLOSED" ||
                                    isFinished
                                  }
                                  onClick={() => setLogModeOpen(!logModeOpen)}
                                  className="h-9 w-full justify-center px-3 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white gap-1.5"
                                >
                                  <IconPlus className="size-3.5 shrink-0" />
                                  <span>Cập nhật ngày công</span>
                                </Button>

                                {!isFinished ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={
                                      contract.phase === "PRE_PROJECT" ||
                                      contract.phase === "CLOSED"
                                    }
                                    onClick={async () => {
                                      try {
                                        await finishMutation.mutateAsync({
                                          id: activeScope.id,
                                          data: {
                                            note: `Hoàn thành & nghiệm thu mốc ${activeScope.code}`,
                                          },
                                        })
                                        invalidateCurrentContract()
                                        toast.success(
                                          `Đã chốt hoàn thành mốc ${activeScope.code}!`
                                        )
                                      } catch (err) {
                                        const axiosErr = err as {
                                          response?: {
                                            data?: { errors?: Array<{ message?: string }> }
                                          }
                                        }
                                        toast.error(
                                          axiosErr?.response?.data?.errors?.[0]?.message ||
                                          "Không thể Finish Mốc"
                                        )
                                      }
                                    }}
                                    className="h-9 w-full justify-center px-3 text-xs border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 gap-1.5 font-semibold"
                                  >
                                    <IconCheck className="size-3.5 shrink-0" />
                                    <span>Chốt hoàn thành Mốc</span>
                                  </Button>
                                ) : (
                                  contract.phase !== "CLOSED" &&
                                  roleView !== "PM" && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => setReopenModeOpen(!reopenModeOpen)}
                                      className="h-9 w-full justify-center px-3 text-xs border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 gap-1.5 font-semibold"
                                    >
                                      <IconRefresh className="size-3.5 shrink-0" />
                                      <span>Mở lại Mốc (Reopen)</span>
                                    </Button>
                                  )
                                )}

                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={
                                    contract.phase === "PRE_PROJECT" ||
                                    contract.phase === "CLOSED"
                                  }
                                  onClick={() => setAddCrMode(!addCrMode)}
                                  className="h-9 w-full justify-center px-3 text-xs border-slate-200 bg-white text-slate-700 hover:bg-slate-50 gap-1.5"
                                >
                                  <IconPlus className="size-3.5 shrink-0" />
                                  <span>Phát sinh / Hỗ trợ 0đ</span>
                                </Button>

                                {contract.phase !== "CLOSED" && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setEditScopeMode(!editScopeMode)}
                                    className="h-9 w-full justify-center px-3 text-xs border-slate-200 bg-white text-slate-700 hover:bg-slate-50 gap-1.5"
                                  >
                                    <IconEdit className="size-3.5 shrink-0" />
                                    <span>
                                      {editScopeMode ? "Đóng sửa chỉ số" : "Sửa 4 chỉ số Mốc"}
                                    </span>
                                  </Button>
                                )}
                              </div>

                              {/* Form Mở lại Mốc (Reopen Milestone) */}
                              {reopenModeOpen && isFinished && contract.phase !== "CLOSED" && (
                                <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 space-y-3 text-xs">
                                  <div className="text-sm font-bold text-amber-950">
                                    Mở lại Mốc {activeScope.code} (Reopen Milestone)
                                  </div>
                                  <p className="text-amber-900">
                                    Chuyển Mốc quay lại trạng thái Đang triển khai để log thêm ngày công xử lý lỗi sau UAT (nếu dự án đang ở giai đoạn Đóng/Bàn giao sẽ tự quay lại Đang triển khai).
                                  </p>
                                  <div>
                                    <Label className="text-xs text-amber-900">
                                      Lý do mở lại Mốc *
                                    </Label>
                                    <Input
                                      value={reopenReason}
                                      onChange={(e) => setReopenReason(e.target.value)}
                                      placeholder="VD: Phát hiện lỗi phát sinh khi khách test UAT thực tế..."
                                      className="h-9 text-sm bg-white mt-1"
                                    />
                                  </div>
                                  <div className="flex justify-end gap-2">
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-8 text-xs"
                                      onClick={() => setReopenModeOpen(false)}
                                    >
                                      Hủy
                                    </Button>
                                    <Button
                                      size="sm"
                                      className="h-8 text-xs bg-amber-700 hover:bg-amber-800 text-white"
                                      onClick={async () => {
                                        try {
                                          await reopenMutation.mutateAsync({
                                            id: activeScope.id,
                                            data: {
                                              reason:
                                                reopenReason.trim() ||
                                                "Mở lại Mốc (Reopen) để xử lý bổ sung sau UAT",
                                            },
                                          })
                                          invalidateCurrentContract()
                                          toast.warning(
                                            `Đã Reopen ${activeScope.code}!`
                                          )
                                          setReopenReason("")
                                          setReopenModeOpen(false)
                                        } catch (err) {
                                          const axiosErr = err as {
                                            response?: {
                                              data?: { errors?: Array<{ message?: string }> }
                                            }
                                          }
                                          toast.error(
                                            axiosErr?.response?.data?.errors?.[0]?.message ||
                                            "Không thể Reopen Mốc"
                                          )
                                        }
                                      }}
                                    >
                                      Xác nhận Mở lại Mốc
                                    </Button>
                                  </div>
                                </div>
                              )}

                              {/* Form sửa nhanh 4 chỉ số Mốc */}
                              {editScopeMode && (
                                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
                                  <div className="text-sm font-bold text-slate-800">
                                    Cập nhật Cấu hình & 4 Chỉ Số Mốc ({activeScope.code})
                                  </div>
                                  <div className="grid grid-cols-2 gap-3 text-xs">
                                    <div className="col-span-2">
                                      <Label className="text-xs text-slate-600">Người phụ trách</Label>
                                      <Select value={editPic} onValueChange={setEditPic}>
                                        <SelectTrigger className="h-9 text-sm bg-white mt-1">
                                          <SelectValue placeholder="Chọn nhân sự phụ trách" />
                                        </SelectTrigger>
                                        <SelectContent>
                                          {picDropdownOptions.map((opt) => (
                                            <SelectItem key={opt.value} value={opt.value} className="text-xs">
                                              {opt.label}
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    </div>
                                    <div>
                                      <Label className="text-xs text-slate-600">Từ ngày (Bắt đầu)</Label>
                                      <Input
                                        type="date"
                                        value={editStartDate}
                                        onChange={(e) => setEditStartDate(e.target.value)}
                                        className="h-9 text-sm bg-white mt-1"
                                      />
                                    </div>
                                    <div>
                                      <Label className="text-xs text-slate-600">Đến ngày (Hạn bàn giao)</Label>
                                      <Input
                                        type="date"
                                        value={editDueDate}
                                        onChange={(e) => setEditDueDate(e.target.value)}
                                        className="h-9 text-sm bg-white mt-1"
                                      />
                                    </div>
                                    {roleView === "BOD" && (
                                      <div>
                                        <Label className="text-xs text-slate-600">
                                          1. Trần tối đa (BOD cấp - ngày)
                                        </Label>
                                        <Input
                                          type="number"
                                          value={editLimitMd}
                                          onChange={(e) => setEditLimitMd(e.target.value)}
                                          className="h-9 text-sm bg-white mt-1"
                                        />
                                      </div>
                                    )}
                                    {roleView !== "PM" && (
                                      <div>
                                        <Label className="text-xs text-slate-600">
                                          2. Mức giao PM (AM giao - ngày)
                                        </Label>
                                        <Input
                                          type="number"
                                          value={editTargetMd}
                                          onChange={(e) => setEditTargetMd(e.target.value)}
                                          className="h-9 text-sm bg-white mt-1"
                                        />
                                      </div>
                                    )}
                                    <div className="col-span-2">
                                      <Label className="text-xs text-slate-600">
                                        3. PM ước tính — gộp lập trình &amp; bàn giao (ngày)
                                      </Label>
                                      <Input
                                        type="number"
                                        value={editEstMd}
                                        onChange={(e) => setEditEstMd(e.target.value)}
                                        className="h-9 text-sm bg-white mt-1"
                                      />
                                    </div>
                                  </div>
                                  <div className="flex justify-end gap-2 pt-1">
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-8 text-xs"
                                      onClick={() => setEditScopeMode(false)}
                                    >
                                      Hủy
                                    </Button>
                                    <Button
                                      size="sm"
                                      className="h-8 text-xs bg-slate-900 hover:bg-slate-800 text-white"
                                      onClick={handleSaveScopeConfig}
                                    >
                                      Lưu cấu hình Mốc
                                    </Button>
                                  </div>
                                </div>
                              )}

                              {/* Khay nhập + Cập nhật ngày công định kỳ */}
                              {logModeOpen && (
                                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
                                  <div className="text-sm font-bold text-slate-900">
                                    Ghi nhận ngày công thực tiêu kỳ này cho {activeScope.code}
                                  </div>
                                  <div className="grid grid-cols-2 gap-3 text-xs">
                                    <div>
                                      <Label className="text-xs text-slate-600">
                                        Số ngày công tiêu thêm (+ngày)
                                      </Label>
                                      <Input
                                        type="number"
                                        step="0.5"
                                        value={logDeltaMd}
                                        onChange={(e) => setLogDeltaMd(e.target.value)}
                                        className="h-9 text-sm bg-white mt-1"
                                      />
                                    </div>
                                    <div>
                                      <Label className="text-xs text-slate-600">Ngày cập nhật</Label>
                                      <Input
                                        type="date"
                                        value={logDate}
                                        onChange={(e) => setLogDate(e.target.value)}
                                        className="h-9 text-sm bg-white mt-1"
                                      />
                                    </div>
                                  </div>
                                  <div>
                                    <Label className="text-xs text-slate-600">
                                      Ghi chú tiến độ / Vướng mắc
                                    </Label>
                                    <Input
                                      value={logNote}
                                      onChange={(e) => setLogNote(e.target.value)}
                                      placeholder="VD: Hoàn thành API + giao diện màn hình chính..."
                                      className="h-9 text-sm bg-white mt-1"
                                    />
                                  </div>
                                  <div className="flex justify-end gap-2 pt-1">
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-8 text-xs"
                                      onClick={() => setLogModeOpen(false)}
                                    >
                                      Đóng
                                    </Button>
                                    <Button
                                      size="sm"
                                      className="h-8 text-xs bg-slate-900 hover:bg-slate-800 text-white"
                                      onClick={handleSubmitPeriodicLog}
                                    >
                                      Xác nhận cộng +{logDeltaMd} ngày
                                    </Button>
                                  </div>
                                </div>
                              )}

                              {/* Khay thêm Phát sinh (Phụ lục thu phí / Hỗ trợ 0đ <= 1 ngày) */}
                              {addCrMode && (
                                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
                                  <div className="text-sm font-bold text-slate-900">
                                    Ghi nhận Phát sinh / Hỗ trợ 0đ trên mốc{" "}
                                    {activeScope.code}
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCrType("FREE_SUPPORT")
                                        setCrDevMd(
                                          remainingFreeOnScope > 0
                                            ? String(Math.min(0.5, remainingFreeOnScope))
                                            : "0.5"
                                        )
                                      }}
                                      className={cn(
                                        "px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors",
                                        crType === "FREE_SUPPORT"
                                          ? "bg-slate-900 text-white border-slate-900"
                                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                                      )}
                                    >
                                      Hỗ trợ 0đ (1:1 • Còn {remainingFreeOnScope}/{FREE_SUPPORT_MAX_MD_PER_MILESTONE}d)
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCrType("UPSELL")
                                        setCrDevMd("5")
                                      }}
                                      className={cn(
                                        "px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors",
                                        crType === "UPSELL"
                                          ? "bg-slate-900 text-white border-slate-900"
                                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                                      )}
                                    >
                                      Phụ lục thu phí (&gt; 1 ngày)
                                    </button>
                                  </div>

                                  <div className="space-y-3 text-xs">
                                    <div>
                                      <Label className="text-xs text-slate-600">
                                        Nội dung khách hàng yêu cầu thêm
                                      </Label>
                                      <Input
                                        value={crTitle}
                                        onChange={(e) => setCrTitle(e.target.value)}
                                        placeholder="VD: Thêm cột xuất Excel báo cáo..."
                                        className="h-9 text-sm bg-white mt-1"
                                      />
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                      <div>
                                        <Label className="text-xs text-slate-600">
                                          {crType === "FREE_SUPPORT"
                                            ? `Ngày công Dev (1:1 • Còn lại tối đa ${remainingFreeOnScope} MD)`
                                            : "Khối lượng ước tính (ngày)"}
                                        </Label>
                                        <Input
                                          type="number"
                                          step="0.25"
                                          value={crDevMd}
                                          onChange={(e) => setCrDevMd(e.target.value)}
                                          className="h-9 text-sm bg-white mt-1"
                                        />
                                      </div>
                                      {crType === "UPSELL" && (
                                        <div>
                                          <Label className="text-xs text-slate-600">
                                            Giá báo khách (VNĐ)
                                          </Label>
                                          <Input
                                            type="number"
                                            value={crQuoteVnd}
                                            onChange={(e) => setCrQuoteVnd(e.target.value)}
                                            className="h-9 text-sm bg-white mt-1"
                                          />
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex justify-end gap-2 pt-1">
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-8 text-xs"
                                      onClick={() => setAddCrMode(false)}
                                    >
                                      Hủy
                                    </Button>
                                    <Button
                                      size="sm"
                                      className="h-8 text-xs bg-slate-900 hover:bg-slate-800 text-white"
                                      onClick={handleSubmitScopeCr}
                                    >
                                      Lưu phát sinh
                                    </Button>
                                  </div>
                                </div>
                              )}

                              {/* DÔI DƯ NGÀY CÔNG CỦA MỐC */}
                              {roleView !== "PM" && (
                                <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                      <div className="text-sm font-bold text-slate-900">
                                        Dôi dư ngày công Mốc {activeScope.code}
                                      </div>
                                      <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                                        Trần {four.limitMandays} ngày − Thực tế {four.realMandays} ngày
                                      </div>
                                    </div>
                                    <span
                                      className={cn(
                                        "rounded-lg border px-3 py-1.5 font-mono text-sm font-bold tabular-nums whitespace-nowrap",
                                        four.surplusMandays > 0
                                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                          : four.surplusMandays < 0
                                            ? "border-red-200 bg-red-50 text-red-700"
                                            : "border-slate-200 bg-slate-50 text-slate-700"
                                      )}
                                    >
                                      {four.surplusMandays > 0
                                        ? `Dư +${four.surplusMandays} ngày`
                                        : four.surplusMandays < 0
                                          ? `Vượt ${Math.abs(four.surplusMandays)} ngày`
                                          : "Đủ 0 ngày"}
                                    </span>
                                  </div>

                                  {linkedInstallments.length > 0 && (
                                    <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                                      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                        Đợt thanh toán liên kết Mốc {activeScope.code} ({linkedInstallments.length})
                                      </div>
                                      {linkedInstallments.map((inst) => (
                                        <div
                                          key={inst.id}
                                          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200/80 bg-slate-50/70 px-3 py-2"
                                        >
                                          <div>
                                            <strong className="text-slate-800">{inst.name}</strong>{" "}
                                            <span className="font-mono text-slate-600">
                                              ({formatMoney(inst.amount)})
                                            </span>
                                            {inst.paymentStatus === "INVOICED" && (
                                              <span className="ml-2 text-[11px] text-amber-700 font-medium">
                                                • Đòi tiền
                                              </span>
                                            )}
                                            {inst.paymentStatus === "OVERDUE" && (
                                              <span className="ml-2 text-[11px] text-red-700 font-semibold">
                                                • Quá hạn TT
                                              </span>
                                            )}
                                          </div>
                                          {inst.paymentStatus === "PAID" ? (
                                            <span className="rounded bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800 whitespace-nowrap shrink-0">
                                              ✓ Khách đã thanh toán ({inst.paidDate || "PAID"})
                                            </span>
                                          ) : (
                                            <Button
                                              size="sm"
                                              variant="outline"
                                              disabled={
                                                !canConfirmBonusPayout ||
                                                payInstallmentMutation.isPending
                                              }
                                              title={
                                                canConfirmBonusPayout
                                                  ? "Xác nhận khách đã thanh toán (PAID)"
                                                  : "Chỉ Kế toán / BOD / Admin được xác nhận tiền về"
                                              }
                                              className="h-8 text-xs border-emerald-300 text-emerald-700 hover:bg-emerald-50 whitespace-nowrap"
                                              onClick={async () => {
                                                if (!isUuidString(inst.id)) return
                                                try {
                                                  await payInstallmentMutation.mutateAsync({
                                                    id: inst.id,
                                                  })
                                                  invalidateCurrentContract()
                                                  queryClient.invalidateQueries({
                                                    queryKey: ["/api/v1/installments/queue"],
                                                  })
                                                  toast.success(
                                                    `Đã xác nhận khách thanh toán "${inst.name}"!`
                                                  )
                                                } catch (err) {
                                                  const axiosErr = err as {
                                                    response?: {
                                                      data?: {
                                                        errors?: Array<{ message?: string }>
                                                      }
                                                    }
                                                  }
                                                  toast.error(
                                                    axiosErr?.response?.data?.errors?.[0]
                                                      ?.message ||
                                                    "Không thể xác nhận đã thu tiền"
                                                  )
                                                }
                                              }}
                                            >
                                              Xác nhận đã thu tiền (PAID)
                                            </Button>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* DANH SÁCH PHÁT SINH / HỖ TRỢ 0Đ TRÊN MỐC NÀY */}
                              <div className="space-y-2.5">
                                <div className="flex items-center justify-between">
                                  <span className="text-sm font-bold text-slate-900">
                                    Phát sinh & Hỗ trợ 0đ tại {activeScope.code} (
                                    {scopeCrs.length})
                                  </span>
                                </div>
                                {scopeCrs.length === 0 ? (
                                  <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                                    Chưa có yêu cầu phát sinh (Phụ lục thu phí / Hỗ trợ 0đ) nào tại mốc này.
                                  </div>
                                ) : (
                                  <div className="space-y-2">
                                    {scopeCrs.map((cr) => {
                                      const isApproved =
                                        cr.status === "APPROVED_UPSELL" ||
                                        cr.status === "APPROVED_FREE_GOODWILL"
                                      const isPendingReview =
                                        cr.status === "AM_QUOTING" ||
                                        cr.status === "PM_ESTIMATING"
                                      const isEditingThisCr = editingCrId === cr.id
                                      const isRejectingThisCr = rejectingCrId === cr.id
                                      const isBusy =
                                        approvingCrId === cr.id || mutatingCrId === cr.id
                                      const statusLabel =
                                        cr.status === "APPROVED_FREE_GOODWILL"
                                          ? "Đã duyệt hỗ trợ 0đ"
                                          : cr.status === "APPROVED_UPSELL"
                                            ? "Đã duyệt"
                                            : cr.status === "REJECTED"
                                              ? "Từ chối"
                                              : "Chờ AM duyệt"
                                      return (
                                        <div
                                          key={cr.id}
                                          className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-3 text-xs"
                                        >
                                          <div className="flex flex-wrap items-start justify-between gap-2">
                                            <div className="min-w-0 flex-1">
                                              <div className="text-sm font-semibold text-slate-900 leading-snug">
                                                {cr.code}: {cr.title}
                                              </div>
                                              <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                                <span>
                                                  Loại:{" "}
                                                  {cr.crType === "FREE_SUPPORT"
                                                    ? "Hỗ trợ 0đ (1:1 • ≤ 1 MD/mốc)"
                                                    : "Phụ lục thu phí"}
                                                </span>
                                                <span>•</span>
                                                <span>
                                                  Khối lượng:{" "}
                                                  <strong className="text-slate-700">
                                                    {cr.pmEstimatedMandays} ngày
                                                  </strong>
                                                </span>
                                                {cr.crType === "UPSELL" && roleView !== "PM" && (
                                                  <>
                                                    <span>•</span>
                                                    <span>
                                                      Báo giá:{" "}
                                                      <strong className="text-slate-900 tabular-nums">
                                                        {formatMoney(cr.quotedPriceVnd)}
                                                      </strong>
                                                    </span>
                                                  </>
                                                )}
                                              </div>
                                            </div>

                                            <span
                                              className={cn(
                                                "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 border",
                                                isApproved
                                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                                  : cr.status === "REJECTED"
                                                    ? "bg-rose-50 text-rose-700 border-rose-200"
                                                    : "bg-amber-50 text-amber-800 border-amber-200"
                                              )}
                                            >
                                              {isApproved && (
                                                <IconCheck className="size-3.5 shrink-0" />
                                              )}
                                              {cr.status === "REJECTED" && (
                                                <IconX className="size-3.5 shrink-0" />
                                              )}
                                              {statusLabel}
                                            </span>
                                          </div>

                                          {/* Hiển thị Lý do từ chối hoặc Ghi chú thương lượng nếu có */}
                                          {cr.amNegotiationNote && !isEditingThisCr && !isRejectingThisCr && (
                                            <div
                                              className={cn(
                                                "rounded-md border px-2.5 py-1.5 text-[11px] leading-relaxed",
                                                cr.status === "REJECTED"
                                                  ? "border-rose-200 bg-rose-50/70 text-rose-900"
                                                  : "border-slate-200 bg-white text-slate-700"
                                              )}
                                            >
                                              <strong className="font-semibold">
                                                {cr.status === "REJECTED"
                                                  ? "Lý do từ chối: "
                                                  : "Ghi chú thương lượng: "}
                                              </strong>
                                              {cr.amNegotiationNote}
                                            </div>
                                          )}

                                          {/* Hàng nút hành động: Duyệt / Sửa báo giá / Từ chối */}
                                          {isPendingReview &&
                                            canApproveChangeRequest &&
                                            contract.phase !== "CLOSED" &&
                                            !isEditingThisCr &&
                                            !isRejectingThisCr && (
                                              <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-slate-200/70">
                                                <Button
                                                  type="button"
                                                  size="sm"
                                                  variant="outline"
                                                  disabled={isBusy}
                                                  className="h-7 px-2.5 text-xs border-rose-200 text-rose-700 hover:bg-rose-50 gap-1"
                                                  onClick={() => {
                                                    setEditingCrId(null)
                                                    setRejectingCrId(cr.id)
                                                    setRejectCrReason("")
                                                  }}
                                                >
                                                  <IconX className="size-3.5" />
                                                  Từ chối
                                                </Button>

                                                <Button
                                                  type="button"
                                                  size="sm"
                                                  variant="outline"
                                                  disabled={isBusy}
                                                  className="h-7 px-2.5 text-xs bg-white border-slate-300 text-slate-800 hover:bg-slate-100 gap-1"
                                                  onClick={() => handleStartEditCrQuote(cr)}
                                                >
                                                  <IconEdit className="size-3.5" />
                                                  Sửa báo giá
                                                </Button>

                                                <Button
                                                  type="button"
                                                  size="sm"
                                                  disabled={isBusy}
                                                  className="h-7 px-3 text-xs bg-primary hover:bg-primary/90 text-white whitespace-nowrap"
                                                  onClick={() => handleApproveChangeRequest(cr)}
                                                >
                                                  {approvingCrId === cr.id
                                                    ? "Đang duyệt..."
                                                    : "Duyệt phụ lục (+Trần ngày)"}
                                                </Button>
                                              </div>
                                            )}

                                          {/* Form Sửa báo giá inline */}
                                          {isEditingThisCr && (
                                            <div className="rounded-md border border-blue-200 bg-white p-3 space-y-2.5">
                                              <div className="text-xs font-semibold text-slate-900">
                                                Cập nhật báo giá &amp; khối lượng — {cr.code}
                                              </div>
                                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                                <div className="space-y-1">
                                                  <Label className="text-[11px] text-slate-600">
                                                    Khối lượng ước tính (ngày)
                                                  </Label>
                                                  <Input
                                                    type="number"
                                                    min={0.5}
                                                    step={0.5}
                                                    value={editCrEstMd}
                                                    onChange={(e) => setEditCrEstMd(e.target.value)}
                                                    className="h-8 text-xs tabular-nums"
                                                  />
                                                </div>
                                                <div className="space-y-1">
                                                  <Label className="text-[11px] text-slate-600">
                                                    Target giao PM (ngày)
                                                  </Label>
                                                  <Input
                                                    type="number"
                                                    min={0.5}
                                                    step={0.5}
                                                    value={editCrAllocMd}
                                                    onChange={(e) => setEditCrAllocMd(e.target.value)}
                                                    className="h-8 text-xs tabular-nums"
                                                  />
                                                </div>
                                                <div className="space-y-1">
                                                  <Label className="text-[11px] text-slate-600">
                                                    Giá báo khách (VNĐ)
                                                  </Label>
                                                  <Input
                                                    type="number"
                                                    min={0}
                                                    step={1_000_000}
                                                    value={editCrQuoteVnd}
                                                    onChange={(e) => setEditCrQuoteVnd(e.target.value)}
                                                    className="h-8 text-xs tabular-nums"
                                                  />
                                                  <div className="text-[10px] text-slate-500 tabular-nums">
                                                    = {formatMoney(Math.max(0, Number(editCrQuoteVnd) || 0))}
                                                  </div>
                                                </div>
                                              </div>
                                              <div className="space-y-1">
                                                <Label className="text-[11px] text-slate-600">
                                                  Ghi chú thương lượng (tùy chọn)
                                                </Label>
                                                <Input
                                                  value={editCrNote}
                                                  onChange={(e) => setEditCrNote(e.target.value)}
                                                  placeholder="VD: Đã chốt lại báo giá với khách sau khi giảm bớt màn hình xuất PDF..."
                                                  className="h-8 text-xs"
                                                />
                                              </div>
                                              <div className="flex justify-end gap-2 pt-1">
                                                <Button
                                                  type="button"
                                                  size="sm"
                                                  variant="outline"
                                                  className="h-7 text-xs"
                                                  disabled={isBusy}
                                                  onClick={() => setEditingCrId(null)}
                                                >
                                                  Hủy
                                                </Button>
                                                <Button
                                                  type="button"
                                                  size="sm"
                                                  className="h-7 text-xs bg-primary hover:bg-primary/90 text-white"
                                                  disabled={isBusy}
                                                  onClick={() => handleSaveCrQuote(cr)}
                                                >
                                                  {mutatingCrId === cr.id ? "Đang lưu..." : "Lưu báo giá"}
                                                </Button>
                                              </div>
                                            </div>
                                          )}

                                          {/* Form Từ chối kèm lý do inline */}
                                          {isRejectingThisCr && (
                                            <div className="rounded-md border border-rose-200 bg-rose-50/50 p-3 space-y-2.5">
                                              <div className="text-xs font-semibold text-rose-900">
                                                Từ chối yêu cầu phát sinh — {cr.code}
                                              </div>
                                              <div className="space-y-1">
                                                <Label className="text-[11px] text-rose-900">
                                                  Lý do từ chối *
                                                </Label>
                                                <Input
                                                  value={rejectCrReason}
                                                  onChange={(e) => setRejectCrReason(e.target.value)}
                                                  placeholder="VD: Khách hàng hủy yêu cầu do vượt ngân sách / dời sang giai đoạn 2..."
                                                  className="h-8 text-xs bg-white"
                                                />
                                              </div>
                                              <div className="flex justify-end gap-2 pt-1">
                                                <Button
                                                  type="button"
                                                  size="sm"
                                                  variant="outline"
                                                  className="h-7 text-xs bg-white"
                                                  disabled={isBusy}
                                                  onClick={() => {
                                                    setRejectingCrId(null)
                                                    setRejectCrReason("")
                                                  }}
                                                >
                                                  Hủy
                                                </Button>
                                                <Button
                                                  type="button"
                                                  size="sm"
                                                  className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white"
                                                  disabled={isBusy}
                                                  onClick={() => handleRejectChangeRequest(cr)}
                                                >
                                                  {mutatingCrId === cr.id
                                                    ? "Đang từ chối..."
                                                    : "Xác nhận Từ chối"}
                                                </Button>
                                              </div>
                                            </div>
                                          )}
                                        </div>
                                      )
                                    })}
                                  </div>
                                )}
                              </div>

                              {/* NHẬT KÝ CẬP NHẬT NGÀY CÔNG CỦA MỐC */}
                              <div className="space-y-2.5">
                                <div className="text-sm font-bold text-slate-900">
                                  Nhật ký cập nhật ngày công (
                                  {(activeScope.progressLogs || []).length})
                                </div>
                                {(activeScope.progressLogs || []).length === 0 ? (
                                  <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                                    Chưa có lịch sử cập nhật ngày công cho mốc này.
                                  </div>
                                ) : (
                                  <div className="space-y-2">
                                    {(activeScope.progressLogs || []).map((log) => (
                                      <div
                                        key={log.id}
                                        className="rounded-lg border border-slate-200 bg-white p-3.5 text-xs flex items-start justify-between gap-3"
                                      >
                                        <div className="min-w-0">
                                          <div className="text-sm font-medium text-slate-900 leading-snug">
                                            {log.note}
                                          </div>
                                          <div className="text-xs text-slate-500 mt-1">
                                            {formatDateTimeVi(log.updatedAt)} • Bởi: {log.updatedBy}
                                          </div>
                                        </div>
                                        <span className="rounded bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-slate-800 whitespace-nowrap shrink-0">
                                          {log.deltaMandays
                                            ? `+${log.deltaMandays} ngày`
                                            : `${log.newActualMandays} ngày`}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          )
                        })()}
                    </SheetContent>
                  </Sheet>

                  {/* ===================================================================== */}
                  {/* DRAWER 2: CHECKLIST KHỞI ĐỘNG & DRIVE SETUP (4 ĐIỀU KIỆN)              */}
                  {/* ===================================================================== */}
                  <Sheet open={kickoffDrawerOpen} onOpenChange={setKickoffDrawerOpen}>
                    <SheetContent className="w-full sm:!max-w-lg overflow-y-auto p-6">
                      <SheetHeader className="p-0 border-b border-slate-200 pb-4 pr-6">
                        <SheetTitle className="text-lg font-bold text-slate-900">
                          Hồ sơ khởi động dự án ({kickoffReadyCount}/4 hoàn tất)
                        </SheetTitle>
                        <SheetDescription className="text-sm text-slate-600">
                          Đảm bảo đủ 4 điều kiện chuẩn hóa trước khi chuyển dự án sang giai đoạn Đang triển khai.
                        </SheetDescription>
                      </SheetHeader>

                      <div className="space-y-3 py-4 text-sm">
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
                          Hệ thống <strong>tự động kiểm tra</strong> 4 điều kiện Pre-Project và <strong>bắt buộc khách đã thanh toán Tạm ứng Đợt 1 (PAID)</strong> ngay sau khi ký HĐ mới được bắt đầu dự án (tự chuyển sang Đang triển khai khi đủ điều kiện).
                        </div>

                        <label className="flex items-start gap-3 rounded-lg border border-slate-200 p-3.5 cursor-pointer hover:bg-slate-50">
                          <Checkbox
                            checked={kickoffEval.isDriveReady}
                            disabled={updateContractMutation.isPending}
                            onCheckedChange={(v) => {
                              const val = Boolean(v)
                              void handlePersistKickoffPatch(
                                {
                                  driveRootCreated: val,
                                  driveTeamDocCreated: val,
                                  driveSharedDocCreated: val,
                                  drivePermissionsGranted: val,
                                },
                                { drive_permissions_verified: val }
                              )
                            }}
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <div className="font-semibold text-slate-900">
                                1. Đã khởi tạo Google Drive chuẩn 3 thư mục & Phân quyền
                              </div>
                              <span
                                className={cn(
                                  "rounded px-1.5 py-0.5 text-[11px] font-semibold shrink-0",
                                  kickoffEval.isDriveReady
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-amber-100 text-amber-800"
                                )}
                              >
                                {kickoffEval.autoChecks.drive
                                  ? "Tự động đạt"
                                  : kickoffEval.isDriveReady
                                    ? "Đã xác nhận"
                                    : "Còn thiếu"}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
                              <IconBrandGoogleDrive className="size-4 text-emerald-600 shrink-0" />
                              <span className="truncate">
                                {contract.googleDriveUrl?.trim()
                                  ? contract.googleDriveUrl
                                  : "Chưa gắn link Thư mục gốc Google Drive"}
                              </span>
                            </div>
                            {!kickoffEval.isDriveReady &&
                              roleView !== "PM" &&
                              contract.phase !== "CLOSED" && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={(e) => {
                                    e.preventDefault()
                                    e.stopPropagation()
                                    setKickoffDrawerOpen(false)
                                    handleOpenEditProject()
                                  }}
                                  className="mt-2 h-7 text-[11px] gap-1 border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                                >
                                  <IconEdit className="size-3" />
                                  Quay lại Khởi tạo dự án gắn link Drive
                                </Button>
                              )}
                          </div>
                        </label>

                        <label className="flex items-start gap-3 rounded-lg border border-slate-200 p-3.5 cursor-pointer hover:bg-slate-50">
                          <Checkbox
                            checked={kickoffEval.isProjectDocReady}
                            disabled={updateContractMutation.isPending}
                            onCheckedChange={(v) =>
                              void handlePersistKickoffPatch({
                                pmConfirmedScope: Boolean(v),
                              })
                            }
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <div className="font-semibold text-slate-900">
                                2. PM đã xác nhận hiểu rõ phạm vi & Bảng 4 chỉ số Mốc bàn giao
                              </div>
                              <span
                                className={cn(
                                  "rounded px-1.5 py-0.5 text-[11px] font-semibold shrink-0",
                                  kickoffEval.isProjectDocReady
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-amber-100 text-amber-800"
                                )}
                              >
                                {kickoffEval.autoChecks.scope
                                  ? "Tự động đạt"
                                  : kickoffEval.isProjectDocReady
                                    ? "Đã xác nhận"
                                    : "Còn thiếu"}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 mt-1">
                              Hiện có {contract.scopeItems.length} Mốc bàn giao trong dự án.
                            </div>
                            {!kickoffEval.isProjectDocReady && contract.phase !== "CLOSED" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={(e) => {
                                  e.preventDefault()
                                  e.stopPropagation()
                                  setKickoffDrawerOpen(false)
                                  setActiveTab("milestones")
                                  if (contract.scopeItems.length === 0 && roleView !== "PM") {
                                    setAddScopeOpen(true)
                                  }
                                }}
                                className="mt-2 h-7 text-[11px] gap-1 border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                              >
                                <IconEdit className="size-3" />
                                Quay lại sửa / thêm Mốc bàn giao
                              </Button>
                            )}
                          </div>
                        </label>

                        <label className="flex items-start gap-3 rounded-lg border border-slate-200 p-3.5 cursor-pointer hover:bg-slate-50">
                          <Checkbox
                            checked={kickoffEval.isTimelineReady}
                            disabled={updateContractMutation.isPending}
                            onCheckedChange={(v) =>
                              void handlePersistKickoffPatch({
                                kickoffTimelineConfirmed: Boolean(v),
                              })
                            }
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <div className="font-semibold text-slate-900">
                                3. Đã chốt lộ trình & Lịch họp khởi động với Khách hàng
                              </div>
                              <span
                                className={cn(
                                  "rounded px-1.5 py-0.5 text-[11px] font-semibold shrink-0",
                                  kickoffEval.isTimelineReady
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-amber-100 text-amber-800"
                                )}
                              >
                                {kickoffEval.autoChecks.timeline
                                  ? "Tự động đạt"
                                  : kickoffEval.isTimelineReady
                                    ? "Đã xác nhận"
                                    : "Còn thiếu"}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 mt-1">
                              Lộ trình: {formatDateVi(contract.startDate)} → {formatDateVi(contract.expectedEndDate)}
                            </div>
                            {!kickoffEval.isTimelineReady &&
                              roleView !== "PM" &&
                              contract.phase !== "CLOSED" && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={(e) => {
                                    e.preventDefault()
                                    e.stopPropagation()
                                    setKickoffDrawerOpen(false)
                                    handleOpenEditProject()
                                  }}
                                  className="mt-2 h-7 text-[11px] gap-1 border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                                >
                                  <IconEdit className="size-3" />
                                  Quay lại Khởi tạo dự án sửa ngày lộ trình
                                </Button>
                              )}
                          </div>
                        </label>

                        <label className="flex items-start gap-3 rounded-lg border border-slate-200 p-3.5 cursor-pointer hover:bg-slate-50">
                          <Checkbox
                            checked={kickoffEval.isHandoverEstimateReady}
                            disabled={updateContractMutation.isPending}
                            onCheckedChange={(v) =>
                              void handlePersistKickoffPatch({
                                handoverEstimateConfirmed: Boolean(v),
                                handoverEstimateMandays: 0,
                              })
                            }
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <div className="font-semibold text-slate-900">
                                4. Đã tính đủ thời gian Bàn giao & Đào tạo trong cột 3. PM ước tính
                              </div>
                              <span
                                className={cn(
                                  "rounded px-1.5 py-0.5 text-[11px] font-semibold shrink-0",
                                  kickoffEval.isHandoverEstimateReady
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-amber-100 text-amber-800"
                                )}
                              >
                                {kickoffEval.autoChecks.handover
                                  ? "Tự động đạt"
                                  : kickoffEval.isHandoverEstimateReady
                                    ? "Đã xác nhận"
                                    : "Còn thiếu"}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 mt-1">
                              Tổng ước tính PM (đã gộp bàn giao): {metrics.effectiveEstimateMandays} ngày.
                            </div>
                            {!kickoffEval.isHandoverEstimateReady &&
                              contract.phase !== "CLOSED" && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={(e) => {
                                    e.preventDefault()
                                    e.stopPropagation()
                                    setKickoffDrawerOpen(false)
                                    setActiveTab("milestones")
                                    const firstScope = contract.scopeItems[0]
                                    if (firstScope) {
                                      handleOpenScopeDrawer(firstScope)
                                      setEditScopeMode(true)
                                    } else if (roleView !== "PM") {
                                      setAddScopeOpen(true)
                                    }
                                  }}
                                  className="mt-2 h-7 text-[11px] gap-1 border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                                >
                                  <IconEdit className="size-3" />
                                  Quay lại nhập PM ước tính (Estimate)
                                </Button>
                              )}
                          </div>
                        </label>

                        {contract.phase === "PRE_PROJECT" && (
                          <div className="pt-2 border-t border-slate-200 space-y-2.5">
                            <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600 space-y-1.5">
                              <div>
                                • Checklist khởi động:{" "}
                                <span className="font-semibold text-slate-900">{kickoffReadyCount}/4</span>
                              </div>
                              <div>
                                • Tạm ứng Đợt 1 (Bắt buộc):{" "}
                                <span
                                  className={cn(
                                    "font-semibold",
                                    metrics.isFirstInstallmentPaid
                                      ? "text-emerald-700"
                                      : "text-amber-700"
                                  )}
                                >
                                  {metrics.isFirstInstallmentPaid
                                    ? "Đã thu tiền (PAID)"
                                    : "Chưa thu tiền — Khách phải Tạm ứng sau khi ký HĐ"}
                                </span>
                                {!metrics.isFirstInstallmentPaid && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setKickoffDrawerOpen(false)
                                      setActiveTab("billing")
                                    }}
                                    className="ml-2 text-primary underline font-medium hover:text-primary/80"
                                  >
                                    Mở Tab Thanh toán →
                                  </button>
                                )}
                              </div>
                            </div>

                            {roleView !== "PM" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setKickoffDrawerOpen(false)
                                  handleOpenEditProject()
                                }}
                                className="w-full h-9 text-xs gap-1.5 border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                              >
                                <IconEdit className="size-3.5" />
                                <span>Chỉnh sửa Hồ sơ khởi tạo dự án (Drive, Lộ trình, PM...)</span>
                              </Button>
                            )}

                            {!metrics.isFirstInstallmentPaid &&
                              contract.installments[0] &&
                              canConfirmBonusPayout && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={payInstallmentMutation.isPending}
                                  onClick={async () => {
                                    const firstInst = contract.installments[0]
                                    if (!firstInst || !isUuidString(firstInst.id)) return
                                    try {
                                      const res = await payInstallmentMutation.mutateAsync({
                                        id: firstInst.id,
                                      })
                                      invalidateCurrentContract()
                                      const autoKickedOff = Boolean(
                                        (res as { data?: { auto_kicked_off?: boolean } } | undefined)
                                          ?.data?.auto_kicked_off
                                      )
                                      if (autoKickedOff) {
                                        toast.success(
                                          "Đã thu Tạm ứng Đợt 1 — Hệ thống tự động bắt đầu dự án (IN_PROJECT)!"
                                        )
                                        setKickoffDrawerOpen(false)
                                      } else {
                                        toast.success("Đã xác nhận thu Tạm ứng Đợt 1 (PAID)!")
                                      }
                                    } catch (err) {
                                      const axiosErr = err as {
                                        response?: {
                                          data?: { errors?: Array<{ message?: string }> }
                                        }
                                      }
                                      toast.error(
                                        axiosErr?.response?.data?.errors?.[0]?.message ||
                                        "Không thể xác nhận thu Tạm ứng Đợt 1"
                                      )
                                    }
                                  }}
                                  className="w-full h-9 text-xs border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 gap-1.5"
                                >
                                  <IconCheck className="size-3.5" />
                                  <span>Xác nhận Đã thu Tạm ứng Đợt 1 (PAID)</span>
                                </Button>
                              )}

                            <Button
                              size="sm"
                              disabled={
                                !metrics.canKickoffToInProject || kickoffMutation.isPending
                              }
                              onClick={async () => {
                                try {
                                  await kickoffMutation.mutateAsync({ id: contract.id })
                                  invalidateCurrentContract()
                                  toast.success(
                                    "Đã Start Dự Án (Kick-off) chuyển sang giai đoạn In-Project!"
                                  )
                                  setKickoffDrawerOpen(false)
                                } catch (err) {
                                  const axiosErr = err as {
                                    response?: {
                                      data?: { errors?: Array<{ message?: string }> }
                                    }
                                  }
                                  toast.error(
                                    axiosErr?.response?.data?.errors?.[0]?.message ||
                                    "Chưa đủ điều kiện Start Dự Án"
                                  )
                                }
                              }}
                              className="w-full h-9 text-xs gap-1.5"
                            >
                              {metrics.canKickoffToInProject ? (
                                <>
                                  <IconPlayerPlay className="size-3.5" />
                                  <span>Start Dự Án (Kick-off sang In-Project)</span>
                                </>
                              ) : (
                                <>
                                  <IconLock className="size-3.5" />
                                  <span>Cần đủ 4/4 Checklist & Tạm ứng Đợt 1 để Start</span>
                                </>
                              )}
                            </Button>
                          </div>
                        )}
                      </div>
                    </SheetContent>
                  </Sheet>

                  {/* ===================================================================== */}
                  {/* DRAWER 3: CHECKLIST BÀN GIAO & ĐÓNG DỰ ÁN                              */}
                  {/* ===================================================================== */}
                  <Sheet open={handoverDrawerOpen} onOpenChange={setHandoverDrawerOpen}>
                    <SheetContent className="w-full sm:!max-w-lg overflow-y-auto p-6">
                      <SheetHeader className="p-0 border-b border-slate-200 pb-4 pr-6">
                        <SheetTitle className="text-lg font-bold text-slate-900">
                          Bàn giao & Quyết toán Đóng dự án ({handoverReadyCount}/3)
                        </SheetTitle>
                        <SheetDescription className="text-sm text-slate-600">
                          Hoàn tất 3 bước bàn giao kỹ thuật, biên bản nghiệm thu và thu đủ công nợ/VAT trước khi khóa sổ dự án.
                        </SheetDescription>
                      </SheetHeader>

                      <div className="space-y-3 py-4 text-sm">
                        <label className="flex items-start gap-3 rounded-lg border border-slate-200 p-3.5 cursor-pointer hover:bg-slate-50">
                          <Checkbox
                            checked={contract.handover.sourceCodeDelivered}
                            disabled={contract.phase === "CLOSED" || updateContractMutation.isPending}
                            onCheckedChange={(v) =>
                              void handlePersistHandoverPatch(
                                { sourceCodeDelivered: Boolean(v) },
                                "Đã lưu trạng thái bàn giao mã nguồn vào cơ sở dữ liệu!"
                              )
                            }
                          />
                          <div>
                            <div className="font-semibold text-slate-900">
                              1. Đã bàn giao mã nguồn / Hệ thống vận hành chính thức
                            </div>
                            <div className="text-xs text-slate-500 mt-1">
                              Đã chuyển giao cho đầu mối kỹ thuật phía khách hàng.
                            </div>
                          </div>
                        </label>

                        <label className="flex items-start gap-3 rounded-lg border border-slate-200 p-3.5 cursor-pointer hover:bg-slate-50">
                          <Checkbox
                            checked={contract.handover.userGuideAndVideoDelivered}
                            disabled={contract.phase === "CLOSED" || updateContractMutation.isPending}
                            onCheckedChange={(v) =>
                              void handlePersistHandoverPatch(
                                { userGuideAndVideoDelivered: Boolean(v) },
                                "Đã lưu trạng thái bàn giao HDSD & Video vào cơ sở dữ liệu!"
                              )
                            }
                          />
                          <div>
                            <div className="font-semibold text-slate-900">
                              2. Đã bàn giao Tài liệu HDSD & Video Đào tạo
                            </div>
                            <div className="text-xs text-slate-500 mt-1">
                              Lưu trữ trong thư mục Tài liệu chia sẻ khách hàng.
                            </div>
                          </div>
                        </label>

                        <div className="rounded-lg border border-slate-200 p-3.5 space-y-2.5">
                          <label className="flex items-start gap-3 cursor-pointer">
                            <Checkbox
                              checked={contract.handover.signedAcceptanceScanUploaded}
                              disabled={contract.phase === "CLOSED" || updateContractMutation.isPending}
                              onCheckedChange={(v) =>
                                void handlePersistHandoverPatch(
                                  { signedAcceptanceScanUploaded: Boolean(v) },
                                  "Đã lưu trạng thái Biên bản nghiệm thu vào cơ sở dữ liệu!"
                                )
                              }
                            />
                            <div className="flex-1">
                              <div className="font-semibold text-slate-900">
                                3. Đã tải lên Bản Scan Biên Bản Nghiệm Thu Tổng Thể
                              </div>
                              <div className="text-xs text-slate-500 mt-1">
                                Mốc đã hoàn thành: {metrics.acceptedScopeCount}/{metrics.totalScopeCount} • Đợt đã thu:{" "}
                                {paidInstallmentCount}/{contract.installments.length}
                              </div>
                              {contract.handover.acceptanceScanFileName && (
                                <div className="text-xs text-emerald-700 font-medium mt-1">
                                  Tệp BBNT: {contract.handover.acceptanceScanFileName}
                                </div>
                              )}
                            </div>
                          </label>

                          <div className="pl-7 flex items-center gap-2">
                            <input
                              ref={bbntScanInputRef}
                              type="file"
                              accept=".pdf,image/*"
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0]
                                if (!file) return
                                try {
                                  const uploaded = await uploadScanMutation.mutateAsync({
                                    data: {
                                      file,
                                      contract_id: contract.id,
                                      category: "ACCEPTANCE",
                                    },
                                  })
                                  const fileData = uploaded?.data
                                  const fileUrl =
                                    fileData?.url ||
                                    (fileData?.file_id ? `/api/v1/files/${fileData.file_id}` : "")
                                  if (fileUrl) {
                                    const readableSize =
                                      file.size >= 1024 * 1024
                                        ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
                                        : `${Math.max(1, Math.round(file.size / 1024))} KB`
                                    await addDocumentMutation.mutateAsync({
                                      id: contract.id,
                                      data: {
                                        doc_type: "ACCEPTANCE",
                                        title: file.name,
                                        url: fileUrl,
                                        file_id: fileData?.file_id || null,
                                        file_size: readableSize,
                                      },
                                    })
                                  }
                                  await handlePersistHandoverPatch(
                                    {
                                      signedAcceptanceScanUploaded: true,
                                      acceptanceScanFileName: file.name,
                                    },
                                    `Đã lưu bản scan BBNT "${file.name}" vào cơ sở dữ liệu!`
                                  )
                                } catch {
                                  toast.error(`Không thể tải tệp "${file.name}" lên máy chủ`)
                                }
                                e.target.value = ""
                              }}
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={uploadScanMutation.isPending}
                              onClick={() => bbntScanInputRef.current?.click()}
                              className="h-7 text-xs gap-1.5"
                            >
                              <IconUpload className="size-3.5" />
                              {uploadScanMutation.isPending ? "Đang tải..." : "Tải lên Bản Scan BBNT (PDF/Ảnh)"}
                            </Button>
                          </div>
                        </div>

                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2 text-xs">
                          <div className="font-semibold text-slate-900">
                            Điều kiện mở khóa Đóng dự án (Gatekeeper #2)
                          </div>
                          <div className="space-y-1.5">
                            {[
                              {
                                ok: metrics.scopeAcceptancePercent === 100,
                                text: `100% Mốc đã Finish (${metrics.acceptedScopeCount}/${metrics.totalScopeCount})`,
                              },
                              {
                                ok: metrics.isHandoverComplete,
                                text: `Đủ 3/3 Checklist Bàn giao (${handoverReadyCount}/3)`,
                              },
                              {
                                ok: metrics.isAllInstallmentsPaid,
                                text: `Thu đủ 100% Đợt thanh toán (${paidInstallmentCount}/${contract.installments.length} PAID)`,
                              },
                              {
                                ok: metrics.isAllVatIssued,
                                text: "Xuất đủ 100% Hóa đơn VAT (Số HĐ + File)",
                              },
                              {
                                ok: metrics.isAllAmExpensesReimbursed,
                                text: metrics.isAllAmExpensesReimbursed
                                  ? "Tất toán 100% Sổ chi công tác AM (REIMBURSED)"
                                  : `Còn ${metrics.unreimbursedExpensesCount} khoản chi AM chưa REIMBURSED (chặn đóng)`,
                              },
                            ].map((cond, idx) => (
                              <div
                                key={idx}
                                className={cn(
                                  "flex items-center gap-2",
                                  cond.ok ? "text-emerald-700" : "text-red-700 font-medium"
                                )}
                              >
                                <span>{cond.ok ? "✓" : "✕"}</span>
                                <span>{cond.text}</span>
                              </div>
                            ))}
                          </div>
                          {!metrics.isAllAmExpensesReimbursed && (
                            <button
                              type="button"
                              onClick={() => {
                                setHandoverDrawerOpen(false)
                                setActiveScreen("am-expenses")
                              }}
                              className="text-xs font-semibold text-primary hover:underline pt-1"
                            >
                              Mở Sổ Chi Phí AM để Kế toán chốt hoàn ứng →
                            </button>
                          )}
                        </div>

                        <div className="pt-2">
                          <Button
                            size="sm"
                            disabled={
                              contract.phase === "CLOSED" ||
                              !metrics.canCloseProject ||
                              roleView === "PM" ||
                              closeContractMutation.isPending
                            }
                            onClick={async () => {
                              try {
                                await closeContractMutation.mutateAsync({
                                  id: contract.id,
                                  data: {
                                    kpi_bonus_split_percent: 50,
                                    handover: { ...contract.handover },
                                  },
                                })
                                invalidateCurrentContract()
                                toast.success(
                                  "Đã chốt quyết toán & Đóng sổ Dự án thành công!"
                                )
                                setHandoverDrawerOpen(false)
                              } catch (err) {
                                const axiosErr = err as {
                                  response?: {
                                    data?: { errors?: Array<{ message?: string }> }
                                  }
                                }
                                toast.error(
                                  axiosErr?.response?.data?.errors?.[0]?.message ||
                                  "Chưa đủ điều kiện Gatekeeper #2 để đóng dự án"
                                )
                              }
                            }}
                            className="w-full h-10 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white disabled:opacity-50"
                          >
                            {contract.phase === "CLOSED"
                              ? "✓ Dự án đã đóng & Quyết toán hoàn tất"
                              : !metrics.canCloseProject
                                ? "Chưa đủ 5 điều kiện Gatekeeper #2 để Đóng Dự Án"
                                : "Chốt Quyết Toán & Đóng Dự Án"}
                          </Button>
                        </div>
                      </div>
                    </SheetContent>
                  </Sheet>

              {/* ===================================================================== */}
              {/* DIALOG: + THÊM MỐC BÀN GIAO MỚI                                      */}
              {/* ===================================================================== */}
              <Dialog open={addScopeOpen} onOpenChange={setAddScopeOpen}>
                <DialogContent className="sm:max-w-lg">
                  <DialogHeader>
                    <DialogTitle className="text-base">
                      Thêm Mốc Bàn Giao Mới
                    </DialogTitle>
                    <DialogDescription className="text-xs">
                      Thiết lập 4 chỉ số (1. Trần tối đa • 2. Mức giao PM • 3. PM ước tính • 4. Thực tế) và người phụ trách cho Mốc.
                    </DialogDescription>
                  </DialogHeader>

                  <div className="grid grid-cols-2 gap-3 py-2 text-xs">
                    <div className="col-span-2">
                      <Label className="text-xs">Mã Mốc (VD: M4)</Label>
                      <Input
                        value={newScopeCode}
                        onChange={(e) => setNewScopeCode(e.target.value)}
                        placeholder={`M${contract.scopeItems.length + 1}`}
                        className="h-8 text-xs mt-1"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Từ ngày (Bắt đầu)</Label>
                      <Input
                        type="date"
                        value={newScopeStartDate}
                        onChange={(e) => setNewScopeStartDate(e.target.value)}
                        className="h-8 text-xs mt-1"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Đến ngày (Hạn bàn giao)</Label>
                      <Input
                        type="date"
                        value={newScopeDueDate}
                        onChange={(e) => setNewScopeDueDate(e.target.value)}
                        className="h-8 text-xs mt-1"
                      />
                    </div>
                    <div className="col-span-2">
                      <Label className="text-xs">Tên Mốc bàn giao *</Label>
                      <Input
                        value={newScopeTitle}
                        onChange={(e) => setNewScopeTitle(e.target.value)}
                        placeholder="VD: Giai đoạn 4 - Tích hợp ứng dụng di động & Nghiệm thu"
                        className="h-8 text-xs mt-1"
                      />
                    </div>
                    <div className="col-span-2">
                      <Label className="text-xs">Người phụ trách</Label>
                      <Select value={effectiveNewScopePic} onValueChange={setNewScopePic}>
                        <SelectTrigger className="h-8 text-xs mt-1">
                          <SelectValue placeholder="Chọn nhân sự phụ trách" />
                        </SelectTrigger>
                        <SelectContent>
                          {picDropdownOptions.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value} className="text-xs">
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="text-xs">1. Trần tối đa (Sếp cấp - ngày)</Label>
                      <Input
                        type="number"
                        value={newScopeLimitMd}
                        onChange={(e) => setNewScopeLimitMd(e.target.value)}
                        className="h-8 text-xs mt-1"
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-slate-900 font-semibold">
                        2. Mức giao PM (AM giao - ngày)
                      </Label>
                      <Input
                        type="number"
                        value={newScopeTargetMd}
                        onChange={(e) => setNewScopeTargetMd(e.target.value)}
                        className="h-8 text-xs mt-1"
                      />
                    </div>
                    <div className="col-span-2">
                      <Label className="text-xs">3. PM ước tính — gộp lập trình &amp; bàn giao (ngày)</Label>
                      <Input
                        type="number"
                        value={newScopeEstMd}
                        onChange={(e) => setNewScopeEstMd(e.target.value)}
                        className="h-8 text-xs mt-1"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Giá trị phân bổ (VNĐ)</Label>
                      <Input
                        type="number"
                        value={newScopePrice}
                        onChange={(e) => setNewScopePrice(e.target.value)}
                        className="h-8 text-xs mt-1"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Thuế suất VAT</Label>
                      <Select
                        value={newScopeVat}
                        onValueChange={(v) => setNewScopeVat(v as VatCategory)}
                      >
                        <SelectTrigger className="h-8 text-xs mt-1">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="VAT_10" className="text-xs">
                            VAT 10%
                          </SelectItem>
                          <SelectItem value="VAT_8" className="text-xs">
                            VAT 8%
                          </SelectItem>
                          <SelectItem value="NON_VAT" className="text-xs">
                            Không chịu thuế (0%)
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <DialogFooter>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setAddScopeOpen(false)}
                    >
                      Hủy
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleCreateScopeItem}
                      className="bg-slate-900 hover:bg-slate-800 text-white"
                    >
                      Tạo Mốc bàn giao
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              {/* ===================================================================== */ }
              {/* DIALOG: GẮN NHÃN TAG TỰ DO CHO DỰ ÁN                                  */ }
              {/* ===================================================================== */ }
              <Dialog open={tagModalOpen} onOpenChange={setTagModalOpen}>
                <DialogContent className="sm:max-w-md">
                  <DialogHeader>
                    <DialogTitle className="text-base">
                      Nhãn Cảnh Báo Dự Án ({contract.contractCode})
                    </DialogTitle>
                  </DialogHeader>
                  <div className="space-y-3 py-2 text-xs">
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_TAG_SUGGESTIONS.map((tag) => {
                        const active = (contract.amCustomTags || []).includes(tag)
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => {
                              const currentTags = contract.amCustomTags || []
                              const nextTags = active
                                ? currentTags.filter((t) => t !== tag)
                                : Array.from(new Set([...currentTags, tag]))
                              void handleUpdateCustomTags(
                                nextTags,
                                active ? `Đã gỡ nhãn [${tag}]` : `Đã gắn nhãn [${tag}]`
                              )
                            }}
                            className={cn(
                              "px-2.5 py-1 rounded border text-xs font-medium",
                              active
                                ? "bg-slate-900 text-white border-slate-900"
                                : "bg-slate-50 text-slate-700 border-slate-200"
                            )}
                          >
                            {active ? `✓ ${tag}` : `+ ${tag}`}
                          </button>
                        )
                      })}
                    </div>
                    <div className="flex items-center gap-2 pt-2 border-t">
                      <Input
                        value={newTagDraft}
                        onChange={(e) => setNewTagDraft(e.target.value)}
                        placeholder="Nhập nhãn khác..."
                        className="h-8 text-xs"
                      />
                      <Button
                        size="sm"
                        className="h-8 text-xs bg-slate-900 hover:bg-slate-800 text-white"
                        onClick={() => {
                          if (!newTagDraft.trim()) return
                          const nextTag = newTagDraft.trim()
                          const nextTags = Array.from(
                            new Set([...(contract.amCustomTags || []), nextTag])
                          )
                          void handleUpdateCustomTags(nextTags, `Đã gắn nhãn [${nextTag}]`)
                          setNewTagDraft("")
                        }}
                      >
                        Thêm
                      </Button>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>

              {/* DIALOG: + LOG MD NHANH 1-CLICK TỪ DÒNG MỐC */ }
              <Dialog
                open={Boolean(quickLogScope)}
                onOpenChange={(open) => !open && setQuickLogScopeId(null)}
              >
                <DialogContent className="sm:max-w-md">
                  {quickLogScope &&
                    (() => {
                      const four = getMilestoneFourMetrics(quickLogScope, contract)
                      return (
                        <>
                          <DialogHeader>
                            <DialogTitle className="text-base">
                              Cập nhật nhanh Ngày công — {quickLogScope.code}
                            </DialogTitle>
                            <DialogDescription className="text-xs">
                              {quickLogScope.title} • Hiện tại:{" "}
                              <strong className="text-slate-900">
                                {four.realMandays} /{" "}
                                {roleView === "PM"
                                  ? `${four.targetMandays} ngày (Giao PM)`
                                  : `${four.limitMandays} ngày (Trần)`}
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
                                <Label className="text-xs text-slate-700">
                                  Ngày ghi nhận
                                </Label>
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
                                  if (e.key === "Enter") void handleSubmitQuickLog()
                                }}
                                placeholder="VD: Hoàn thiện API thanh toán & kiểm thử UAT..."
                                className="h-9 text-sm mt-1"
                              />
                            </div>
                          </div>

                          <DialogFooter>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setQuickLogScopeId(null)}
                            >
                              Hủy
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              disabled={logMandaysMutation.isPending}
                              onClick={() => void handleSubmitQuickLog()}
                              className="bg-[#0f234a] hover:bg-[#163468] text-white"
                            >
                              {logMandaysMutation.isPending
                                ? "Đang lưu..."
                                : `Xác nhận +${quickLogDeltaMd || 0} ngày`}
                            </Button>
                          </DialogFooter>
                        </>
                      )
                    })()}
                </DialogContent>
              </Dialog>

              {/* DIALOG: SỬA THÔNG TIN CHUNG DỰ ÁN (TÊN HĐ, PM TỔNG, HẠN KẾT THÚC, LINK DRIVE) */}
              <Dialog open={editProjectOpen} onOpenChange={setEditProjectOpen}>
                <DialogContent className="sm:max-w-lg">
                  <DialogHeader>
                    <DialogTitle className="text-base">
                      Sửa thông tin chung dự án — {contract.contractCode}
                    </DialogTitle>
                    <DialogDescription className="text-xs">
                      Cập nhật tên hợp đồng, PM tổng phụ trách, hạn hoàn thành dự kiến và thư mục Google Drive. Mọi thay đổi được ghi Audit Log tự động.
                    </DialogDescription>
                  </DialogHeader>

                  <div className="space-y-4 py-2 text-xs">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold text-slate-700">
                        Tên Hợp đồng / Dự án <span className="text-red-500">*</span>
                      </Label>
                      <Input
                        value={editProjectName}
                        onChange={(e) => setEditProjectName(e.target.value)}
                        placeholder="VD: Hệ thống ERP Quản trị Sản xuất & Kho"
                        className="h-9 text-sm"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">
                          PM Tổng phụ trách
                        </Label>
                        <Select
                          value={editProjectPmId || "__UNASSIGNED__"}
                          onValueChange={setEditProjectPmId}
                        >
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue placeholder="Chọn PM phụ trách" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__UNASSIGNED__">
                              Chưa phân công PM
                            </SelectItem>
                            {realUserOptions
                              .filter((u) => isUuidString(u.id))
                              .map((u) => (
                                <SelectItem key={u.id} value={u.id}>
                                  {u.label}
                                </SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">
                          Ngày bắt đầu dự án
                        </Label>
                        <Input
                          type="date"
                          value={editProjectStartDate}
                          onChange={(e) => setEditProjectStartDate(e.target.value)}
                          className="h-9 text-xs tabular-nums"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">
                          Hạn hoàn thành dự kiến
                        </Label>
                        <Input
                          type="date"
                          value={editProjectEndDate}
                          onChange={(e) => setEditProjectEndDate(e.target.value)}
                          className="h-9 text-xs tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2 space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">
                          Link thư mục Google Drive gốc
                        </Label>
                        <div className="flex items-center gap-1.5">
                          <Input
                            value={editProjectDriveUrl}
                            onChange={(e) => setEditProjectDriveUrl(e.target.value)}
                            placeholder="https://drive.google.com/drive/folders/..."
                            className="h-9 text-xs"
                          />
                          {/^https?:\/\//i.test(editProjectDriveUrl.trim()) && (
                            <a
                              href={editProjectDriveUrl.trim()}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                              title="Mở link Google Drive trong tab mới"
                            >
                              <IconExternalLink className="size-4" />
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">
                          Chu kỳ Check-in (ngày)
                        </Label>
                        <Input
                          type="number"
                          min={1}
                          max={30}
                          value={editProjectCycleDays}
                          onChange={(e) => setEditProjectCycleDays(e.target.value)}
                          className="h-9 text-xs tabular-nums"
                        />
                      </div>
                    </div>
                  </div>

                  <DialogFooter className="gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setEditProjectOpen(false)}
                    >
                      Hủy
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={updateContractMutation.isPending}
                      onClick={() => void handleSaveProjectInfo()}
                      className="bg-[#0f234a] hover:bg-[#163468] text-white"
                    >
                      {updateContractMutation.isPending
                        ? "Đang lưu..."
                        : "Lưu thay đổi"}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              {/* DIALOG: XUẤT / SỬA HÓA ĐƠN VAT TRỰC TIẾP TRONG TAB 3 */}
              <Dialog
                open={Boolean(issuingVatInstallment)}
                onOpenChange={(open) => {
                  if (!open) {
                    setIssuingVatInstallment(null)
                    setInstVatFileIdDraft(null)
                  }
                }}
              >
                <DialogContent className="sm:max-w-md">
                  <DialogHeader>
                    <DialogTitle className="text-base">
                      {issuingVatInstallment?.vatInvoiceStatus === "ISSUED"
                        ? "Cập nhật Hóa đơn VAT"
                        : "Xuất Hóa đơn VAT"}
                    </DialogTitle>
                    <DialogDescription className="text-xs">
                      {issuingVatInstallment
                        ? `${issuingVatInstallment.name} • Giá trị đợt: ${formatMoney(issuingVatInstallment.amount)}`
                        : "Cập nhật số hóa đơn và bản PDF hóa đơn VAT cho đợt thanh toán."}
                    </DialogDescription>
                  </DialogHeader>

                  {issuingVatInstallment && (
                    <div className="space-y-4 py-2 text-xs">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-slate-700">
                          Trạng thái hóa đơn VAT
                        </Label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setInstVatStatusDraft("ISSUED")}
                            className={cn(
                              "rounded-lg border px-3 py-2 text-left transition-colors",
                              instVatStatusDraft === "ISSUED"
                                ? "border-emerald-600 bg-emerald-50 text-emerald-900 font-semibold"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                            )}
                          >
                            <div className="text-xs">✓ Đã xuất hóa đơn</div>
                            <div className="text-[11px] font-normal opacity-80 mt-0.5">
                              Có số hóa đơn &amp; file PDF
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => setInstVatStatusDraft("SENT_TO_ACCOUNTANT")}
                            className={cn(
                              "rounded-lg border px-3 py-2 text-left transition-colors",
                              instVatStatusDraft === "SENT_TO_ACCOUNTANT"
                                ? "border-blue-600 bg-blue-50 text-blue-900 font-semibold"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                            )}
                          >
                            <div className="text-xs">Gửi Kế toán xuất</div>
                            <div className="text-[11px] font-normal opacity-80 mt-0.5">
                              Đẩy sang hàng đợi VAT
                            </div>
                          </button>
                        </div>
                      </div>

                      {instVatStatusDraft === "ISSUED" && (
                        <>
                          <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-slate-700">
                              Số hóa đơn VAT <span className="text-red-500">*</span>
                            </Label>
                            <Input
                              value={instVatNumberDraft}
                              onChange={(e) => setInstVatNumberDraft(e.target.value)}
                              placeholder="VD: HD-0001289"
                              className="h-9 text-sm font-medium"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <Label className="text-xs font-semibold text-slate-700">
                              Tệp PDF / Ảnh hóa đơn VAT
                            </Label>
                            <input
                              ref={instVatFileInputRef}
                              type="file"
                              accept=".pdf,.png,.jpg,.jpeg"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0]
                                if (file) void handleUploadInstallmentVatFile(file)
                                e.target.value = ""
                              }}
                            />
                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={uploadScanMutation.isPending}
                                onClick={() => instVatFileInputRef.current?.click()}
                                className="h-9 gap-1.5 shrink-0"
                              >
                                <IconUpload className="size-3.5" />
                                {uploadScanMutation.isPending
                                  ? "Đang tải..."
                                  : "Tải file PDF/Ảnh"}
                              </Button>
                              <Input
                                value={instVatUrlDraft}
                                onChange={(e) => {
                                  setInstVatUrlDraft(e.target.value)
                                  setInstVatFileIdDraft(null)
                                }}
                                placeholder="Hoặc dán link file hóa đơn..."
                                className="h-9 text-xs"
                              />
                            </div>
                            {instVatUrlDraft.trim() &&
                              (instVatUrlDraft.trim().startsWith("/") ||
                                /^https?:\/\//i.test(instVatUrlDraft.trim())) && (
                                <a
                                  href={instVatUrlDraft.trim()}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline pt-0.5"
                                >
                                  <IconExternalLink className="size-3" />
                                  Mở xem tệp hóa đơn hiện tại
                                </a>
                              )}
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  <DialogFooter className="gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setIssuingVatInstallment(null)
                        setInstVatFileIdDraft(null)
                      }}
                    >
                      Hủy
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={
                        updateInstallmentVatMutation.isPending ||
                        uploadScanMutation.isPending
                      }
                      onClick={() => void handleConfirmInstallmentVat()}
                      className="bg-[#0f234a] hover:bg-[#163468] text-white"
                    >
                      {updateInstallmentVatMutation.isPending
                        ? "Đang lưu..."
                        : instVatStatusDraft === "ISSUED"
                          ? "Lưu Hóa đơn VAT"
                          : "Gửi Kế toán"}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              {/* DIALOG: SỬA % THUẾ VAT CỦA TỪNG HỢP ĐỒNG (AM / KẾ TOÁN / BOD / ADMIN) */ }
              <Dialog open={vatModalOpen} onOpenChange={setVatModalOpen}>
                <DialogContent className="sm:max-w-md">
                  <DialogHeader>
                    <DialogTitle className="text-base">
                      Chỉnh sửa % Thuế VAT — {contract.contractCode}
                    </DialogTitle>
                    <DialogDescription className="text-xs">
                      Thay đổi thuế suất VAT sẽ tự động tính lại Tổng giá trị hợp đồng, Tiền thuế các đợt thanh toán, Credit Y và Đơn giá 1 MD động của dự án.
                    </DialogDescription>
                  </DialogHeader>
                  {(() => {
                    const parsedRate = Math.min(100, Math.max(0, Number(vatRateDraft) || 0))
                    const totalBeforeVat = contract.scopeItems.reduce(
                      (s, item) => s + Math.max(0, Number(item.amountBeforeVat || 0)),
                      0
                    )
                    const previewVatTax = Number(
                      ((totalBeforeVat * parsedRate) / 100).toFixed(2)
                    )
                    const previewBaseTotal = Number(
                      (totalBeforeVat + previewVatTax).toFixed(2)
                    )
                    const previewRisk = Number(
                      ((previewBaseTotal * (contract.riskReservePercent || 0)) / 100).toFixed(2)
                    )
                    const previewCreditY = Math.max(
                      0,
                      previewBaseTotal -
                      (contract.fixedCostAllocation +
                        contract.salesCommissionAmount +
                        previewRisk)
                    )
                    const totalLimitMd = metrics.totalMaxMandays
                    const previewMdRate =
                      totalLimitMd > 0 && previewCreditY > 0
                        ? Number((previewCreditY / totalLimitMd).toFixed(2))
                        : 0

                    return (
                      <div className="space-y-4 py-2 text-xs">
                        <div className="space-y-2">
                          <Label className="text-xs font-semibold">
                            Chọn nhanh hoặc nhập % thuế VAT (0% – 100%)
                          </Label>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {[0, 5, 8, 10].map((pct) => (
                              <button
                                key={pct}
                                type="button"
                                onClick={() => setVatRateDraft(String(pct))}
                                className={cn(
                                  "rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors",
                                  parsedRate === pct
                                    ? "bg-slate-900 text-white border-slate-900"
                                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                                )}
                              >
                                {pct === 0 ? "0% (Không VAT)" : `${pct}%`}
                              </button>
                            ))}
                          </div>
                          <div className="relative w-32 pt-1">
                            <Input
                              type="number"
                              min={0}
                              max={100}
                              step={0.5}
                              value={vatRateDraft}
                              onChange={(e) => setVatRateDraft(e.target.value)}
                              className="h-9 pr-7 text-sm font-semibold tabular-nums"
                            />
                            <span className="absolute right-2.5 top-[56%] -translate-y-1/2 text-slate-500 font-medium">
                              %
                            </span>
                          </div>
                        </div>

                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                          <div className="flex justify-between">
                            <span className="text-slate-600">Tổng giá trị trước thuế (các Mốc):</span>
                            <strong className="tabular-nums text-slate-900">
                              {formatMoney(totalBeforeVat)}
                            </strong>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-600">Tiền thuế VAT ({parsedRate}%):</span>
                            <strong className="tabular-nums text-slate-900">
                              {formatMoney(previewVatTax)}
                            </strong>
                          </div>
                          <div className="flex justify-between border-t border-slate-200 pt-1.5">
                            <span className="text-slate-700 font-medium">Tổng giá trị HĐ sau thuế:</span>
                            <strong className="tabular-nums text-primary">
                              {formatMoney(previewBaseTotal)}
                            </strong>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-600">Credit Y dự kiến:</span>
                            <strong className="tabular-nums text-emerald-700">
                              {formatMoney(previewCreditY)}
                            </strong>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-600">
                              Đơn giá 1 MD mới ({totalLimitMd} MD):
                            </span>
                            <strong className="tabular-nums text-slate-900">
                              {formatMoney(previewMdRate)} / MD
                            </strong>
                          </div>
                        </div>

                        <DialogFooter>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setVatModalOpen(false)}
                          >
                            Hủy
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={updateContractMutation.isPending}
                            className="bg-slate-900 hover:bg-slate-800 text-white"
                            onClick={async () => {
                              try {
                                await updateContractMutation.mutateAsync({
                                  id: contract.id,
                                  data: { vat_rate_percent: parsedRate },
                                })
                                invalidateCurrentContract()
                                toast.success(
                                  `Đã cập nhật thuế suất VAT hợp đồng thành ${parsedRate}%!`
                                )
                                setVatModalOpen(false)
                              } catch (err) {
                                const axiosErr = err as {
                                  response?: {
                                    data?: { errors?: Array<{ message?: string }> }
                                  }
                                }
                                toast.error(
                                  axiosErr?.response?.data?.errors?.[0]?.message ||
                                  "Không thể cập nhật thuế suất VAT"
                                )
                              }
                            }}
                          >
                            {updateContractMutation.isPending
                              ? "Đang lưu..."
                              : `Lưu Thuế VAT (${parsedRate}%)`}
                          </Button>
                        </DialogFooter>
                      </div>
                    )
                  })()}
                </DialogContent>
              </Dialog>
        </div >
      )
}
