import { db } from '@/db/drizzle'
import { checkout, polar, portal } from '@polar-sh/better-auth'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { polarClient } from './polar'

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: 'pg',
  }),
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
  },
  socialProviders: {
    github: {
      clientId: process.env.GITHUB_CLIENT_ID!,
      clientSecret: process.env.GITHUB_CLIENT_SECRET,
    },
  },
  plugins: [
    polar({
      client: polarClient,
      createCustomerOnSignUp: true,
      use: [
        checkout({
          products: [
            {
              productId: 'a2c5b166-243d-474b-bcaa-2c4ddf45406f',
              slug: 'pro',
            },
          ],
          authenticatedUsersOnly: true,
          successUrl: process.env.POLAR_SUCCESS_URL,
        }),
        portal(),
      ],
    }),
  ],
})
