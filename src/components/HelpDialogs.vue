<script setup lang="ts">
import { t } from '@/locales'
import { useSettings } from '@/stores/settings'
import { vModal } from '@/app/modal'
const ui = useSettings()
const emit = defineEmits<{ reset: [] }>()
const terms = document.querySelector<HTMLTemplateElement>('#notices')?.content.textContent
function close() {
  ui.dialog = null
}
</script>

<template>
  <dialog id="keyHelp" v-if="ui.dialog === 'keys'" v-modal @cancel="close" aria-labelledby="keyTitle">
    <div class="row">
      <h2 id="keyTitle">{{ t('shortcutTitle') }}</h2>
      <button id="closeKeys" @click="close">{{ t('close') }}</button>
    </div>
    <dl>
      <dt>{{ t('openShortcut') }}</dt>
      <dd>
        <kbd>Ctrl</kbd>
        +
        <kbd>O</kbd>
      </dd>
      <dt>{{ t('undo') }} / {{ t('redo') }}</dt>
      <dd>Ctrl + Z / Ctrl + Y</dd>
      <dt>{{ t('redo') }}</dt>
      <dd>Ctrl + Shift + Z</dd>
      <dt>{{ t('all') }} / {{ t('removePages') }}</dt>
      <dd>Ctrl + A / Delete</dd>
      <dt>{{ t('selectSpan') }}</dt>
      <dd>
        <kbd>Shift</kbd>
        {{ t('click') }}
      </dd>
      <dt>{{ t('enlarge') }}</dt>
      <dd>{{ t('doubleClick') }}</dd>
      <dt>{{ t('turnPage') }}</dt>
      <dd>
        <kbd>←</kbd>
        <kbd>→</kbd>
      </dd>
      <dt>{{ t('moveByHandle') }}</dt>
      <dd>
        <kbd>Alt</kbd>
        +
        <kbd>←</kbd>
        /
        <kbd>→</kbd>
      </dd>
      <dt>{{ t('jumpEnds') }}</dt>
      <dd>
        <kbd>Alt</kbd>
        +
        <kbd>Home</kbd>
        /
        <kbd>End</kbd>
      </dd>
      <dt>{{ t('abort') }}</dt>
      <dd><kbd>Esc</kbd></dd>
    </dl>
  </dialog>
  <dialog id="leave" v-if="ui.dialog === 'leave'" v-modal @cancel="close" aria-labelledby="leaveTitle">
    <h2 id="leaveTitle">{{ t('leaveQuestion') }}</h2>
    <p>{{ t('leaveWarning') }}</p>
    <form method="dialog" class="bar">
      <button value="stay" @click.prevent="close">{{ t('stay') }}</button>
      <button class="main" value="home" @click.prevent="emit('reset')">{{ t('leave') }}</button>
    </form>
  </dialog>
  <dialog id="info" v-if="ui.dialog === 'help' || ui.dialog === 'license'" v-modal @cancel="close">
    <div class="row">
      <strong>PageCut</strong>
      <button id="close" @click="close">{{ t('dismiss') }}</button>
    </div>
    <div id="tips" v-show="ui.dialog === 'help'">
      <h2>{{ t('howExtract') }}</h2>
      <ol>
        <li>{{ t('howChoose') }}</li>
        <li>{{ t('howRange') }}</li>
        <li>{{ t('howDownload') }}</li>
      </ol>
      {{ t('howSelect') }}
      <h2>{{ t('howOrder') }}</h2>
      {{ t('orderGuide') }}
      <h2>{{ t('howSplit') }}</h2>
      {{ t('splitGuide') }}
      <h2>{{ t('howMerge') }}</h2>
      {{ t('mergeGuide') }}
      <br />
      <h2>{{ t('howOther') }}</h2>
      {{ t('otherGuide') }}
      <br />
      <br />
      {{ t('warning') }}
    </div>
    <pre id="terms" v-show="ui.dialog === 'license'">{{ terms }}</pre>
  </dialog>
</template>
