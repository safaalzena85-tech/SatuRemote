'use strict';

const { sleep } = require('../util');
const { learnKey, targetLabel } = require('./ac-broadlink');

/**
 * Perangkat simulasi. Berguna untuk mencoba tampilan dan alur perekaman
 * kode sebelum hardware (Broadlink / TV) tersedia.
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

const ac = {
  id: 'demo_ac',
  kind: 'ac',
  label: 'AC demo',
  hint: 'Perangkat simulasi dengan perekaman kode palsu (1,5 detik).',
  needsMac: false,
  learnKey,
  targetLabel,
  async test(device) {
    return { ok: true, name: device.name, model: 'Demo AC 1 PK', paired: true };
  },
  async command(device, action, payload, ctx) {
    if (action === 'button') {
      return { ok: true, demo: true };
    }
    if (action !== 'set') throw new Error(`Aksi "${action}" tidak didukung AC demo`);
    ctx.update(device.id, { state: { ...(device.state || {}), ...payload.state } });
    return { ok: true, demo: true, state: { ...(device.state || {}), ...payload.state } };
  },
  async beginLearn(device, target, ctx) {
    const job = demoState.get(`learn:${device.id}`) || {};
    job.startedAt = Date.now();
    job.target = target;
    demoState.set(`learn:${device.id}`, job);
    return true;
  },
  async pollLearn(device) {
    const job = demoState.get(`learn:${device.id}`);
    if (!job) return null;
    if (Date.now() - job.startedAt < 1500) return null;
    demoState.delete(`learn:${device.id}`);
    const label = job.target?.label || job.target?.state?.mode || 'demo';
    return Buffer.from(`DEMO-IR:${label}:${job.target?.state?.temp || 24}`, 'utf8').toString('base64');
  }
};

module.exports = { tv, ac, sleep };
