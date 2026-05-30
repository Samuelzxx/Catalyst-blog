import { nanoid } from 'nanoid'
import { JsonDb } from './jsonDb.js'
import type { Post } from './types.js'

const POSTS_FILE = 'posts.json'

function nowIso(): string {
  return new Date().toISOString()
}

function normalizeTag(tag: string): string {
  return tag.trim().toLowerCase()
}

export class PostsRepo {
  private db: JsonDb

  constructor(db = new JsonDb()) {
    this.db = db
  }

  async list(): Promise<Post[]> {
    return this.db.read<Post[]>(POSTS_FILE, [])
  }

  async listPublic(params: { q?: string; tag?: string }): Promise<Post[]> {
    const posts = await this.list()
    const q = params.q?.trim().toLowerCase()
    const tag = params.tag?.trim().toLowerCase()

    return posts
      .filter(p => !p.deleted && p.publishedAt)
      .filter(p => {
        if (!q) return true
        return (
          p.title.toLowerCase().includes(q) ||
          p.excerpt.toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q)
        )
      })
      .filter(p => {
        if (!tag) return true
        return p.tags.map(normalizeTag).includes(tag)
      })
      .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))
  }

  async listAdmin(): Promise<Post[]> {
    const posts = await this.list()
    return posts
      .filter(p => !p.deleted)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }

  async getBySlug(slug: string): Promise<Post | null> {
    const posts = await this.list()
    return posts.find(p => p.slug === slug && !p.deleted) ?? null
  }

  async getById(id: string): Promise<Post | null> {
    const posts = await this.list()
    return posts.find(p => p.id === id && !p.deleted) ?? null
  }

  async create(input: {
    authorId: string
    title: string
    slug: string
    excerpt: string
    contentMd: string
    tags: string[]
    publishedAt: string | null
  }): Promise<Post> {
    const posts = await this.list()
    const now = nowIso()

    const post: Post = {
      id: nanoid(),
      authorId: input.authorId,
      title: input.title,
      slug: input.slug,
      excerpt: input.excerpt,
      contentMd: input.contentMd,
      tags: input.tags,
      publishedAt: input.publishedAt,
      views: 0,
      createdAt: now,
      updatedAt: now,
      deleted: false,
    }

    await this.db.write(POSTS_FILE, [...posts, post])
    return post
  }

  async update(
    id: string,
    patch: Partial<Pick<Post, 'title' | 'slug' | 'excerpt' | 'contentMd' | 'tags' | 'publishedAt'>>,
  ): Promise<Post> {
    const posts = await this.list()
    const idx = posts.findIndex(p => p.id === id && !p.deleted)
    if (idx === -1) {
      throw new Error('NOT_FOUND')
    }

    const now = nowIso()
    const updated: Post = {
      ...posts[idx],
      ...patch,
      updatedAt: now,
    }

    const next = posts.slice()
    next[idx] = updated
    await this.db.write(POSTS_FILE, next)
    return updated
  }

  async softDelete(id: string): Promise<void> {
    const posts = await this.list()
    const idx = posts.findIndex(p => p.id === id && !p.deleted)
    if (idx === -1) {
      throw new Error('NOT_FOUND')
    }

    const next = posts.slice()
    next[idx] = { ...next[idx], deleted: true, updatedAt: nowIso() }
    await this.db.write(POSTS_FILE, next)
  }

  async incViewsBySlug(slug: string): Promise<Post | null> {
    const posts = await this.list()
    const idx = posts.findIndex(p => p.slug === slug && !p.deleted)
    if (idx === -1) return null

    const next = posts.slice()
    next[idx] = { ...next[idx], views: (next[idx].views ?? 0) + 1, updatedAt: nowIso() }
    await this.db.write(POSTS_FILE, next)
    return next[idx]
  }

  async isSlugTaken(slug: string, ignoreId?: string): Promise<boolean> {
    const posts = await this.list()
    return posts.some(p => !p.deleted && p.slug === slug && p.id !== ignoreId)
  }
}

