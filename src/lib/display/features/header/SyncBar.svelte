<script>
  import syncStatus from "$domain/sync/sync-status.svelte";
  import { fade } from "svelte/transition";
</script>

{#if syncStatus.active}
  <div
    in:fade={{ delay: 300, duration: 150 }}
    out:fade={{ duration: 150 }}
    class="absolute bottom-0 inset-x-0 h-0.5 overflow-hidden pointer-events-none"
  >
    <div class="sync-strip h-full w-1/3 bg-primary"></div>
  </div>
{/if}

<style>
  .sync-strip {
    animation: sync-slide 1.2s ease-in-out infinite;
  }

  @keyframes sync-slide {
    from {
      transform: translateX(-100%);
    }
    to {
      transform: translateX(300%);
    }
  }
</style>
