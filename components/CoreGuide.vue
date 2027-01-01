<script lang="ts" setup>
import { landing } from '~/utils/atelier'
/** The AI core's voice: a caption with what it just said, progress, and a way on to the evidence. */
const st = useAtelier()
const { found, total, view, fact, line, tell } = useCore()

// the line types itself out; screen readers get it whole, and reduced motion shows it at once
const shown = ref(line.value.length)
let timer: ReturnType<typeof setInterval> | undefined
function type() {
  clearInterval(timer)
  if (st.reducedMotion.value) { shown.value = line.value.length; return }
  shown.value = 0
  timer = setInterval(() => { if (++shown.value >= line.value.length) clearInterval(timer) }, 18)
}
onMounted(type)
watch(view, type)
onBeforeUnmount(() => clearInterval(timer))

const allFound = computed(() => found.value >= total)
</script>
<template>
  <section class="core-guide" aria-label="AI guide">
    <div class="top">
      <p class="count"><span class="pips" aria-hidden="true"><i v-for="i in total" :key="i" :class="{ on: i <= found }" /></span>{{ found }} / {{ total }} <span class="sr-only">facts </span>found</p>
    </div>
    <p class="line" aria-hidden="true">{{ line.slice(0, shown) }}<span class="rest">{{ line.slice(shown) }}</span></p>
    <p class="sr-only" role="status">{{ line }}</p>
    <div class="acts">
      <template v-if="view === 'unlocked'">
        <button type="button" class="act main" @click="st.openPanel({ type: 'contact' })">Get in touch</button>
        <a class="act" :href="landing.resumeSrc" target="_blank" rel="noopener">Résumé<Icon name="arrow-up-right" :size="13" /></a>
      </template>
      <template v-else>
        <button v-if="allFound && !fact" type="button" class="act main" @click="st.engine.value?.openCore()">Open the core</button>
        <button v-else type="button" class="act main" @click="st.engine.value?.activate('hero')">{{ found ? 'Tell me more' : 'Tell me something' }}</button>
        <button v-if="fact" type="button" class="act" @click="st.openPanel(fact.link)">{{ fact.action }}<Icon name="arrow-right" :size="13" /></button>
      </template>
    </div>
  </section>
</template>
<style scoped>
.core-guide {
  position: absolute; right: 24px; bottom: 24px; z-index: 19; width: 340px; padding: 14px 16px 10px;
  background: rgba(14, 18, 23, 0.9); border: 1px solid var(--panel-border); border-radius: 14px; box-shadow: 0 18px 48px rgba(0, 0, 0, 0.35);
}
.count { display: flex; align-items: center; gap: 6px; font-family: var(--font-mono); font-size: 0.7rem; color: var(--titanium); }
.pips { display: inline-flex; gap: 4px; margin-right: 4px; }
.pips i { width: 14px; height: 3px; border-radius: 2px; background: rgba(138, 150, 158, 0.35); transition: background-color 400ms; }
.pips i.on { background: var(--ice-cyan); }
.line { margin-top: 8px; font-size: 0.95rem; line-height: 1.45; color: var(--porcelain); }
.rest { visibility: hidden; }   /* keeps the card's height steady while the line types out */
.acts { display: flex; gap: 18px; margin-top: 4px; }
.act { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; font-size: 0.85rem; font-weight: 500; color: var(--mist); }
.act.main { color: var(--ice-cyan); }
.act:hover { color: #fff; }
@media (max-width: 900px) {
  /* sits directly on top of the room guide */
  .core-guide { left: 12px; right: 12px; bottom: 145px; width: auto; padding: 10px 14px 2px; }
  .line { margin-top: 5px; font-size: 0.875rem; line-height: 1.4; }
  .acts { margin-top: 0; }
}
@media (max-height: 500px) and (orientation: landscape) {
  .core-guide { left: auto; right: 8px; bottom: 8px; width: 26vw; padding: 10px 12px 2px; }
  .line { margin-top: 5px; font-size: 0.82rem; line-height: 1.35; }
  .pips i { width: 8px; }
  .acts { flex-wrap: wrap; gap: 0 14px; }
  .act { min-height: 36px; font-size: 0.8rem; }
}
</style>
