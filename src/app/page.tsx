import '@/components/home/home.css'
import { Hero } from '@/components/home/hero'
import { RippleStory } from '@/components/home/ripple-story'
import { Crew, GetInvolved, Learn, RecentUpdates, WhatWeDo } from '@/components/home/sections'
import { publishedPosts } from '@/lib/posts'

export const dynamic = 'force-dynamic'

export default async function Home() {
  const posts = await publishedPosts(3)
  return (
    <>
      <Hero>
        <RippleStory />
      </Hero>
      <WhatWeDo />
      <Learn />
      <Crew />
      <RecentUpdates posts={posts} />
      <GetInvolved />
    </>
  )
}
