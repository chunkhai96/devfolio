<script lang="ts" setup>
import { markRaw } from 'vue'
import type { AtelierEngine, Interactable } from '~/three/engine'
import { buildContent, buildInteractables, panelFor, hashToState } from '~/utils/atelier'

const st = useAtelier()
const core = useCore()
const canvas = ref<HTMLCanvasElement>()
const interactables = buildInteractables()
let eng: AtelierEngine | null = null
let markerMap: Map<string, HTMLElement> | null = null
let alive = true

function insets() {
  const w = window.innerWidth
  const h = window.innerHeight
  // phones held sideways: guide on the left, panel on the right (see the max-height: 500px rules)
  if (h <= 500 && w > h) return { right: w * 0.46 + 8, bottom: 0, left: 190, guideBottom: 0 }
  // the desktop guide is a short card over the floor: frame rooms a little right of centre, not past it
  if (w > 900) return { right: Math.min(560, w * 0.42) + 16, bottom: 0, left: 190, guideBottom: 0 }
  return { right: 0, bottom: h * 0.42, left: 0, guideBottom: w <= 760 ? 190 : 230 }
}

function onActivate(it: Interactable) {
  if (it.kind === 'destination' && it.dest) { st.goZone(it.dest); return }
  if (it.kind === 'feature') {
    core.tell()
    return
  }
  const p = panelFor(it.id)
  if (p) st.openPanel(p, { fromExhibit: it.id })
}

function applyHash(instant: boolean) {
  const { zone, panel } = hashToState(location.hash)
  if (panel) st.openPanel(panel, { push: false, instant })
  else if (zone !== st.zone.value || st.panel.value) st.goZone(zone, { push: false, instant })
}

const onPop = () => applyHash(false)
const onResize = () => { const i = insets(); eng?.setInset(i.right, i.bottom, i.left, i.guideBottom) }

function onMarkers(map: Map<string, HTMLElement>) {
  markerMap = map
  eng?.setMarkers(map)
}

onMounted(async () => {
  const probe = document.createElement('canvas')
  const gl = probe.getContext('webgl2')
  if (!gl || new URLSearchParams(location.search).has('nowebgl')) { st.webgl.value = 'none'; return }
  st.webgl.value = 'ok'
  const rm = window.matchMedia('(prefers-reduced-motion: reduce)')
  st.reducedMotion.value = rm.matches
  rm.addEventListener?.('change', (e) => { st.reducedMotion.value = e.matches; eng?.setReducedMotion(e.matches) })
  const coarse = window.matchMedia('(pointer: coarse)').matches
  const lowQuality = coarse || Math.min(window.innerWidth, window.innerHeight) < 600 || (navigator.hardwareConcurrency || 8) <= 4
    || new URLSearchParams(location.search).has('low')

  // honour deep links immediately for the UI, even before 3D is ready
  const initial = hashToState(location.hash)
  if (initial.zone !== 'atrium' || initial.panel) {
    // deep link: swap the server-rendered hero for the target state without a visible cross-fade
    document.documentElement.classList.add('no-anim')
    requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove('no-anim')))
  }
  st.zone.value = initial.zone
  st.panel.value = initial.panel
  if (initial.zone !== 'atrium' || initial.panel) st.exploring.value = true

  let e: AtelierEngine | null = null
  try {
    const { AtelierEngine } = await import('~/three/engine')
    if (!alive) return
    e = eng = new AtelierEngine({
      canvas: canvas.value!, content: buildContent(), interactables, lowQuality, reducedMotion: rm.matches,
      callbacks: {
        onProgress: (p, stage) => { st.progress.value = p; st.loadStage.value = stage },
        onHover: (id) => { st.hovered.value = id },
        onActivate,
        onZone: (z) => { st.zone.value = z },
        onMoving: (m) => { st.moving.value = m },
        onCoreOpened: () => core.opened(),
      },
    })
    const i = insets()
    e.setInset(i.right, i.bottom, i.left, i.guideBottom)
    await e.init()
    if (!alive) { e.dispose(); return }
    if (markerMap) e.setMarkers(markerMap)
    e.setCoreProgress(core.found.value, core.total)   // kept when returning from the text view
    st.engine.value = markRaw({
      goZone: (z, instant) => e!.goZone(z, instant),
      focus: (id, instant) => e!.focus(id, instant),
      unfocus: () => e!.unfocus(),
      activate: (id) => e!.activate(id),
      setFocus: (id) => e!.setFocus(id),
      setPanelOpen: (o) => e!.setPanelOpen(o),
      setInset: (r, b) => e!.setInset(r, b),
      setReducedMotion: (v) => e!.setReducedMotion(v),
      openCore: () => e!.openCore(),
      setCoreProgress: (f, t) => e!.setCoreProgress(f, t),
    })
    if (import.meta.dev) (window as unknown as { __atelier: AtelierEngine }).__atelier = e
    // catch up with where the viewer is now: the deep link, or wherever they went while the 3D was loading
    if (st.panel.value) { e.setPanelOpen(true); await e.focus(exhibitFor(st.panel.value), true) }
    else if (st.zone.value !== 'atrium') await e.goZone(st.zone.value, true)
    st.ready.value = true
  } catch (err) {
    if (!alive) return
    console.error('[atelier] 3D unavailable, falling back to text view', err)
    e?.dispose()
    st.webgl.value = 'none'
    return
  }
  window.addEventListener('popstate', onPop)
  window.addEventListener('resize', onResize)
})

onBeforeUnmount(() => {
  alive = false
  window.removeEventListener('popstate', onPop)
  window.removeEventListener('resize', onResize)
  st.engine.value = null
  st.ready.value = false
  eng?.dispose()
  eng = null
})
</script>
<template>
  <div class="stage" :class="{ ready: st.ready.value }">
    <canvas ref="canvas" class="gl" aria-label="Interactive 3D atelier. All content is also available through the room guide and the text view." role="img" />
    <MarkerLayer v-if="st.webgl.value === 'ok'" :items="interactables" @ready="onMarkers" />
  </div>
</template>
<style scoped>
.stage { position: absolute; inset: 0; }
/* a long press belongs to the AI core, not to the browser's selection or callout menu */
.stage { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
.gl { position: absolute; inset: 0; width: 100%; height: 100%; display: block; opacity: 0; transition: opacity 1200ms var(--ease-out); touch-action: none; }
.ready .gl { opacity: 1; }
</style>
