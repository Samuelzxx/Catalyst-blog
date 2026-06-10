/**
 * This is a API server
 */

import express, {
  type Request,
  type Response,
} from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import cookieParser from 'cookie-parser'
import path from 'path'
import v1Routes from './routes/v1/index.js'
import { ok, fail } from './lib/apiResponse.js'
import { UsersRepo } from './repositories/usersRepo.js'

// load env
dotenv.config()

const app: express.Application = express()

void new UsersRepo().ensureOwnerFromEnv()

const corsOrigin = process.env.CORS_ORIGIN || true
app.use(
  cors({
    origin: corsOrigin === 'true' ? true : corsOrigin,
    credentials: true,
  }),
)
app.use(cookieParser())
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true, limit: '10mb' }))
app.use('/uploads', express.static(path.join(process.cwd(), 'data', 'uploads')))

/**
 * API Routes
 */
app.use('/api/v1', v1Routes)

/**
 * health
 */
app.use(
  '/api/health',
  (_req: Request, res: Response): void => {
    ok(res, { ok: true })
  },
)

/**
 * error handler middleware
 */
app.use((_error: Error, _req: Request, res: Response) => {
  fail(res, 50000, 'Server internal error', 500)
})

/**
 * 404 handler
 */
app.use((_req: Request, res: Response) => {
  fail(res, 40400, 'API not found', 404)
})

export default app
