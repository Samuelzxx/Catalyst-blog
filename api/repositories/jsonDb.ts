import fs from 'fs/promises'
import path from 'path'

type JsonValue = null | boolean | number | string | JsonValue[] | { [k: string]: JsonValue }

let writeChain = Promise.resolve()

async function ensureDir(dir: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true })
}

async function readJsonFile<T extends JsonValue>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(filePath, 'utf-8')
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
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
    return readJsonFile(this.path(fileName), fallback)
  }

  write<T extends JsonValue>(fileName: string, data: T): Promise<void> {
    writeChain = writeChain.then(() => writeJsonFile(this.path(fileName), data))
    return writeChain
  }
}

