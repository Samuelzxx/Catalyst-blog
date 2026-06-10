import nodemailer from 'nodemailer'

type MailerConfig = {
  host: string
  port: number
  user: string
  pass: string
  from: string
}

export function getMailerConfig(): MailerConfig | null {
  const host = process.env.SMTP_HOST
  const port = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : undefined
  const user = process.env.SMTP_USER
  const pass = process.env.SMTP_PASS
  const from = process.env.SMTP_FROM

  if (!host || !port || !user || !pass || !from) return null
  return { host, port, user, pass, from }
}

export async function sendVerifyEmail(to: string, verifyUrl: string): Promise<void> {
  const cfg = getMailerConfig()
  if (!cfg) {
    throw new Error('MAILER_NOT_CONFIGURED')
  }

  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.port === 465,
    auth: { user: cfg.user, pass: cfg.pass },
  })

  await transporter.sendMail({
    from: cfg.from,
    to,
    subject: '请验证你的邮箱',
    text: `请打开链接完成邮箱验证：${verifyUrl}`,
    html: `<p>请点击链接完成邮箱验证：</p><p><a href="${verifyUrl}">${verifyUrl}</a></p>`,
  })
}

export async function sendResetPasswordEmail(to: string, resetUrl: string): Promise<void> {
  const cfg = getMailerConfig()
  if (!cfg) {
    throw new Error('MAILER_NOT_CONFIGURED')
  }

  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.port === 465,
    auth: { user: cfg.user, pass: cfg.pass },
  })

  await transporter.sendMail({
    from: cfg.from,
    to,
    subject: '重置你的密码',
    text: `请打开链接重置密码：${resetUrl}`,
    html: `<p>请点击链接重置密码：</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
  })
}
