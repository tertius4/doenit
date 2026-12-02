/**
 * Whether the app is busy syncing with the cloud, for the sync bar in the header. A counter, so overlapping syncs
 * (startup pull and a sync tick) do not switch each other off. Hidden while offline: a Firestore write only resolves
 * once the server confirms it, so a tick waits until the device is back online.
 */
class SyncStatus {
  count = $state(0);
  online = $state(navigator.onLine);
  active = $derived(this.count > 0 && this.online);

  constructor() {
    window.addEventListener("online", () => (this.online = true));
    window.addEventListener("offline", () => (this.online = false));
  }

  async track<T>(work: () => Promise<T>): Promise<T> {
    this.count++;
    try {
      return await work();
    } finally {
      this.count--;
    }
  }
}

const syncStatus = new SyncStatus();
export default syncStatus;
