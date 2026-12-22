<script lang="ts">
  import * as settings from "../lib/settings-state.svelte";

  let current = $derived(settings.section() === "about" && !settings.query());
</script>

<!-- Phoinix has no account: the identity card is the app itself and opens About. -->
<div class="identity-slot">
  <button
    type="button"
    class="settings-nav-item identity"
    data-plate
    aria-current={current ? "page" : undefined}
    onclick={() => settings.select("about")}
    ><img class="mark" src="/phoinix-icon.png" alt="" /><span class="copy"
      ><strong>Phoinix</strong><small>0.1.0</small></span
    ></button
  >
</div>

<style>
  .identity-slot {
    min-block-size: 46px;
    margin-block-end: 8px;
  }

  button.identity {
    gap: 10px;
    min-block-size: 46px;
    padding: 7px 9px;
  }

  .mark {
    flex: none;
    inline-size: 30px;
    block-size: 30px;
  }

  .copy {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-inline-size: 0;
  }

  strong,
  small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  strong {
    color: var(--color-text);
    font-size: 13px;
    font-weight: 550;
    line-height: 16px;
    letter-spacing: -0.01em;
  }

  small {
    color: var(--color-label-secondary);
    font-size: 11px;
    line-height: 15px;
  }
</style>
