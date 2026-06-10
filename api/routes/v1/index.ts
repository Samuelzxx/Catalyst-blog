import { Router } from 'express'
import auth from './auth.js'
import users from './users.js'
import posts from './posts.js'
import chat from './chat.js'
import admin from './admin.js'
import messages from './messages.js'
import about from './about.js'
import games from './games.js'

const router = Router()

router.use('/auth', auth)
router.use('/users', users)
router.use('/posts', posts)
router.use('/chat', chat)
router.use('/admin', admin)
router.use('/messages', messages)
router.use('/about', about)
router.use('/games', games)

export default router
