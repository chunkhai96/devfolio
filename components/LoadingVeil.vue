<script lang="ts" setup>
/**
 * Start-up state for the 3D atelier: a centred veil over the page with a miniature of the
 * atrium's AI core (particles inside three gimbal rings), the current build step and honest progress.
 * Server-rendered, and every animation is CSS on the compositor, so it moves from the first paint
 * and keeps moving while the page is busy. Visitors can always step past it: "Browse while it
 * loads" swaps it for a compact status pill, and the text view is one link away.
 */
const st = useAtelier()
const skipped = useLoaderSkipped()
const loading = computed(() => st.webgl.value !== 'none' && !st.ready.value)

const STEPS = {
  start: [1, 'Starting the atelier'],
  download: [1, 'Loading the rooms'],
  screens: [2, 'Hanging the exhibits'],
  shaders: [3, 'Preparing the materials'],
  textures: [4, 'Finishing the surfaces'],
  lighting: [5, 'Setting the lights'],
  ready: [5, 'Opening the doors'],
} as const
const step = computed(() => STEPS[st.loadStage.value ?? 'start'])
const pct = computed(() => Math.round(st.progress.value * 100))

// an even spiral of points over a sphere, drawn flat: nearer points are larger and brighter
const DOTS = 90
const dots = Array.from({ length: DOTS }, (_, i) => {
  const y = 1 - 2 * (i + 0.5) / DOTS
  const r = Math.sqrt(1 - y * y)
  const a = i * 2.399963
  const near = Math.sin(a) * r * 0.5 + 0.5
  return { cx: +(Math.cos(a) * r * 30).toFixed(1), cy: +(y * 30).toFixed(1), r: +(0.45 + near * 0.75).toFixed(2), o: +(0.25 + near * 0.7).toFixed(2) }
})
</script>

<template>
  <Transition name="veil">
    <div v-if="loading && !skipped" class="veil">
      <div class="veil-inner">
        <svg class="orb" viewBox="-60 -60 120 120" aria-hidden="true">
          <defs><radialGradient id="core-heart"><stop offset="0" stop-color="#f2f0e9" /><stop offset="0.35" stop-color="#e6dfd3" stop-opacity="0.6" /><stop offset="1" stop-color="#9ad8d6" stop-opacity="0" /></radialGradient></defs>
          <circle r="17" class="heart" />
          <g class="shell"><circle v-for="(d, i) in dots" :key="i" :cx="d.cx" :cy="d.cy" :r="d.r" :opacity="d.o" /></g>
          <g class="tilt t1"><circle r="40" class="ring" /></g>
          <g class="tilt t2"><circle r="47" class="ring marks" /></g>
          <g class="tilt t3"><circle r="54" class="ring" /></g>
        </svg>
        <p class="eyebrow">The Digital Atelier</p>
        <p class="step" role="status">
          <span class="sr-only">Loading the 3D atelier: </span>{{ step[1] }}
        </p>
        <div class="meta" aria-hidden="true">
          <span>{{ String(step[0]).padStart(2, '0') }} / 05</span>
          <span>{{ pct }}%</span>
        </div>
        <span class="track" role="progressbar" aria-label="3D atelier loading" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="pct">
          <span class="fill" :style="{ transform: `scaleX(${st.progress.value})` }" />
        </span>
        <div class="actions">
          <button type="button" class="act" @click="skipped = true">Browse while it loads</button>
          <span class="sep" aria-hidden="true">·</span>
          <NuxtLink to="/overview" class="act">Text view</NuxtLink>
        </div>
        <p class="slow">Some devices take a little longer. The atelier opens on its own when it is ready.</p>
      </div>
    </div>
  </Transition>
  <!-- after "Browse while it loads": a quiet status pill under the header until the 3D is ready -->
  <Transition name="fade">
    <div v-if="loading && skipped" class="pill" role="status">
      <span class="spin" aria-hidden="true" />
      <span><span class="sr-only">Loading the 3D atelier: </span>{{ step[1] }}</span>
      <span class="ppct" aria-hidden="true">{{ pct }}%</span>
      <span class="ptrack" aria-hidden="true"><span class="fill" :style="{ transform: `scaleX(${st.progress.value})` }" /></span>
    </div>
  </Transition>
</template>

<style scoped>
.veil {
  position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; padding: 24px 16px;
  background:
    radial-gradient(70% 55% at 50% 42%, rgba(26, 34, 41, 0.55) 0%, rgba(9, 11, 14, 0) 70%),
    rgba(9, 11, 14, 0.86);
  backdrop-filter: blur(14px) saturate(0.8); -webkit-backdrop-filter: blur(14px) saturate(0.8);
}
.veil-inner { display: flex; flex-direction: column; align-items: center; width: min(320px, 100%); text-align: center; }

/* miniature AI core */
.orb { width: 168px; height: 168px; margin-bottom: 22px; overflow: visible; }
.orb g { transform-origin: 0 0; }
.shell { fill: var(--ice-cyan); animation: spin 26s linear infinite; }
.heart { fill: url(#core-heart); opacity: 0.6; transform-origin: 0 0; animation: breathe 3.2s ease-in-out infinite; }
.ring { fill: none; stroke: var(--titanium); stroke-width: 0.8; }
.marks { stroke: var(--mist); stroke-width: 2.4; stroke-dasharray: 0.5 3.6; opacity: 0.7; }
.t1 { transform: rotate(-24deg) scaleY(0.34); animation: gimbal1 9s ease-in-out infinite alternate; }
.t2 { transform: rotate(12deg) scaleY(0.2); animation: gimbal2 12s ease-in-out infinite alternate; }
.t3 { transform: rotate(58deg) scaleY(0.42); animation: gimbal3 10s ease-in-out infinite alternate; }
@keyframes breathe { 50% { opacity: 0.95; transform: scale(1.25); } }
@keyframes gimbal1 { to { transform: rotate(28deg) scaleY(0.62); } }
@keyframes gimbal2 { to { transform: rotate(-16deg) scaleY(0.36); } }
@keyframes gimbal3 { to { transform: rotate(104deg) scaleY(0.2); } }

.eyebrow { margin: 0 0 10px; font-family: var(--font-mono); font-size: 0.6875rem; letter-spacing: 0.18em; text-transform: uppercase; color: var(--titanium); }
.step { margin: 0; font-family: var(--font-display); font-size: 1.375rem; font-weight: 500; letter-spacing: -0.01em; color: var(--porcelain); min-height: 1.4em; }
.meta { display: flex; justify-content: space-between; width: 200px; margin: 18px 0 8px; font-family: var(--font-mono); font-size: 0.6875rem; letter-spacing: 0.08em; color: var(--titanium); }
.track { position: relative; display: block; width: 200px; height: 1px; background: rgba(215, 223, 223, 0.16); overflow: hidden; }
.fill { position: absolute; inset: 0; background: var(--ice-cyan); transform-origin: left; transition: transform 400ms var(--ease-out); }
.track::after, .ptrack::after {
  content: ''; position: absolute; top: 0; bottom: 0; width: 35%;
  background: linear-gradient(90deg, transparent, rgba(242, 240, 233, 0.8), transparent);
  animation: sweep 1800ms var(--ease-out) infinite;
}
@keyframes sweep { from { transform: translateX(-100%); } to { transform: translateX(300%); } }

/* reassurance and ways out arrive only if loading is slow, so fast devices never see them */
.slow { margin: 14px 0 0; max-width: 280px; font-size: 0.8125rem; line-height: 1.55; color: var(--mist); animation: appear 600ms var(--ease-out) 8s both; }
.actions { display: flex; align-items: center; gap: 10px; margin-top: 26px; font-size: 0.8125rem; animation: appear 600ms var(--ease-out) 3s both; }
.act { background: none; border: 0; padding: 6px 2px; font: inherit; color: var(--mist); cursor: pointer; text-decoration: underline; text-decoration-color: rgba(215, 223, 223, 0.35); text-underline-offset: 3px; }
.act:hover, .act:focus-visible { color: var(--porcelain); text-decoration-color: var(--ice-cyan); }
.sep { color: var(--titanium); }
@keyframes appear { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }

.veil-leave-active { transition: opacity 700ms var(--ease-out); }
.veil-leave-to { opacity: 0; }

.pill {
  position: fixed; left: 50%; top: 84px; transform: translateX(-50%); z-index: 25; overflow: hidden;
  display: flex; align-items: center; gap: 10px; padding: 8px 16px 9px 12px; border-radius: 999px; white-space: nowrap;
  background: rgba(12, 16, 21, 0.78); border: 1px solid var(--hairline); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
  font-size: 0.8125rem; color: var(--mist); pointer-events: none;
}
.spin { width: 13px; height: 13px; border-radius: 50%; border: 1.5px solid rgba(154, 216, 214, 0.22); border-top-color: var(--ice-cyan); animation: spin 900ms linear infinite; }
.ppct { min-width: 4ch; text-align: right; font-family: var(--font-mono); font-size: 0.75rem; color: var(--titanium); }
.ptrack { position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: rgba(215, 223, 223, 0.08); overflow: hidden; }
@keyframes spin { to { transform: rotate(360deg); } }
.fade-enter-active, .fade-leave-active { transition: opacity 400ms var(--ease-out); }
.fade-enter-from, .fade-leave-to { opacity: 0; }

@media (prefers-reduced-motion: reduce) {
  .orb *, .spin { animation: none; }
  .track::after, .ptrack::after { display: none; }
  .spin { border-color: rgba(154, 216, 214, 0.5); }
}
@media (max-width: 420px) {
  .orb { width: 148px; height: 148px; }
  .step { font-size: 1.25rem; }
}
</style>
