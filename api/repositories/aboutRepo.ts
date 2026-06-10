import { JsonDb } from './jsonDb.js'
import type { AboutContent } from './types.js'

const FILE = 'about.json'

function fallback(): AboutContent {
  return {
    displayName: 'Catalyst',
    bio: '这里可以写一段简短介绍：你关注的方向、写作主题、希望读者从这里带走什么。',
    tags: ['Backend', 'Frontend', 'AI'],
    imageUrl: '',
    githubUrl: 'https://github.com/',
    websiteUrl: 'https://example.com',
    updatedAt: new Date().toISOString(),
  }
}

export class AboutRepo {
  constructor(private db = new JsonDb()) {}

  async get(): Promise<AboutContent> {
    const data = await this.db.read<AboutContent>(FILE, fallback())
    return {
      displayName: typeof data.displayName === 'string' && data.displayName.trim() ? data.displayName.trim() : fallback().displayName,
      bio: typeof data.bio === 'string' && data.bio.trim() ? data.bio.trim() : fallback().bio,
      tags: Array.isArray(data.tags)
        ? data.tags.map(String).map(s => s.trim()).filter(Boolean).slice(0, 12)
        : fallback().tags,
      imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl.trim() : fallback().imageUrl,
      githubUrl: typeof data.githubUrl === 'string' ? data.githubUrl.trim() : fallback().githubUrl,
      websiteUrl: typeof data.websiteUrl === 'string' ? data.websiteUrl.trim() : fallback().websiteUrl,
      updatedAt: typeof data.updatedAt === 'string' && data.updatedAt ? data.updatedAt : fallback().updatedAt,
    }
  }

  async save(input: Partial<AboutContent>): Promise<AboutContent> {
    const current = await this.get()
    const next: AboutContent = {
      displayName:
        typeof input.displayName === 'string' && input.displayName.trim() ? input.displayName.trim() : current.displayName,
      bio: typeof input.bio === 'string' && input.bio.trim() ? input.bio.trim() : current.bio,
      tags: Array.isArray(input.tags)
        ? input.tags.map(String).map(s => s.trim()).filter(Boolean).slice(0, 12)
        : current.tags,
      imageUrl: typeof input.imageUrl === 'string' ? input.imageUrl.trim() : current.imageUrl,
      githubUrl: typeof input.githubUrl === 'string' ? input.githubUrl.trim() : current.githubUrl,
      websiteUrl: typeof input.websiteUrl === 'string' ? input.websiteUrl.trim() : current.websiteUrl,
      updatedAt: new Date().toISOString(),
    }
    await this.db.write(FILE, next)
    return next
  }
}
