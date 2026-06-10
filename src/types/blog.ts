export type PostListItem = {
  id: string
  title: string
  slug: string
  excerpt: string
  tags: string[]
  publishedAt: string | null
  views: number
}

export type PostDetail = PostListItem & {
  contentMd: string
  createdAt: string
  updatedAt: string
}

export type AdminPost = {
  id: string
  authorId: string
  title: string
  slug: string
  excerpt: string
  contentMd: string
  tags: string[]
  publishedAt: string | null
  views: number
  createdAt: string
  updatedAt: string
  deleted: boolean
}

export type ChatMessage = { role: 'user' | 'assistant'; content: string }

export type PrivateMessage = {
  id: string
  fromUserId: string | null
  fromName: string
  toUserId: string
  toName?: string
  content: string
  createdAt: string
  readAt: string | null
}

export type AboutContent = {
  displayName: string
  bio: string
  tags: string[]
  imageUrl: string
  githubUrl: string
  websiteUrl: string
  updatedAt: string
}
