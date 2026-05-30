import { useAuthStore } from '@/stores/authStore'

export type ApiSuccess<T> = { code: 0; msg: 'success'; data: T }
export type ApiFail = { code: number; msg: string; data?: unknown }
export type ApiResponse<T> = ApiSuccess<T> | ApiFail

export async function apiFetch<T>(input: string, init?: RequestInit): Promise<T> {
  const token = useAuthStore.getState().token
  const headers = new Headers(init?.headers)
  headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const resp = await fetch(input, { ...init, headers, credentials: 'include' })
  const data = (await resp.json()) as ApiResponse<T>

  if (!resp.ok || data.code !== 0) {
    const msg = 'msg' in data ? data.msg : '请求失败'
    throw new Error(msg)
  }

  return (data as ApiSuccess<T>).data
}
