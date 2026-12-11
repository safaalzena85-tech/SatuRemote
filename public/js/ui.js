const PATHS = {
  power: '<path d="M12 3v9"/><path d="M18.4 6.6a8 8 0 1 1-12.8 0"/>',
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  left: '<path d="M15 6l-6 6 6 6"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  check: '<path d="M5 13l4 4 10-10"/>',
  volup: '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9v6M14 12h6"/>',
  voldown: '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M14 12h6"/>',
  mute: '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l4 6M21 9l-4 6"/>',
  chup: '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 13l3-3 3 3"/>',
  chdown: '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 11l3 3 3-3"/>',
  play: '<path d="M8 4.5 19 12 8 19.5z"/>',
  pause: '<path d="M9 5v14M15 5v14"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  rewind: '<path d="M11 6 4 12l7 6z"/><path d="M20 6l-7 6 7 6z"/>',
  forward: '<path d="M13 6l7 6-7 6z"/><path d="M4 6l7 6-7 6z"/>',
  input: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 12h10m-3-3 3 3-3 3"/>',
  settings:
    '<path d="M4 7h8M17 7h3M4 17h3M12 17h8"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  trash: '<path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.35-5.65"/><path d="M20 4v5h-5"/>',
  scan: '<path d="M12 3a9 9 0 1 0 9 9"/><path d="M12 7a5 5 0 1 0 5 5"/><circle cx="12" cy="12" r="1.2"/>',
  tv: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9"/><path d="M12 7l-2 2M12 7l2 2"/>',
  fan: '<circle cx="12" cy="12" r="2.2"/><path d="M12 9.8c0-3 1.2-6.3 4.2-6.3 2.1 2.2 0 5.4-4.2 6.3zM14.2 12c3 0 6.3 1.2 6.3 4.2-2.2 2.1-5.4 0-6.3-4.2zM12 14.2c0 3-1.2 6.3-4.2 6.3-2.1-2.2 0-5.4 4.2-6.3zM9.8 12c-3 0-6.3-1.2-6.3-4.2 2.2-2.1 5.4 0 6.3 4.2z"/>',
  drop: '<path d="M12 3s6 6.4 6 10.4A6 6 0 0 1 6 13.4C6 9.4 12 3 12 3z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
  auto: '<path d="M20 12a8 8 0 1 1-2.35-5.65"/><path d="M20 4v5h-5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  guide: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
  link: '<path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1"/>',
  wifi: '<path d="M2 8.5a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0M8.5 15.5a6 6 0 0 1 7 0"/><circle cx="12" cy="19" r="1"/>',
  sparkle: '<path d="M12 3.5 13.7 9l5.5 1.7-5.5 1.7L12 18l-1.7-5.6L4.8 10.7 10.3 9z"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  recording: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/>',
  bolt: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
};

export function icon(name, size = 22, className = '') {
  const path = PATHS[name] || PATHS.info;
  return `<svg class="ico ${className}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

export function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

let toastTimer = null;
export function toast(message, type = 'info', duration = 2800) {
  const node = document.getElementById('toast');
  if (!node) return;
  node.textContent = message;
  node.className = `toast show toast-${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    node.className = 'toast';
  }, duration);
}

const modalEl = () => document.getElementById('modal');

export const modal = {
  open({ title = '', body = '', actions = [], onClose = null }) {
    const el = modalEl();
    if (!el) return;
    const buttons = actions
      .map(
        (action, index) =>
          `<button class="btn ${action.variant || ''}" data-modal-action="${index}">${esc(action.label)}</button>`
      )
      .join('');

    el.innerHTML = `
      <div class="modal-backdrop" data-modal-close></div>
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="modal-head">
          <h2>${esc(title)}</h2>
          <button class="icon-btn" data-modal-close aria-label="Tutup">${icon('close', 20)}</button>
        </div>
        <div class="modal-body">${body}</div>
        ${buttons ? `<div class="modal-actions">${buttons}</div>` : ''}
      </div>`;
    el.hidden = false;
    requestAnimationFrame(() => el.classList.add('open'));

    el.onclick = (event) => {
      if (event.target.closest('[data-modal-close]')) {
        modal.close();
        return;
      }
      const actionIndex = event.target.closest('[data-modal-action]')?.dataset.modalAction;
      if (actionIndex != null) {
        const action = actions[Number(actionIndex)];
        if (action?.onClick) action.onClick();
        else modal.close();
      }
    };

    el._onClose = onClose;
  },
  close() {
    const el = modalEl();
    if (!el || el.hidden) return;
    el.classList.remove('open');
    const onClose = el._onClose;
    el._onClose = null;
    setTimeout(() => {
      el.hidden = true;
      el.innerHTML = '';
    }, 180);
    if (onClose) onClose();
  }
};

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') modal.close();
});

export function confirmDialog(title, message, confirmLabel = 'Hapus') {
  return new Promise((resolve) => {
    let answered = false;
    modal.open({
      title,
      body: `<p class="modal-text">${esc(message)}</p>`,
      actions: [
        {
          label: 'Batal',
          onClick: () => {
            answered = true;
            modal.close();
            resolve(false);
          }
        },
        {
          label: confirmLabel,
          variant: 'danger',
          onClick: () => {
            answered = true;
            modal.close();
            resolve(true);
          }
        }
      ],
      onClose: () => {
        if (!answered) resolve(false);
      }
    });
  });
}

export function promptDialog({ title, label, value = '', placeholder = '', confirmLabel = 'Simpan' }) {
  return new Promise((resolve) => {
    let answered = false;
    modal.open({
      title,
      body: `
        <label class="field">
          <span>${esc(label)}</span>
          <input id="promptInput" type="text" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off" />
        </label>`,
      actions: [
        {
          label: 'Batal',
          onClick: () => {
            answered = true;
            modal.close();
            resolve(null);
          }
        },
        {
          label: confirmLabel,
          variant: 'primary',
          onClick: () => {
            const input = document.getElementById('promptInput');
            answered = true;
            modal.close();
            resolve(input ? input.value.trim() : '');
          }
        }
      ],
      onClose: () => {
        if (!answered) resolve(null);
      }
    });
    setTimeout(() => {
      const input = document.getElementById('promptInput');
      if (input) {
        input.focus();
        input.select();
        input.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            answered = true;
            modal.close();
            resolve(input.value.trim());
          }
        });
      }
    }, 60);
  });
}

export function statusPill(status) {
  if (status === 'busy') return '<span class="pill busy">mengirim…</span>';
  if (status === 'ok') return '<span class="pill ok">siap</span>';
  if (status === 'err') return '<span class="pill err">gagal</span>';
  return '<span class="pill">siap</span>';
}

export function deviceChips(devices, activeId, kind) {
  if (!devices.length) return '';
  return `
    <div class="chips" role="tablist" aria-label="Pilih perangkat">
      ${devices
        .map(
          (device) => `
        <button class="chip ${device.id === activeId ? 'active' : ''}" data-select="${esc(device.id)}" data-kind="${esc(kind)}" role="tab" aria-selected="${device.id === activeId}">
          ${icon(device.driver === 'demo_tv' || device.driver === 'demo_ac' ? 'sparkle' : kind === 'tv' ? 'tv' : 'snow', 16)}
          <span>${esc(device.name)}</span>
        </button>`
        )
        .join('')}
      <button class="chip ghost" data-action="add-device" data-kind="${esc(kind)}">${icon('plus', 16)}<span>Tambah</span></button>
    </div>`;
}
