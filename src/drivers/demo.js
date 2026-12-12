'use strict';

/**
 * TV simulasi. Berguna untuk mencoba tampilan dan alur sebelum TV asli
 * tersambung. Tidak mengirim sinyal apa pun.
 */

const demoState = new Map();

const tv = {
  id: 'demo_tv',
  kind: 'tv',
  label: 'TV demo',
  hint: 'Perangkat simulasi, tidak mengirim sinyal apa pun.',
  needsMac: false,
  supportsApps: true,
  async test(device) {
    return { ok: true, name: device.name, model: 'Demovision 32"', paired: true };
  },
  async command(device, action, payload) {
    const state = demoState.get(device.id) || { keys: [], lastKey: '' };
    if (action === 'key') {
      state.lastKey = payload.key;
      state.keys.push({ key: payload.key, at: Date.now() });
      state.keys = state.keys.slice(-20);
      demoState.set(device.id, state);
      return { ok: true, demo: true, sent: payload.key, lastKey: payload.key };
    }
    if (action === 'source') {
      return { ok: true, demo: true, source: payload.source };
    }
    if (action === 'apps') {
      return {
        ok: true,
        apps: [
          { id: 'demo.netflix', name: 'Netflix' },
          { id: 'demo.youtube', name: 'YouTube' },
          { id: 'demo.spotify', name: 'Spotify' },
          { id: 'demo.prime', name: 'Prime Video' }
        ]
      };
    }
    if (action === 'launch') {
      return { ok: true, demo: true, appId: payload.appId };
    }
    throw new Error(`Aksi "${action}" tidak didukung TV demo`);
  }
};

module.exports = { tv };
