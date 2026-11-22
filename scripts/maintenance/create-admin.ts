import { PrismaClient } from '@prisma/client'
import { hashPassword, MAX_LOGIN_PASSWORD_LENGTH, normalizeLoginEmail } from '../../src/lib/auth'

const prisma = new PrismaClient()

async function main() {
  const email = normalizeLoginEmail(process.env.ADMIN_EMAIL || process.argv[2] || '')
  const password = process.env.ADMIN_PASSWORD || process.argv[3]
  const name = process.env.ADMIN_NAME || process.argv[4] || 'A Ripple Effect Admin'

  if (!email || !password) {
    console.error('Usage: ts-node scripts/maintenance/create-admin.ts <email> <password> [name]')
    console.error('Or set ADMIN_EMAIL and ADMIN_PASSWORD environment variables.')
    process.exit(1)
  }

  if (password.length < 12 || password.length > MAX_LOGIN_PASSWORD_LENGTH) {
    console.error(`Error: Password must be between 12 and ${MAX_LOGIN_PASSWORD_LENGTH} characters.`)
    process.exit(1)
  }

  const admin = { password: hashPassword(password), name, role: 'admin' }
  const user = await prisma.$transaction(async tx => {
    const updated = await tx.user.upsert({
      where: { email },
      update: admin,
      create: { email, ...admin },
    })
    await tx.session.deleteMany({ where: { userId: updated.id } })
    return updated
  })

  console.log(`[maintenance] Admin user created/updated successfully: ${user.email} (ID: ${user.id})`)
}

main()
  .catch((err) => {
    console.error('[maintenance] Failed to create admin:', err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
