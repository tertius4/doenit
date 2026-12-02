import firestore from "$services/firestore";
import versionGate from "$services/version-gate.svelte";
import { PullProcessor } from "./PullProcessor";
import { PushProcessor } from "./PushProcessor";
import syncStatus from "./sync-status.svelte";

class SyncEngine {
  private running = false;
  private dirty = false;
  private scheduled = false;
  private scheduledTimer: ReturnType<typeof setTimeout> | null = null;

  startRealtimeSync(scopes: string[]): () => void {
    const unsubscribers = scopes.map((scope_id) => firestore.subscribeItems(scope_id, () => this.requestTick()));
    return () => unsubscribers.forEach((unsub) => unsub());
  }

  requestTick() {
    if (this.scheduled) return;

    this.scheduled = true;

    this.scheduledTimer = setTimeout(() => {
      this.scheduled = false;
      this.scheduledTimer = null;
      this.tick();
    }, 100); // debounce
  }

  async flush() {
    if (this.scheduledTimer) {
      clearTimeout(this.scheduledTimer);
      this.scheduledTimer = null;
      this.scheduled = false;
    }

    await this.tick();
  }

  private async tick() {
    // A request that arrives mid-tick must not be lost: remember it and run again once finished.
    if (this.running) {
      this.dirty = true;
      return;
    }

    this.running = true;
    try {
      await syncStatus.track(() => this.run());
    } finally {
      this.running = false;
    }
  }

  private async run() {
    const is_outdated = await versionGate.isOutdated();
    if (is_outdated) return;

    do {
      this.dirty = false;
      await PushProcessor.run();
      await PullProcessor.run();
    } while (this.dirty);
  }
}

const syncEngine = new SyncEngine();
export default syncEngine;
