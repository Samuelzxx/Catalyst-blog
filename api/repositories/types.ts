export type UserRole = 'owner' | 'admin' | 'user'

export type User = {
  id: string
  username: string
  email: string
  passwordHash: string
  role: UserRole
  emailVerified: boolean
  emailVerifyTokenHash: string | null
  emailVerifyExpiresAt: string | null
  passwordResetTokenHash: string | null
  passwordResetExpiresAt: string | null
  mutedUntil: string | null
  createdAt: string
}

export type Post = {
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

export type PostReactionVote = 'up' | 'question' | 'down' | null

export type PostReaction = {
  id: string
  postId: string
  userId: string
  vote: PostReactionVote
  favorite: boolean
  createdAt: string
  updatedAt: string
}

export type CommentReactionVote = 'up' | 'down' | null

export type Comment = {
  id: string
  postId: string
  authorId: string
  parentId: string | null
  content: string
  deletedAt: string | null
  upUserIds: string[]
  downUserIds: string[]
  createdAt: string
  updatedAt: string
}

export type PrivateMessage = {
  id: string
  fromUserId: string | null
  fromName: string
  toUserId: string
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

export type GameScoreEntry = {
  id: string
  userId: string
  gameKey: string
  score: number
  createdAt: string
  updatedAt: string
}
