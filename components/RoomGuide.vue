<script lang="ts" setup>
import { projects, whatido, experience, talks, achievements, landing } from '~/utils/atelier'
import type { PanelKey } from '~/utils/atelier'
import { ZONE_META, type Zone } from '~/three/meta'

const st = useAtelier()
interface Item { label: string, short?: string, meta?: string, panel?: PanelKey, zone?: Zone, href?: string }

interface Section { title?: string, items: Item[] }

const GUIDE: Record<Zone, { blurb?: string, items?: Item[], sections?: Section[] }> = {
  atrium: {
    blurb: 'Choose a room, or select a doorway in the scene.',
    items: [
      { label: 'Project Gallery', short: ZONE_META.gallery.short, meta: '02', zone: 'gallery' },
      { label: 'Engineering Lab', short: ZONE_META.lab.short, meta: '03', zone: 'lab' },
      { label: 'Career Corridor', short: ZONE_META.corridor.short, meta: '04', zone: 'corridor' },
      { label: 'Connection Terrace', short: ZONE_META.terrace.short, meta: '05', zone: 'terrace' },
    ],
  },
  gallery: {
    blurb: `${projects.length} personal projects — web platforms, a mobile app, and data & AI tools.`,
    items: projects.map((p, i) => ({ label: p.title, meta: String(i + 1).padStart(2, '0'), panel: { type: 'project', index: i } as PanelKey })),
  },
  lab: {
    sections: [
      // numbers match the numbered consoles in the scene, so only the roles carry one
      { title: 'What I do', items: whatido.roles.map((r, i) => ({ label: r, meta: String(i + 1).padStart(2, '0'), panel: { type: 'capabilities', focus: i } as PanelKey })) },
      { title: 'Toolkit', items: [{ label: 'Tools in daily use', panel: { type: 'capabilities', focus: 'stack' } }] },
      ...(talks.length ? [{ title: 'Speaking', items: [{ label: talks.length === 1 ? talks[0].title : 'Talks', short: talks.length === 1 ? talks[0].shortTitle : undefined, panel: { type: 'talks' } as PanelKey }] }] : []),
    ],
  },
  corridor: {
    blurb: `${experience.timelineItems.length} roles in chronological order, and ${achievements.length} certifications.`,
    items: [
      ...experience.timelineItems.map((e, i) => ({ label: e.title, meta: e.duration.split(' - ')[0].replace(/^\w+ /, ''), panel: { type: 'experience', focus: i } as PanelKey })),
      { label: `Certifications (${achievements.length})`, meta: '—', panel: { type: 'achievements' } },
    ],
  },
  terrace: {
    blurb: 'Questions, collaborations, or a chat — the door is open.',
    items: [
      { label: 'Get in touch', panel: { type: 'contact' } },
      { label: 'Résumé', href: landing.resumeSrc },
    ],
  },
}

const guide = computed(() => GUIDE[st.zone.value])
const sections = computed<Section[]>(() => guide.value.sections ?? [{ items: guide.value.items ?? [] }])
const titleEl = ref<HTMLElement>()
// entering a new room replaces the list; keep keyboard users anchored on the room heading
watch(() => st.zone.value, () => nextTick(() => {
  const a = document.activeElement
  if (!a || a === document.body || !a.isConnected) titleEl.value?.focus({ preventScroll: true })
}))
const collapsed = ref(false)

function pick(it: Item) {
  if (it.panel) st.openPanel(it.panel)
  else if (it.zone) st.goZone(it.zone)
}
</script>
<template>
  <section class="guide" :class="{ collapsed, hub: st.zone.value === 'atrium' }" aria-label="Room guide">
    <div class="head">
      <div>
        <p class="eyebrow"><span class="cyan">{{ ZONE_META[st.zone.value].index }}</span> / 05</p>
        <h2 ref="titleEl" class="title" tabindex="-1">{{ ZONE_META[st.zone.value].name }}</h2>
      </div>
      <button type="button" class="guide-toggle" :aria-expanded="!collapsed" @click="collapsed = !collapsed">
        <Icon :name="collapsed ? 'list' : 'close'" :size="16" />
        <span class="sr-only">{{ collapsed ? 'Show room guide' : 'Hide room guide' }}</span>
      </button>
    </div>
    <div v-show="!collapsed" class="body">
      <FloorPlan class="plan" />
      <p v-if="guide.blurb" class="blurb">{{ guide.blurb }}</p>
      <div class="sections" :class="{ grouped: sections.length > 1 }">
        <section v-for="sec in sections" :key="sec.title ?? st.zone.value" class="section">
          <h3 v-if="sec.title" class="section-title">{{ sec.title }}</h3>
          <ul class="items">
            <li v-for="it in sec.items" :key="it.label">
              <a v-if="it.href" :href="it.href" target="_blank" rel="noopener" class="item">
                <span class="label">{{ it.label }}</span><Icon name="arrow-up-right" :size="14" />
              </a>
              <button v-else type="button" class="item" @click="pick(it)">
                <span v-if="it.meta" class="meta">{{ it.meta }}</span>
                <span class="label" :class="{ 'label-long': it.short }">{{ it.label }}</span>
                <span v-if="it.short" class="label label-short">{{ it.short }}</span>
                <Icon name="arrow-right" :size="14" />
              </button>
            </li>
          </ul>
        </section>
      </div>
      <button v-if="st.zone.value !== 'atrium'" type="button" class="back" aria-label="Back to the atrium" @click="st.goZone('atrium')">
        <Icon name="arrow-left" :size="14" /><span class="back-long">Back to the atrium</span><span class="back-short">Atrium</span>
      </button>
    </div>
  </section>
</template>
<style scoped>
.guide {
  position: absolute; left: 24px; bottom: 24px; z-index: 20; width: 284px;
  background: rgb(14, 18, 23); border: 1px solid var(--panel-border); border-radius: 14px;
  backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
  padding: 16px 16px 14px; box-shadow: 0 18px 48px rgba(0, 0, 0, 0.35);
}
.head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.cyan { color: var(--ice-cyan); }
.title:focus, .title:focus-visible { outline: none; }
.title { font-family: var(--font-display); font-size: 1.25rem; font-weight: 600; margin-top: 4px; letter-spacing: -0.005em; }
.guide-toggle { width: 36px; height: 36px; border-radius: 9px; display: grid; place-items: center; color: var(--mist); border: 1px solid var(--hairline); }
.guide-toggle:hover { color: #fff; border-color: rgba(154, 216, 214, 0.45); }
@media (pointer: coarse) { .guide-toggle { width: 44px; height: 44px; } }
/* compact card over the floor: no floor-plan diagram, tighter rows, so it never covers a wall exhibit */
.plan { display: none; }
.blurb { margin-top: 8px; font-size: 0.84rem; line-height: 1.5; color: var(--mist); opacity: 0.86; }
.items { margin-top: 10px; border-top: 1px solid var(--hairline); }
.item {
  width: 100%; display: flex; align-items: center; gap: 12px; min-height: 34px; padding: 6px 4px;
  border-bottom: 1px solid var(--hairline); color: var(--porcelain); text-align: left; font-size: 0.9rem;
  transition: color 160ms, padding 200ms var(--ease-out);
}
/* hover only on real pointers: a tap would otherwise leave one row stuck indented */
@media (hover: hover) {
  .item:hover { color: #fff; padding-left: 8px; }
  .item:hover .meta { color: var(--ice-cyan); }
}
.meta { font-family: var(--font-mono); font-size: 0.7rem; color: var(--titanium); min-width: 30px; }
.label { flex: 1; }
.label-short { display: none; }
.section-title { margin-top: 12px; font-family: var(--font-mono); font-size: 0.68rem; font-weight: 400; color: var(--titanium); }
.section-title + .items { margin-top: 5px; }
.back { margin-top: 12px; display: inline-flex; align-items: center; gap: 8px; font-size: 0.85rem; color: var(--mist); min-height: 36px; }
.back:hover { color: #fff; }
.back-short { display: none; }
.collapsed { width: auto; padding-bottom: 16px; }
@media (max-height: 760px) { .plan { display: none; } }
@media (max-width: 900px) {
  .guide { left: 12px; right: 12px; bottom: 12px; width: auto; padding: 12px 14px; }
  .plan { display: none; }
  .blurb { display: none; }
  .title { font-size: 1.125rem; margin-top: 2px; white-space: nowrap; }
  /* the way back sits in the header row, so it costs the scene no height */
  .back { position: absolute; top: 12px; right: 66px; margin: 0; min-height: 44px; padding: 0 6px; gap: 6px; font-size: 0.82rem; }
  .back-long { display: none; }
  .back-short { display: inline; }
  /* every item visible as a compact two-column grid, scrolling vertically if a room has many */
  .items { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; border-top: 0; margin-top: 8px; }
  .sections { max-height: 32vh; overflow-y: auto; scrollbar-width: none; }
  .items li { display: flex; min-width: 0; }
  .items li:last-child:nth-child(odd) { grid-column: 1 / -1; }   /* an odd last item (often the longest title) takes the full row */
  .item { gap: 8px; border: 1px solid var(--hairline); border-radius: 10px; padding: 4px 10px; min-height: 44px; font-size: 0.82rem; line-height: 1.25; }
  .label { min-width: 0; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
  .meta { min-width: 0; font-size: 0.64rem; }
  /* grouped rooms: the main group three across, the single-item groups share the row below */
  .grouped { display: grid; grid-template-columns: 1fr 1fr; column-gap: 6px; }
  .grouped .section { min-width: 0; }
  .grouped .section:first-child { grid-column: 1 / -1; }
  .grouped .section:first-child .items { grid-template-columns: repeat(3, 1fr); }
  .grouped .items li:last-child:nth-child(odd) { grid-column: auto; }
  .grouped .section:not(:first-child) .items { grid-template-columns: 1fr; }
  .section-title { margin-top: 8px; }
  /* the atrium shares its height with the AI core's caption: four short names in one row */
  .hub .items { grid-template-columns: repeat(4, 1fr); }
  .hub .item { justify-content: center; padding: 4px 2px; }
  .hub .label { flex: none; }
  .hub .meta { display: none; }
  .section-title + .items { margin-top: 4px; }
  .label-long { display: none; }
  .label-short { display: -webkit-box; }
  .item svg { display: none; }
}
@media (max-width: 480px) {
  .item { gap: 6px; padding: 4px 8px; font-size: 0.78rem; line-height: 1.2; }
  /* three across leaves no room beside the number: set it above the title */
  .grouped .section:first-child .item { flex-direction: column; align-items: flex-start; justify-content: center; gap: 1px; }
  .grouped .section:first-child .label { flex: none; }
}
/* smallest phones: the arrow alone, so long room names keep their line */
@media (max-width: 374px) { .hub .item { font-size: 0.68rem; } .back { min-width: 44px; justify-content: center; } .back-short { display: none; } }
/* phones held sideways: a slim card beside the scene instead of a sheet over most of it */
@media (max-height: 500px) and (orientation: landscape) {
  .guide { left: 12px; right: auto; bottom: 8px; width: 284px; max-height: calc(100% - 72px); padding: 10px 12px; display: flex; flex-direction: column; }
  .guide.collapsed { width: auto; }
  .back { right: 62px; min-width: 44px; justify-content: center; }
  .back-short { display: none; }
  .grouped .section:first-child .item { flex-direction: column; align-items: flex-start; justify-content: center; gap: 1px; padding: 4px 8px; font-size: 0.78rem; line-height: 1.2; }
  .hub .items { grid-template-columns: 1fr 1fr; }
  .grouped .section:first-child .label { flex: none; }
  .body { min-height: 0; display: flex; flex-direction: column; }
  .blurb { display: none; }
  .sections { max-height: none; overflow-y: auto; scrollbar-width: none; }
}
@media (max-width: 900px) and (hover: hover) { .item:hover { padding-left: 10px; } }
</style>
