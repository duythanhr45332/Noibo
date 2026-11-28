import { useMutation, useQuery } from "@tanstack/react-query"
import { customAxiosInstance } from "@/lib/api/axios-instance"

export interface AmManualTaskDto {
  task_id: string
  contract_id: string | null
  label: string
  assignee_name: string
  is_done: boolean
  completed_at?: string | null
  created_by?: string | null
  created_by_name?: string | null
  created_at?: string
  updated_at?: string
}

interface AmManualTaskListResponse {
  success: boolean
  data: AmManualTaskDto[]
}

interface AmManualTaskSingleResponse {
  success: boolean
  data: AmManualTaskDto
}

export interface CreateContractInstallmentBody {
  label: string
  percentage?: number
  amount_total: number
  due_date?: string | null
  trigger_type?: "ADVANCE" | "MILESTONE" | "UPSELL" | "FINAL"
  linked_milestone_ids?: string[]
}

export const AM_TASKS_QUERY_KEY = ["/api/v1/am-tasks"] as const

export function useGetApiV1AmTasks(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: AM_TASKS_QUERY_KEY,
    queryFn: ({ signal }) =>
      customAxiosInstance<AmManualTaskListResponse>({
        url: "/api/v1/am-tasks",
        method: "GET",
        signal,
      }),
    enabled: options?.enabled ?? true,
  })
}

export function usePostApiV1AmTasks() {
  return useMutation({
    mutationFn: (data: {
      contract_id?: string | null
      label: string
      assignee_name?: string
    }) =>
      customAxiosInstance<AmManualTaskSingleResponse>({
        url: "/api/v1/am-tasks",
        method: "POST",
        headers: { "Content-Type": "application/json" },
        data,
      }),
  })
}

export function usePatchApiV1AmTasksId() {
  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string
      data: {
        label?: string
        assignee_name?: string
        contract_id?: string | null
        is_done?: boolean
      }
    }) =>
      customAxiosInstance<AmManualTaskSingleResponse>({
        url: `/api/v1/am-tasks/${id}`,
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        data,
      }),
  })
}

export function useDeleteApiV1AmTasksId() {
  return useMutation({
    mutationFn: ({ id }: { id: string }) =>
      customAxiosInstance<{ success: boolean }>({
        url: `/api/v1/am-tasks/${id}`,
        method: "DELETE",
      }),
  })
}

export function usePostApiV1ContractsIdInstallments() {
  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string
      data: CreateContractInstallmentBody
    }) =>
      customAxiosInstance<{ success: boolean; data: Record<string, unknown> }>({
        url: `/api/v1/contracts/${id}/installments`,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        data,
      }),
  })
}
