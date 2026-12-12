'use strict';

const { config } = require('./config');
const store = require('./store');
const drivers = require('./drivers');
const { discover } = require('./discovery');
const { randomId, sendJson, sendError, readJson, cleanText, cleanHost, normalizeMac, lanAddresses } = require('./util');

const ctx = {
  get: (id) => store.get(id),
  update: (id, patch) => store.update(id, patch)
};

function deviceView(device) {
  return store.publicDevice(device);
}

function snapshot() {
  return {
    ok: true,
    app: { name: config.appName, version: config.version },
    hub: {
      port: config.port,
      scheme: config.scheme,
      secure: config.httpsActive,
      addresses: lanAddresses().map((entry) => `${config.scheme}://${entry.address}:${config.port}`)
    },
    preferences: store.preferencesRef,
    devices: store.list().map(deviceView),
    drivers: drivers.list()
  };
}

function validateNewDevice(body) {
  const driver = drivers.get(String(body.driver || ''));
  if (!driver) throw Object.assign(new Error('Driver tidak dikenal'), { status: 400 });

  const kind = 'tv';
  if (driver.kind !== kind) throw Object.assign(new Error('Driver ini bukan driver TV'), { status: 400 });

  const name = cleanText(body.name, 40) || driver.label;
  const demo = driver.id.startsWith('demo_');
  const host = demo ? '' : cleanHost(body.host);
  if (!demo && !host) throw Object.assign(new Error('Alamat IP TV wajib diisi'), { status: 400 });

  const mac = normalizeMac(body.mac);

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

  return device;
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
    if (!preferences.tvId) preferences.tvId = device.id;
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


    return sendError(res, 404, 'Endpoint tidak ditemukan');
  }

  return sendError(res, 404, 'Endpoint tidak ditemukan');
}

module.exports = { handle };
