import type { Response } from 'express'

export type ApiSuccess<T> = { code: 0; msg: 'success'; data: T }
export type ApiFail = { code: number; msg: string; data?: unknown }
export type ApiResponse<T> = ApiSuccess<T> | ApiFail

export function ok<T>(res: Response, data: T): void {
  const body: ApiSuccess<T> = { code: 0, msg: 'success', data }
  res.status(200).json(body)
}

export function fail(
  res: Response,
  code: number,
  msg: string,
  status = 400,
  data?: unknown,
): void {
  const body: ApiFail = { code, msg, data }
  res.status(status).json(body)
}
