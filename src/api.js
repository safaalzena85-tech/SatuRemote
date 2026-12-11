'use strict';

const { config } = require('./config');
const store = require('./store');
const drivers = require('./drivers');
const { discover } = require('./discovery');
const { randomId, sleep, sendJson, sendError, readJson, cleanText, cleanHost, normalizeMac, lanAddresses } = require('./util');

const learnJobs = new Map();

const ctx = {
  get: (id) => store.get(id),
  update: (id, patch) => store.update(id, patch)
};

function deviceView(device) {
  const view = store.publicDevice(device);
  if (view.kind === 'ac') {
    view.codes = undefined;
    view.buttons = undefined;
    view.learnedStates = Object.keys(device.codes || {}).filter((key) => !key.startsWith('btn:'));
    view.buttonLabels = Object.keys(device.buttons || {});
  }
  return view;
}

function snapshot() {
  return {
    ok: true,
    app: { name: config.appName, version: config.version },
    hub: {
      port: config.port,
      addresses: lanAddresses().map((entry) => `http://${entry.address}:${config.port}`)
    },
    preferences: store.preferencesRef,
    devices: store.list().map(deviceView),
    drivers: drivers.list()
  };
}

function validateNewDevice(body) {
  const driver = drivers.get(String(body.driver || ''));
  if (!driver) throw Object.assign(new Error('Driver tidak dikenal'), { status: 400 });

  const kind = body.kind === 'ac' || body.kind === 'tv' ? body.kind : driver.kind;
  if (kind !== driver.kind) throw Object.assign(new Error('Jenis perangkat tidak cocok dengan driver'), { status: 400 });

  const name = cleanText(body.name, 40) || driver.label;
  const demo = driver.id.startsWith('demo_');
  const host = demo ? '' : cleanHost(body.host);
  if (!demo && !host) throw Object.assign(new Error('Alamat IP perangkat wajib diisi'), { status: 400 });

  const mac = normalizeMac(body.mac);
  if (driver.id === 'broadlink' && !mac) {
    throw Object.assign(new Error('MAC address Broadlink wajib diisi (bisa dari hasil pencarian)'), { status: 400 });
  }

  const device = {
    id: randomId('dev'),
    kind,
    driver: driver.id,
    name,
    host,
    port: Number(body.port) || 80,
    mac,
    model: cleanText(body.model, 60),
    devtype: Number(body.devtype) || 0,
    variant: body.variant === 'new' || body.variant === 'old' ? body.variant : '',
    paired: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  if (kind === 'ac') {
    device.state = { power: false, mode: 'cool', temp: 24, fan: 'auto' };
    device.codes = {};
    device.buttons = {};
  }
  return device;
}

function startLearn(device, target) {
  const driver = drivers.get(device.driver);
  if (typeof driver.beginLearn !== 'function') {
    throw Object.assign(new Error('Driver ini tidak mendukung perekaman kode'), { status: 400 });
  }

  const key = typeof driver.learnKey === 'function'
    ? driver.learnKey(target)
    : `learn:${Date.now()}`;
  const label = typeof driver.targetLabel === 'function' ? driver.targetLabel(target) : 'Kode IR';
  const previous = learnJobs.get(device.id);
  if (previous) previous.status = 'cancelled';

  const job = {
    id: randomId('job'),
    deviceId: device.id,
    status: 'waiting',
    key,
    label,
    target,
    startedAt: Date.now()
  };
  learnJobs.set(device.id, job);

  (async () => {
    try {
      await driver.beginLearn(device, target, ctx);
      const deadline = Date.now() + config.learnMs;
      while (Date.now() < deadline) {
        if (learnJobs.get(device.id) !== job) return;
        const code = await driver.pollLearn(device, ctx);
        if (code) {
          if (target.type === 'button') {
            const labelText = cleanText(target.label, 24);
            const buttons = { ...(device.buttons || {}), [labelText]: code };
            store.update(device.id, { buttons });
          } else {
            const codes = { ...(device.codes || {}), [key]: code };
            const next = { codes };
            if (target.type === 'off') {
              next.state = { ...device.state, power: false };
            } else if (target.type === 'state' && target.state) {
              next.state = { ...device.state, ...target.state, power: true };
            }
            store.update(device.id, next);
          }
          job.status = 'captured';
          job.code = code;
          job.finishedAt = Date.now();
          return;
        }
        await sleep(700);
      }
      job.status = 'timeout';
      job.finishedAt = Date.now();
    } catch (err) {
      job.status = 'error';
      job.error = err.message;
      job.finishedAt = Date.now();
    }
  })();

  return job;
}

function jobView(job) {
  if (!job) return null;
  return {
    id: job.id,
    status: job.status,
    key: job.key,
    label: job.label,
    target: job.target,
    error: job.error || '',
    hasCode: Boolean(job.code),
    elapsedMs: Date.now() - job.startedAt
  };
}

async function handle(req, res, url) {
  const segments = url.pathname.split('/').filter(Boolean);
  const method = req.method || 'GET';

  // /api/...
  const [, resource, id, sub] = segments;

  if (resource === 'health') {
    return sendJson(res, 200, {
      ok: true,
      app: config.appName,
      version: config.version,
      node: process.version,
      platform: process.platform,
      lanOnly: config.lanOnly,
      deviceCount: store.list().length
    });
  }

  if (resource === 'state' && method === 'GET') {
    return sendJson(res, 200, snapshot());
  }

  if (resource === 'discover' && method === 'POST') {
    const body = await readJson(req, config.maxJsonBytes);
    const result = await discover({ scan: body.scan !== false, timeout: Number(body.timeout) || config.discoverMs });
    return sendJson(res, 200, { ok: true, ...result, devices: result.devices.map((entry) => ({
      ...entry,
      known: store.list().some((device) => device.host === entry.host && device.driver === entry.driver)
    })) });
  }

  if (resource === 'preferences' && method === 'POST') {
    const body = await readJson(req, config.maxJsonBytes);
    const patch = {};
    if (typeof body.tvId === 'string') patch.tvId = body.tvId.slice(0, 40);
    if (typeof body.acId === 'string') patch.acId = body.acId.slice(0, 40);
    if (['dark', 'light'].includes(body.theme)) patch.theme = body.theme;
    const preferences = store.preferences(patch);
    return sendJson(res, 200, { ok: true, preferences });
  }

  if (resource === 'devices' && !id && method === 'POST') {
    const body = await readJson(req, config.maxJsonBytes);
    const existing = store.list().find(
      (device) => body.host && device.host === String(body.host).trim() && device.driver === body.driver
    );
    if (existing) {
      return sendJson(res, 200, { ok: true, device: deviceView(existing), existing: true });
    }
    const device = validateNewDevice(body);
    store.add(device);

    const preferences = { ...store.preferencesRef };
    if (device.kind === 'tv' && !preferences.tvId) preferences.tvId = device.id;
    if (device.kind === 'ac' && !preferences.acId) preferences.acId = device.id;
    store.preferences(preferences);

    return sendJson(res, 201, { ok: true, device: deviceView(device) });
  }

  if (resource === 'devices' && !id && method === 'GET') {
    return sendJson(res, 200, { ok: true, devices: store.list().map(deviceView) });
  }

  if (resource === 'devices' && id) {
    const device = store.get(id);
    if (!device) return sendError(res, 404, 'Perangkat tidak ditemukan');
    const driver = drivers.get(device.driver);
    if (!driver) return sendError(res, 400, 'Driver perangkat tidak tersedia');

    if (!sub && method === 'PATCH') {
      const body = await readJson(req, config.maxJsonBytes);
      const patch = {};
      if (typeof body.name === 'string') patch.name = cleanText(body.name, 40) || device.name;
      if (body.mac !== undefined) patch.mac = normalizeMac(body.mac);
      if (body.host !== undefined && !device.driver.startsWith('demo_')) {
        const host = cleanHost(body.host);
        if (!host) return sendError(res, 400, 'Alamat IP tidak valid');
        patch.host = host;
      }
      const updated = store.update(id, patch);
      drivers.forget(id);
      return sendJson(res, 200, { ok: true, device: deviceView(updated) });
    }

    if (!sub && method === 'DELETE') {
      learnJobs.delete(id);
      drivers.forget(id);
      store.remove(id);
      return sendJson(res, 200, { ok: true });
    }

    if (!sub && method === 'GET') {
      return sendJson(res, 200, { ok: true, device: deviceView(device) });
    }

    if (sub === 'command' && method === 'POST') {
      const body = await readJson(req, config.maxJsonBytes);
      if (!body.action) return sendError(res, 400, 'Aksi wajib diisi');
      try {
        const result = await driver.command(device, body.action, body, ctx);
        return sendJson(res, 200, { ok: true, ...result });
      } catch (err) {
        if (err.code === 'NEED_LEARN') {
          return sendJson(res, 409, {
            ok: false,
            error: err.message,
            code: 'NEED_LEARN',
            learn: err.learn || null
          });
        }
        return sendError(res, 502, err.message || 'Perintah gagal');
      }
    }

    if (sub === 'test' && method === 'POST') {
      try {
        const result = await driver.test(device, ctx);
        if (result && result.ok === false) {
          return sendJson(res, 200, { ok: false, ...result, error: result.message || 'Perangkat tidak merespons' });
        }
        store.update(id, { lastSeen: new Date().toISOString() });
        return sendJson(res, 200, { ok: true, ...result });
      } catch (err) {
        return sendError(res, 502, err.message || 'Gagal menguji perangkat');
      }
    }

    if (sub === 'connect' && method === 'POST') {
      try {
        const result = typeof driver.connect === 'function'
          ? await driver.connect(device, ctx)
          : await driver.test(device, ctx);
        if (result?.mac && !device.mac) store.update(id, { mac: result.mac });
        return sendJson(res, 200, { ok: true, ...result });
      } catch (err) {
        return sendError(res, 502, err.message || 'Gagal menghubungkan');
      }
    }

    if (sub === 'learn' && method === 'POST') {
      const body = await readJson(req, config.maxJsonBytes);
      const target = body.target || { type: 'state', state: device.state };
      try {
        const job = startLearn(device, target);
        return sendJson(res, 202, { ok: true, job: jobView(job) });
      } catch (err) {
        return sendError(res, err.status || 400, err.message);
      }
    }

    if (sub === 'learn' && method === 'GET') {
      const job = learnJobs.get(id);
      if (!job) return sendJson(res, 200, { ok: true, job: null });
      return sendJson(res, 200, { ok: true, job: jobView(job) });
    }

    if (sub === 'learn' && method === 'DELETE') {
      const job = learnJobs.get(id);
      if (job && job.status === 'waiting') job.status = 'cancelled';
      learnJobs.delete(id);
      return sendJson(res, 200, { ok: true });
    }

    if (sub === 'codes' && method === 'DELETE') {
      const key = url.searchParams.get('key') || '';
      const codes = { ...(device.codes || {}) };
      const buttons = { ...(device.buttons || {}) };
      let removed = false;
      if (codes[key]) {
        delete codes[key];
        removed = true;
      } else if (key.startsWith('btn:')) {
        const label = key.slice(4);
        if (buttons[label]) {
          delete buttons[label];
          removed = true;
        }
      }
      store.update(id, { codes, buttons });
      return sendJson(res, 200, { ok: true, removed });
    }

    if (sub === 'export' && method === 'GET') {
      const payload = {
        app: 'SatuRemote',
        version: 1,
        exportedAt: new Date().toISOString(),
        device: {
          name: device.name,
          driver: device.driver,
          devtype: device.devtype,
          model: device.model
        },
        codes: device.codes || {},
        buttons: device.buttons || {}
      };
      const body = Buffer.from(JSON.stringify(payload, null, 2));
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="saturemote-${id}.json"`,
        'Content-Length': body.length,
        'Cache-Control': 'no-store'
      });
      return res.end(body);
    }

    if (sub === 'import' && method === 'POST') {
      const body = await readJson(req, config.maxJsonBytes);
      if (!body || typeof body !== 'object') return sendError(res, 400, 'Berkas tidak valid');
      const incomingCodes = body.codes && typeof body.codes === 'object' && !Array.isArray(body.codes)
        ? body.codes
        : {};
      const incomingButtons = body.buttons && typeof body.buttons === 'object' && !Array.isArray(body.buttons)
        ? body.buttons
        : {};
      const codes = { ...(device.codes || {}), ...incomingCodes };
      const buttons = { ...(device.buttons || {}), ...incomingButtons };
      for (const [key, value] of Object.entries(codes)) {
        if (typeof value !== 'string' || value.length > 4000) delete codes[key];
      }
      for (const [key, value] of Object.entries(buttons)) {
        if (typeof value !== 'string' || value.length > 4000) delete buttons[key];
      }
      store.update(id, { codes, buttons });
      return sendJson(res, 200, {
        ok: true,
        codes: Object.keys(codes).length,
        buttons: Object.keys(buttons).length
      });
    }

    return sendError(res, 404, 'Endpoint tidak ditemukan');
  }

  return sendError(res, 404, 'Endpoint tidak ditemukan');
}

module.exports = { handle };
