import type {
  IconDefinition
} from '@fortawesome/free-solid-svg-icons'

type TechStackItem = {
  icon: string,
  text: string
}

type ProjectItem = {
  title: string
  description: string
  imageSrc: string
  codeLink?: string
  liveLink?: string
  stack?: Array<string>
}

export type ExperienceTimelineItem = {
  title: string,
  company: string,
  duration: string,
  description: string
}

type TalkItem = {
  title: string
  /** compact label for narrow screens */
  shortTitle?: string
  imageSrc: string
  youtube?: string
  slide?: string
}

type CoreFact = {
  text: string
  /** label of the button that opens `link` */
  action: string
  link: import('../utils/atelier').PanelKey
}

type AchievementItem = {
  title: string
  provider: string
  link: string
  imageSrc: string
}

type ExternalLinkItem = {
  devicon?: string
  fontawesome?: IconDefinition
  url: string
  color: string
  label: string
}

export type {
  TechStackItem,
  ProjectItem,
  ExperienceTimelineItem,
  TalkItem,
  AchievementItem,
  CoreFact,
  ExternalLinkItem,
}
