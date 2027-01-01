<script lang="ts" setup>
import ProjectPanel from './panels/ProjectPanel.vue'
import CapabilitiesPanel from './panels/CapabilitiesPanel.vue'
import ExperiencePanel from './panels/ExperiencePanel.vue'
import AchievementsPanel from './panels/AchievementsPanel.vue'
import TalksPanel from './panels/TalksPanel.vue'
import ContactPanel from './panels/ContactPanel.vue'
import { ZONE_META } from '~/three/meta'

const st = useAtelier()
/** small screens: the sheet opens compact so the exhibit stays in view; the visitor can raise it to read */
const expanded = ref(false)
const place = computed(() => {
  const p = st.panel.value
  if (p?.type === 'project') return `Exhibit ${String(p.index + 1).padStart(2, '0')}`
  return `${ZONE_META[st.zone.value].index} / ${ZONE_META[st.zone.value].name}`
})
/** filling in the contact form needs the room */
function onFocusIn(e: FocusEvent) {
  if ((e.target as HTMLElement).matches('input, textarea')) expanded.value = true
}
const root = ref<HTMLElement>()
const scroller = ref<HTMLElement>()
let returnFocus: HTMLElement | null = null

watch(() => st.panel.value, (p, old) => {
  if (p && !old) {
    expanded.value = false
    returnFocus = document.activeElement as HTMLElement | null
    nextTick(() => root.value?.querySelector<HTMLElement>('#panel-title')?.focus({ preventScroll: true }))
  }
  if (p && old) nextTick(() => {
    if (p.type !== old.type || ('index' in p && 'index' in old && p.index !== old.index)) scroller.value?.scrollTo({ top: 0 })
  })
  if (!p && old) nextTick(() => returnFocus?.isConnected && returnFocus.focus({ preventScroll: true }))
})

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && st.panel.value) {
    e.preventDefault()
    st.closePanel()
  }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>
<template>
  <Transition name="panel">
    <div v-if="st.panel.value" ref="root" class="panel" :class="{ expanded }" role="dialog" aria-modal="false" aria-labelledby="panel-title" @focusin="onFocusIn">
      <div class="bar">
        <p class="place">{{ place }}</p>
        <button type="button" class="close raise" :aria-expanded="expanded" @click="expanded = !expanded">
          <Icon :name="expanded ? 'chevron-down' : 'chevron-up'" :size="18" /><span>{{ expanded ? 'Less' : 'More' }}</span>
        </button>
        <button type="button" class="close" @click="st.closePanel()">
          <Icon name="close" :size="18" /><span>Close</span><kbd aria-hidden="true">Esc</kbd>
        </button>
      </div>
      <div ref="scroller" class="scroll scroll-quiet" tabindex="0" role="region" aria-labelledby="panel-title">
        <ProjectPanel v-if="st.panel.value.type === 'project'" :index="st.panel.value.index" @go="i => st.openPanel({ type: 'project', index: i }, { push: false })" />
        <CapabilitiesPanel v-else-if="st.panel.value.type === 'capabilities'" :focus="st.panel.value.focus" />
        <ExperiencePanel v-else-if="st.panel.value.type === 'experience'" :focus="st.panel.value.focus" />
        <AchievementsPanel v-else-if="st.panel.value.type === 'achievements'" :focus="st.panel.value.focus" />
        <TalksPanel v-else-if="st.panel.value.type === 'talks'" />
        <ContactPanel v-else-if="st.panel.value.type === 'contact'" />
      </div>
    </div>
  </Transition>
</template>
<style scoped>
.panel {
  position: absolute; top: 84px; right: 16px; z-index: 30; max-height: calc(100% - 100px);
  width: min(560px, 42vw); display: flex; flex-direction: column;
  background: var(--panel); border: 1px solid var(--panel-border); border-radius: 16px;
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.5);
}
.bar { display: flex; justify-content: flex-end; padding: 12px 12px 0; }
.close {
  display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 10px 0 12px; border-radius: 10px;
  color: var(--mist); font-size: 0.875rem; border: 1px solid transparent;
}
.place, .raise { display: none; }
.close:hover { color: #fff; border-color: var(--hairline); }
kbd { font-family: var(--font-mono); font-size: 0.66rem; padding: 2px 6px; border-radius: 5px; border: 1px solid var(--hairline); color: var(--titanium); }
.scroll {
  overflow-y: auto; padding: 4px 40px 40px; flex: 1; overscroll-behavior: contain;
  /* soft fade at the bottom edge signals more content below */
  -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 36px), transparent);
  mask-image: linear-gradient(to bottom, #000 calc(100% - 36px), transparent);
}
.scroll :deep(#panel-title):focus { outline: none; }
.scroll:focus-visible { outline: 2px solid var(--ice-cyan); outline-offset: -2px; border-radius: 0 0 16px 16px; }
.panel-enter-active, .panel-leave-active { transition: opacity 320ms var(--ease-out), transform 380ms var(--ease-out); }
.panel-enter-from, .panel-leave-to { opacity: 0; transform: translateX(24px); }
@media (max-width: 900px) {
  /* height matches the framing inset in AtelierCanvas.vue */
  .panel { left: 0; right: 0; bottom: 0; top: auto; width: auto; height: 42vh; height: 42dvh; border-radius: 18px 18px 0 0; border-bottom: 0; transition: height 320ms var(--ease-out); }
  .panel.expanded { height: 82vh; height: 82dvh; max-height: calc(100% - 72px); }
  .scroll { padding: 2px 20px 32px; }
  /* room label and controls share one row; the panels' own label and large type would push the content off a short sheet */
  .bar { align-items: center; gap: 2px; padding: 4px 8px 0 20px; }
  .place { display: block; flex: 1; min-width: 0; font-family: var(--font-mono); font-size: 0.72rem; color: var(--titanium); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .close { height: 44px; }
  .raise { display: inline-flex; }
  .scroll :deep(article > .eyebrow:first-child) { display: none; }
  .scroll :deep(.ptitle) { margin-top: 0; font-size: 1.5rem; }
  .scroll :deep(.lede) { margin-top: 8px; font-size: 1rem; line-height: 1.5; }
  .scroll :deep(.roles), .scroll :deep(.certs), .scroll :deep(.talk), .scroll :deep(.form) { margin-top: 12px; }
  /* the talk's poster is already on the screen above: lead with its title and links */
  .scroll :deep(.talk) { display: flex; flex-direction: column; }
  .scroll :deep(.talk .shot) { order: 1; margin-top: 18px; }
  .scroll :deep(.talk h3) { margin-top: 0; }
  .scroll :deep(.talk .links) { margin-top: 12px; }
  .scroll :deep(.tl) { margin-top: 16px; }
  .scroll :deep(.roles li) { padding: 12px 0; grid-template-columns: 28px 1fr; }
  .scroll :deep(.roles h3), .scroll :deep(.tl h3), .scroll :deep(.talk h3) { font-size: 1.125rem; }
  .scroll :deep(.roles p) { margin-top: 4px; font-size: 0.94rem; line-height: 1.5; }
  .panel-enter-from, .panel-leave-to { transform: translateY(32px); }
  kbd { display: none; }
}
/* phones held sideways: there is no height to share, so the panel sits beside the exhibit */
@media (max-height: 500px) and (orientation: landscape) {
  .panel, .panel.expanded { left: auto; right: 8px; top: 64px; bottom: 8px; width: 46vw; height: auto; max-height: none; border-radius: 14px; border-bottom: 1px solid var(--panel-border); }
  .raise { display: none; }
}
</style>
