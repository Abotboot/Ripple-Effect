// Wording comes from the original site on the full-site branch.

export const ORG = 'A Ripple Effect Initiative'
export const TAGLINE = 'Local water and microplastics'
export const EMAIL = 'rippleeffectoffice@gmail.com'
export const INSTAGRAM = 'https://www.instagram.com/rippleeffectoffice'
export const INSTAGRAM_HANDLE = '@rippleeffectoffice'
// Keep Instagram first when adding other social accounts.
export const SOCIALS = [{ label: 'Instagram', handle: INSTAGRAM_HANDLE, href: INSTAGRAM }] as const
export const GITHUB = 'https://github.com/Abotboot/Ripple-Effect'
export const DONATE = 'https://hcb.hackclub.com/donations/start/a-ripple-effect-initiative-arei'
export const MEETING_DAY = 'Sundays'

export const NAV = [
  { href: '/#about', label: 'Why we test' },
  { href: '/#what-we-do', label: 'What we do' },
  { href: '/#learn', label: 'Learn' },
  { href: '/#crew', label: 'Team' },
  { href: '/blog', label: 'Updates' },
  { href: '/#join', label: 'Get involved' },
] as const

export type CrewGroup = { label: string; members: Array<{ name: string; role: string }> }

export const CREW: CrewGroup[] = [
  { label: 'Leadership', members: [{ name: 'Siddhant', role: 'Founder & President' }] },
  {
    label: 'Engineering / Programming',
    members: [
      { name: 'Abod', role: 'Engineering' },
      { name: 'Aryan', role: 'Programming' },
      { name: 'Akshat', role: 'Programming' },
      { name: 'Brian', role: 'Engineering / Programming' },
    ],
  },
  {
    label: 'PR / Social Media',
    members: [
      { name: 'Abby', role: 'PR / Social Media' },
      { name: 'Zahra', role: 'PR / Social Media' },
      { name: 'Giamy', role: 'PR / Social Media' },
    ],
  },
  {
    label: 'Finance',
    members: [
      { name: 'Sujhav', role: 'Finance' },
      { name: 'Kenny', role: 'Finance' },
    ],
  },
]
