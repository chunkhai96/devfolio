import type { CoreFact } from '.'
import { achievementItems } from './achievement'

/**
 * What the atrium's AI core says. Plain language for non-technical visitors, and only claims that the
 * experience, role and certification data back up. `link` opens the matching exhibit.
 */
const greeting: string = 'Welcome. I know a few things about Andy. Tap me and I\'ll share one.'
const facts: Array<CoreFact> = [
  { text: 'Andy leads machine learning at MRC Asia, building AI products for HR teams.', action: 'See the role', link: { type: 'experience', focus: 0 } },
  { text: 'Andy\'s models help companies compare salaries worldwide and predict fair pay.', action: 'See the work', link: { type: 'experience', focus: 0 } },
  { text: 'Andy led a team of 5 at TalentX, creating AI for hiring and talent management.', action: 'See the role', link: { type: 'experience', focus: 1 } },
  { text: 'Andy covers the whole job: the AI, the app around it, and the data behind it.', action: 'See all skills', link: { type: 'capabilities' } },
  { text: 'It began with an internship at Seek, teaching software to understand job reviews in several languages.', action: 'See where it began', link: { type: 'experience', focus: 3 } },
  { text: `Andy never stops learning: ${achievementItems.length} certifications so far, from Google Cloud, Microsoft, Stanford and more.`, action: 'See certificates', link: { type: 'achievements' } },
]
const ready: string = 'That\'s everything I know. Now press and hold me to open the core.'
const locked: string = 'You found my core, but it isn\'t fully lit yet. Keep tapping to collect the rest.'
const unlocked: string = 'Core unlocked. You now know Andy better than most. Want to meet the real one?'

export { greeting, facts, ready, locked, unlocked }
