import fs from 'fs/promises'
import path from 'path'

export type JsonValue = null | boolean | number | string | JsonValue[] | { [k: string]: JsonValue }

let writeChain = Promise.resolve()

async function ensureDir(dir: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true })
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function readJsonFile<T extends JsonValue>(filePath: string, fallback: T): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const raw = await fs.readFile(filePath, 'utf-8')
      return JSON.parse(raw) as T
    } catch (error) {
      const code = typeof error === 'object' && error && 'code' in error ? String((error as { code?: string }).code) : ''

      if (code === 'ENOENT') {
        if (attempt < 2) {
          await sleep(20)
          continue
        }
        return fallback
      }

      if (code === 'EBUSY' || code === 'EPERM' || error instanceof SyntaxError) {
        if (attempt < 2) {
          await sleep(20)
          continue
        }
      }

      throw error
    }
  }

  return fallback
}

async function writeJsonFile<T extends JsonValue>(filePath: string, data: T): Promise<void> {
  const dir = path.dirname(filePath)
  await ensureDir(dir)

  const tmpPath = `${filePath}.tmp`
  const raw = JSON.stringify(data, null, 2)
  await fs.writeFile(tmpPath, raw, 'utf-8')
  await fs.rename(tmpPath, filePath)
}

export class JsonDb {
  private baseDir: string

  constructor(baseDir = path.join(process.cwd(), 'data')) {
    this.baseDir = baseDir
  }

  path(fileName: string): string {
    return path.join(this.baseDir, fileName)
  }

  read<T extends JsonValue>(fileName: string, fallback: T): Promise<T> {
    return writeChain.then(() => readJsonFile(this.path(fileName), fallback))
  }

  write<T extends JsonValue>(fileName: string, data: T): Promise<void> {
    writeChain = writeChain.then(() => writeJsonFile(this.path(fileName), data))
    return writeChain
  }
}
