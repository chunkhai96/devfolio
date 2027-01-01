import * as core from '~/data/core'

/** The atrium guide's small discovery game: each tap reveals a fact; finding them all unlocks the core. */
export function useCore() {
  const st = useAtelier()
  const found = useState<number>('core-found', () => 0)
  /** the fact on show, or one of the core's own lines */
  const view = useState<number | 'greeting' | 'ready' | 'locked' | 'unlocked'>('core-view', () => 'greeting')
  const total = core.facts.length
  const fact = computed(() => typeof view.value === 'number' ? core.facts[view.value] : null)
  const line = computed(() => typeof view.value === 'number' ? core.facts[view.value].text : core[view.value])

  function tell() {
    st.exploring.value = true
    if (found.value < total) {
      view.value = found.value++
      st.engine.value?.setCoreProgress(found.value, total)
    } else if (view.value === total - 1) view.value = 'ready'
    else view.value = typeof view.value === 'number' ? view.value + 1 : 0   // replay from the start
  }

  function opened() {
    st.exploring.value = true
    view.value = found.value >= total ? 'unlocked' : 'locked'
  }

  return { found, total, view, fact, line, tell, opened }
}
