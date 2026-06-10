import { useAuthStore } from '@/stores/authStore'

export type ApiSuccess<T> = { code: 0; msg: 'success'; data: T }
export type ApiFail = { code: number; msg: string; data?: unknown }
export type ApiResponse<T> = ApiSuccess<T> | ApiFail

export class ApiError extends Error {
  status: number
  code?: number
  data?: unknown

  constructor(message: string, options?: { status?: number; code?: number; data?: unknown }) {
    super(message)
    this.name = 'ApiError'
    this.status = options?.status ?? 500
    this.code = options?.code
    this.data = options?.data
  }
}

export async function apiFetch<T>(input: string, init?: RequestInit): Promise<T> {
  const token = useAuthStore.getState().token
  const headers = new Headers(init?.headers)
  if (!headers.has('Content-Type') && init?.body !== undefined) {
    headers.set('Content-Type', 'application/json')
  }
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const resp = await fetch(input, { ...init, headers, credentials: 'include' })
  let data: ApiResponse<T> | null = null

  try {
    data = (await resp.json()) as ApiResponse<T>
  } catch {
    if (!resp.ok) {
      throw new ApiError('请求失败', { status: resp.status })
    }
    throw new ApiError('响应格式错误', { status: resp.status })
  }

  if (!resp.ok || data.code !== 0) {
    const msg = 'msg' in data ? data.msg : '请求失败'
    throw new ApiError(msg, {
      status: resp.status,
      code: 'code' in data ? data.code : undefined,
      data: 'data' in data ? data.data : undefined,
    })
  }

  return (data as ApiSuccess<T>).data
}
