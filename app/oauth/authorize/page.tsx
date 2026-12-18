import { Metadata } from 'next'
import { Suspense } from 'react'
import AuthorizeClient from './AuthorizeClient'

export const metadata: Metadata = {
  title: 'Authorize App',
  description: 'Authorize WallWidgy Android to connect with your WallWidgy account.',
  robots: { index: false, follow: false },
}

export default function OAuthAuthorizePage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#0A0A0A] flex items-center justify-center p-4">
          <div className="w-6 h-6 border-2 border-white/20 border-t-white rounded-full animate-spin" />
        </main>
      }
    >
      <AuthorizeClient />
    </Suspense>
  )
}

