/* --- SALON GABY OPERATIONS CONTROLLER --- */

let adminPasscode = '';
let servicesCatalog = [];
let galleryMediaItems = [];
let dashboardInitialized = false;
let activeUploadsCount = 0;
let cmsCache = {};
let activeLibraryTargetInputId = null;

document.addEventListener('DOMContentLoaded', () => {
  initUnlockCheck();
});

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isVideoUrl(url) {
  if (!url) return false;
  const videoExtensions = ['.mp4', '.m4v', '.webm', '.ogg', '.mov', '.avi', '.mkv'];
  const lowercaseUrl = url.toLowerCase();
  return videoExtensions.some(ext => lowercaseUrl.includes(ext));
}

// ─── 1. UNLOCK PANEL CHECK ─────────────────────────────────────────────────

function initUnlockCheck() {
  const unlockForm = document.getElementById('unlock-form');
  const passkeyInput = document.getElementById('passkey');
  const lockView = document.getElementById('locked-state-view');
  const dashboardView = document.getElementById('unlocked-dashboard-view');
  const lockBtn = document.getElementById('lock-dashboard-btn');

  const cachedKey = sessionStorage.getItem('admin_passkey');
  if (cachedKey === 'gaby123') {
    adminPasscode = cachedKey;
    lockView.style.display = 'none';
    dashboardView.style.display = 'block';
    initDashboardPanel();
  }

  unlockForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const key = passkeyInput.value;

    if (key === 'gaby123') {
      adminPasscode = key;
      sessionStorage.setItem('admin_passkey', key);

      lockView.style.opacity = '0';
      setTimeout(() => {
        lockView.style.display = 'none';
        dashboardView.style.display = 'block';
        dashboardView.style.opacity = '0';
        setTimeout(() => {
          dashboardView.style.opacity = '1';
          dashboardView.style.transition = 'opacity 0.6s ease';
        }, 50);

        initDashboardPanel();
      }, 400);
      showToast('Dashboard Access Authorized.');
    } else {
      passkeyInput.value = '';
      passkeyInput.style.borderColor = '#c94c4c';
      showToast('Invalid access key.');
      setTimeout(() => {
        passkeyInput.style.borderColor = 'rgba(255, 255, 255, 0.2)';
      }, 1000);
    }
  });

  lockBtn.addEventListener('click', () => {
    sessionStorage.removeItem('admin_passkey');
    adminPasscode = '';

    dashboardView.style.display = 'none';
    lockView.style.display = 'flex';
    lockView.style.opacity = '1';
    passkeyInput.value = '';
    showToast('Dashboard Panel Locked.');
  });
}

// ─── 2. INITIALIZE DASHBOARD PANEL ─────────────────────────────────────────

async function initDashboardPanel() {
  if (!dashboardInitialized) {
    dashboardInitialized = true;
    initTabs();
    initServiceModal();
    initGalleryModal();
    initFileUploaders();
    initMediaLibraryModal();
    initCmsFormListeners();

    document.getElementById('add-service-btn')?.addEventListener('click', () => {
      openServiceModal(null);
    });
    document.getElementById('add-gallery-item-btn')?.addEventListener('click', () => {
      openGalleryModal(null);
    });
  }

  loadServices();
  await loadCmsDataIntoDashboard();
  loadGallery();
  initFontPicker();
  initDesignTab();
}

// ─── 3. TABS SWITCHING ─────────────────────────────────────────────────────

function initTabs() {
  const tabs = document.querySelectorAll('.dashboard-tab-btn');
  const panels = document.querySelectorAll('.tab-content-panel');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.target;
      tabs.forEach(t => t.classList.remove('active'));
      panels.forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(target)?.classList.add('active');
    });
  });
}

// ─── LIVE MEDIA PREVIEW HELPER ─────────────────────────────────────────────

function renderFieldPreview(inputId) {
  const inputEl = document.getElementById(inputId);
  const previewEl = document.getElementById(`preview-${inputId}`);
  if (!inputEl || !previewEl) return;

  const url = (inputEl.value || '').trim();
  if (!url) {
    previewEl.innerHTML = '';
    return;
  }

  if (isVideoUrl(url)) {
    previewEl.innerHTML = `<video src="${escapeHtml(url)}" muted playsinline loop autoplay></video><span>Video attached</span>`;
  } else {
    previewEl.innerHTML = `<img src="${escapeHtml(url)}" alt="preview" onerror="this.style.opacity='0.3'"><span>Picture attached</span>`;
  }
}

function wirePreviewInput(inputId) {
  const el = document.getElementById(inputId);
  if (!el || el.dataset.previewWired) return;
  el.dataset.previewWired = '1';
  el.addEventListener('input', () => renderFieldPreview(inputId));
}

// ─── 4. SERVICES CATALOG ───────────────────────────────────────────────────

function describeClickAction(s) {
  const action = s.click_action || 'same';
  if (action === 'whatsapp') return 'WhatsApp Booking';
  if (action === 'scroll_contact') return 'Scroll to Booking';
  if (action === 'link') return 'Custom Link';
  if (action === 'lightbox' && s.showcase_media_path) {
    return isVideoUrl(s.showcase_media_path) || s.showcase_media_type === 'video'
      ? 'Exterior → Plays Video'
      : 'Exterior → Showcase Photo';
  }
  return s.media_type === 'video' ? 'Video Lightbox' : 'Image Lightbox';
}

async function loadServices() {
  const container = document.getElementById('services-table-body');
  if (!container) return;
  try {
    const res = await fetch('/api/services', { cache: 'no-store' });
    if (!res.ok) throw new Error('API failed');
    servicesCatalog = await res.json();

    container.innerHTML = '';
    if (servicesCatalog.length === 0) {
      container.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:2rem;color:hsla(var(--text-color),0.5);">No services yet. Click "+ Add New Service" to start.</td></tr>`;
      return;
    }

    servicesCatalog.forEach((s, idx) => {
      const mediaHtml = s.media_path
        ? (isVideoUrl(s.media_path)
          ? `<video src="${escapeHtml(s.media_path)}" style="width:80px;height:50px;object-fit:cover;border-radius:4px;" muted></video>`
          : `<img src="${escapeHtml(s.media_path)}" style="width:80px;height:50px;object-fit:cover;border-radius:4px;" loading="lazy">`)
        : `<div style="width:80px;height:50px;border-radius:4px;background:hsla(var(--border-color),0.3);display:flex;align-items:center;justify-content:center;font-size:0.65rem;color:hsla(var(--text-color),0.4);">No media</div>`;

      const hiddenTag = s.is_visible === 0
        ? `<span class="status-badge status-badge--cancelled" style="margin-left:0.4rem;font-size:0.65rem;">Hidden</span>`
        : '';

      const badgeTag = s.badge_text
        ? `<span class="status-badge" style="background:hsla(var(--primary-color),0.15);color:hsl(var(--primary-color));margin-left:0.4rem;font-size:0.65rem;">${escapeHtml(s.badge_text)}</span>`
        : '';

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>
          <div style="display:flex;align-items:center;gap:0.35rem;">
            <strong>#${idx + 1}</strong>
            <button type="button" class="inventory-save-btn move-svc-btn" data-id="${s.id}" data-dir="-1" title="Move Up" style="padding:0.2rem 0.45rem;" ${idx === 0 ? 'disabled style="opacity:0.3;padding:0.2rem 0.45rem;"' : ''}>▲</button>
            <button type="button" class="inventory-save-btn move-svc-btn" data-id="${s.id}" data-dir="1" title="Move Down" style="padding:0.2rem 0.45rem;" ${idx === servicesCatalog.length - 1 ? 'disabled style="opacity:0.3;padding:0.2rem 0.45rem;"' : ''}>▼</button>
          </div>
        </td>
        <td>
          <div style="display:flex;align-items:center;gap:1rem;">
            ${mediaHtml}
            <div>
              <strong>${escapeHtml(s.name)}</strong>${badgeTag}${hiddenTag}
            </div>
          </div>
        </td>
        <td style="max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(s.description)}</td>
        <td>
          <span class="status-badge status-badge--${(s.showcase_media_type === 'video' || isVideoUrl(s.showcase_media_path) || s.media_type === 'video') ? 'pending' : 'completed'}">
            ${escapeHtml(describeClickAction(s))}
          </span>
        </td>
        <td>
          <div style="display:flex;gap:0.5rem;">
            <button type="button" class="inventory-save-btn edit-service-btn" data-id="${s.id}">Edit</button>
            <button type="button" class="inventory-save-btn delete-service-btn" data-id="${s.id}"
              style="background:hsla(0,62%,50%,0.1);color:hsl(0,62%,50%);border-color:hsla(0,62%,50%,0.3);">Delete</button>
          </div>
        </td>
      `;
      container.appendChild(tr);
    });

    container.querySelectorAll('.move-svc-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = parseInt(btn.dataset.id, 10);
        const dir = parseInt(btn.dataset.dir, 10);
        const idx = servicesCatalog.findIndex(s => s.id === id);
        const targetIdx = idx + dir;
        if (idx < 0 || targetIdx < 0 || targetIdx >= servicesCatalog.length) return;
        const reordered = [...servicesCatalog];
        const [moved] = reordered.splice(idx, 1);
        reordered.splice(targetIdx, 0, moved);
        try {
          const r = await fetch('/api/admin/services/reorder', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-access-key': adminPasscode },
            body: JSON.stringify({ orderedIds: reordered.map(x => x.id) })
          });
          if (!r.ok) throw new Error('Reorder failed');
          showToast('Service order updated!');
          loadServices();
        } catch (err) {
          showToast('Failed to reorder services.');
        }
      });
    });

    container.querySelectorAll('.edit-service-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = parseInt(btn.dataset.id, 10);
        const service = servicesCatalog.find(s => s.id === id);
        if (service) openServiceModal(service);
      });
    });

    container.querySelectorAll('.delete-service-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        if (!confirm(`Delete service #${id}? This cannot be undone.`)) return;
        try {
          const res = await fetch(`/api/admin/services/${id}`, {
            method: 'DELETE',
            headers: { 'x-access-key': adminPasscode }
          });
          if (!res.ok) throw new Error('Delete failed');
          showToast('Service deleted.');
          loadServices();
        } catch (err) {
          showToast('Failed to delete service.');
        }
      });
    });

  } catch (error) {
    console.error('Error loading services:', error);
    container.innerHTML = `<tr><td colspan="5" style="text-align: center; padding: 2rem; color: #c94c4c;">Failed to load services.</td></tr>`;
  }
}

// ─── 5. SERVICE MODAL CONFIG & SAVE ────────────────────────────────────────

function syncServiceModalConditionalFields() {
  const action = document.getElementById('edit-service-click-action')?.value || 'lightbox';
  const showcaseGroup = document.getElementById('service-showcase-group');
  const linkGroup = document.getElementById('service-custom-link-group');
  // Always keep On-Click Video/Photo visible for both lightbox & same so users can attach a video anytime
  if (showcaseGroup) showcaseGroup.style.display = (action === 'lightbox' || action === 'same') ? 'block' : 'none';
  if (linkGroup) linkGroup.style.display = action === 'link' ? 'block' : 'none';
}

function initServiceModal() {
  const modal = document.getElementById('service-edit-modal');
  const closeBtn = document.getElementById('service-modal-close');
  const cancelBtn = document.getElementById('btn-cancel-service-edit');
  const form = document.getElementById('service-modal-form');
  const actionSelect = document.getElementById('edit-service-click-action');

  wirePreviewInput('edit-service-media-path');
  wirePreviewInput('edit-service-hover-path');
  wirePreviewInput('edit-service-showcase-path');

  actionSelect?.addEventListener('change', syncServiceModalConditionalFields);

  const closeModal = () => modal.classList.remove('active');
  closeBtn.addEventListener('click', closeModal);
  cancelBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (activeUploadsCount > 0) {
      showToast('Please wait for the file upload to finish...');
      return;
    }

    const saveBtn = document.getElementById('btn-save-service');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    const id = document.getElementById('edit-service-id').value;
    const mediaPath = document.getElementById('edit-service-media-path').value.trim();
    const showcasePath = document.getElementById('edit-service-showcase-path').value.trim();
    const mediaType = document.getElementById('edit-service-media-type').value;
    const showcaseType = document.getElementById('edit-service-showcase-type').value;
    let clickAction = document.getElementById('edit-service-click-action').value;
    if (showcasePath && clickAction === 'same') {
      clickAction = 'lightbox';
    }

    const serviceData = {
      name: document.getElementById('edit-service-name').value.trim(),
      description: document.getElementById('edit-service-desc').value.trim(),
      media_type: isVideoUrl(mediaPath) ? 'video' : mediaType,
      media_path: mediaPath,
      hover_media_path: document.getElementById('edit-service-hover-path').value.trim(),
      click_action: clickAction,
      showcase_media_path: showcasePath,
      showcase_media_type: isVideoUrl(showcasePath) ? 'video' : showcaseType,
      custom_link: document.getElementById('edit-service-custom-link').value.trim(),
      button_text: document.getElementById('edit-service-button-text').value.trim() || 'View Showcase',
      badge_text: document.getElementById('edit-service-badge').value.trim(),
      show_play_badge: document.getElementById('edit-service-play-badge').checked ? 1 : 0,
      is_visible: document.getElementById('edit-service-visible').checked ? 1 : 0
    };

    const isAdd = !id;
    const url = isAdd ? '/api/admin/services/add' : `/api/admin/services/${id}/update`;

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-access-key': adminPasscode },
        body: JSON.stringify(serviceData)
      });
      if (!res.ok) throw new Error('Service save failed');
      const result = await res.json();
      if (result.success) {
        showToast(isAdd ? 'New service added & saved!' : 'Service updated & saved!');
        closeModal();
        loadServices();
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to save service.');
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save Service';
    }
  });
}

function openServiceModal(s) {
  const modalTitle = document.querySelector('#service-edit-modal .product-modal-box h3');
  document.getElementById('edit-service-id').value = s ? s.id : '';
  document.getElementById('edit-service-name').value = s ? (s.name || '') : '';
  document.getElementById('edit-service-desc').value = s ? (s.description || '') : '';
  document.getElementById('edit-service-badge').value = s ? (s.badge_text || '') : '';
  document.getElementById('edit-service-media-type').value = s ? (s.media_type || 'image') : 'image';
  document.getElementById('edit-service-media-path').value = s ? (s.media_path || '') : '';
  document.getElementById('edit-service-hover-path').value = s ? (s.hover_media_path || '') : '';

  const defaultAction = s
    ? ((s.click_action && s.click_action !== 'same') ? s.click_action : (s.showcase_media_path ? 'lightbox' : 'lightbox'))
    : 'lightbox';
  document.getElementById('edit-service-click-action').value = defaultAction;
  document.getElementById('edit-service-showcase-type').value = s ? (s.showcase_media_type || 'video') : 'video';
  document.getElementById('edit-service-showcase-path').value = s ? (s.showcase_media_path || '') : '';
  document.getElementById('edit-service-custom-link').value = s ? (s.custom_link || '') : '';
  document.getElementById('edit-service-button-text').value = s ? (s.button_text || 'View Showcase') : 'View Showcase';
  document.getElementById('edit-service-play-badge').checked = s ? (s.show_play_badge !== 0) : true;
  document.getElementById('edit-service-visible').checked = s ? (s.is_visible !== 0) : true;

  syncServiceModalConditionalFields();
  renderFieldPreview('edit-service-media-path');
  renderFieldPreview('edit-service-hover-path');
  renderFieldPreview('edit-service-showcase-path');

  if (modalTitle) modalTitle.textContent = s ? `Edit: ${s.name}` : 'Add New Service';
  document.getElementById('service-edit-modal').classList.add('active');
}

// ─── 6. CMS FORM COPY EDITOR (ALL SITE CONTENT) ────────────────────────────

const CMS_FIELDS = [
  'site_page_title', 'site_meta_desc', 'logo_text',
  'nav_link_about', 'nav_link_services', 'nav_link_hours', 'nav_link_contact', 'nav_link_book', 'nav_link_dashboard',
  'hero_eyebrow', 'hero_title', 'hero_desc', 'hero_btn1', 'hero_btn2',
  'hero_caption_left', 'hero_caption_right', 'hero_image_url', 'hero_feature_url',
  'intro_eyebrow', 'intro_title', 'intro_desc1', 'intro_desc2',
  'intro_bridal_badge', 'intro_bridal_photo', 'intro_bridal_click_media',
  'intro_certificates_badge', 'intro_certificates_photo', 'intro_certificates_click_media',
  'services_eyebrow', 'services_title', 'services_desc',
  'gallery_eyebrow', 'gallery_title', 'gallery_desc',
  'hours_eyebrow', 'hours_title', 'hours_desc',
  'hours_summer_eyebrow', 'hours_summer_bg', 'hours_summer_icon', 'hours_summer_title',
  'hours_summer_line1', 'hours_summer_line2', 'hours_summer_line3',
  'hours_winter_eyebrow', 'hours_winter_bg', 'hours_winter_icon', 'hours_winter_title',
  'hours_winter_line1', 'hours_winter_line2', 'hours_winter_line3',
  'contact_eyebrow', 'contact_section_title', 'contact_section_desc',
  'address_title', 'address_label1', 'address_line1', 'address_label2', 'address_line2', 'address_label3', 'address_line3',
  'address_map_btn', 'address_map_link',
  'contact_title', 'contact_label_phone', 'contact_phone',
  'contact_label_whatsapp', 'contact_whatsapp',
  'contact_label_email', 'contact_email',
  'credentials_label_instagram', 'credentials_instagram',
  'credentials_label_facebook', 'credentials_facebook',
  'extra_socials',
  'res_stat1_num', 'res_stat1_suffix', 'res_stat1_label',
  'res_stat2_num', 'res_stat2_suffix', 'res_stat2_label',
  'res_stat3_num', 'res_stat3_suffix', 'res_stat3_label',
  'res_eyebrow', 'res_title', 'res_desc', 'res_btn_whatsapp', 'res_btn_phone',
  'footer_desc', 'footer_col1_title', 'footer_col2_title',
  'footer_address', 'footer_phone', 'footer_email', 'footer_copyright', 'footer_partner_badge'
];

const CMS_MEDIA_PREVIEW_IDS = [
  'input-hero_image_url',
  'input-hero_feature_url',
  'input-intro_bridal_photo',
  'input-intro_bridal_click_media',
  'input-intro_certificates_photo',
  'input-intro_certificates_click_media'
];

function setUnsavedState(unsaved) {
  const badge = document.getElementById('cms-unsaved-badge');
  if (!badge) return;
  if (unsaved) {
    badge.textContent = '● Unsaved edits — click Publish to save';
    badge.style.color = '#d4af37';
  } else {
    badge.textContent = '✓ All changes saved to database';
    badge.style.color = '#4caf50';
  }
}

function initCmsFormListeners() {
  const form = document.getElementById('cms-editor-form');
  if (!form) return;

  CMS_MEDIA_PREVIEW_IDS.forEach(wirePreviewInput);
  initExtraSocialsEditor();

  form.addEventListener('input', () => setUnsavedState(true));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (activeUploadsCount > 0) {
      showToast('Please wait for file upload to finish before publishing.');
      return;
    }

    const submitBtns = form.querySelectorAll('button[type="submit"]');
    submitBtns.forEach(b => { b.textContent = 'Publishing...'; b.disabled = true; });

    const updates = {};
    CMS_FIELDS.forEach(f => {
      const input = document.getElementById(`input-${f}`);
      if (input) updates[f] = input.value;
    });

    try {
      const postRes = await fetch('/api/content', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-access-key': adminPasscode
        },
        body: JSON.stringify(updates)
      });

      if (!postRes.ok) throw new Error('CMS save failed');
      Object.assign(cmsCache, updates);
      setUnsavedState(false);
      showToast('All storefront changes saved & published live!');
    } catch (err) {
      console.error(err);
      showToast('Failed to save storefront settings.');
    } finally {
      submitBtns.forEach(b => { b.textContent = 'Publish Storefront Changes'; b.disabled = false; });
    }
  });
}

async function loadCmsDataIntoDashboard() {
  try {
    const res = await fetch('/api/content', { cache: 'no-store' });
    if (!res.ok) throw new Error('Failed to load content');
    const content = await res.json();
    cmsCache = content || {};

    CMS_FIELDS.forEach(key => {
      const input = document.getElementById(`input-${key}`);
      if (input && content[key] !== undefined && content[key] !== null) {
        input.value = content[key];
      }
    });

    CMS_MEDIA_PREVIEW_IDS.forEach(renderFieldPreview);
    renderExtraSocialsEditor();
    setUnsavedState(false);
  } catch (error) {
    console.error('Error loading CMS copy details:', error);
    showToast('Failed to load site copy data.');
  }
}

// ─── 7. TOAST SYSTEM ───────────────────────────────────────────────────────

function showToast(message) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `
    <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
      <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
    <span>${escapeHtml(message)}</span>
  `;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('fade-out');
    toast.addEventListener('transitionend', () => toast.remove());
  }, 2800);
}

// ─── 8. GALLERY MEDIA CONTROLS ─────────────────────────────────────────────

async function loadGallery() {
  const container = document.getElementById('gallery-table-body');
  if (!container) return;
  try {
    const res = await fetch('/api/gallery', { cache: 'no-store' });
    if (!res.ok) throw new Error('API failed');
    galleryMediaItems = await res.json();

    container.innerHTML = '';
    if (galleryMediaItems.length === 0) {
      container.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:2rem;color:hsla(var(--text-color),0.5);">Gallery is empty. Click "+ Add New Media Item" to upload your first photo or video.</td></tr>`;
      return;
    }

    galleryMediaItems.forEach(item => {
      const thumbUrl = item.thumb || item.url;
      const mediaHtml = isVideoUrl(thumbUrl)
        ? `<video src="${escapeHtml(thumbUrl)}" style="width:80px;height:50px;object-fit:cover;border-radius:4px;" muted></video>`
        : `<img src="${escapeHtml(thumbUrl)}" style="width:80px;height:50px;object-fit:cover;border-radius:4px;" loading="lazy">`;

      const hiddenTag = item.is_visible === 0
        ? `<span class="status-badge status-badge--cancelled" style="margin-left:0.4rem;font-size:0.65rem;">Hidden</span>`
        : '';

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${mediaHtml}</td>
        <td><strong>${escapeHtml(item.title)}</strong>${hiddenTag}</td>
        <td><span class="status-badge" style="background:hsla(var(--primary-color),0.1);color:hsl(var(--primary-color));font-size:0.75rem;">${escapeHtml(item.tag || '—')}</span></td>
        <td><span class="status-badge status-badge--${item.type === 'video' ? 'pending' : 'completed'}">${escapeHtml(item.type)}</span></td>
        <td>
          <div style="display:flex;gap:0.5rem;">
            <button type="button" class="inventory-save-btn edit-gallery-btn" data-id="${item.id}">Edit</button>
            <button type="button" class="inventory-save-btn delete-gallery-btn" data-id="${item.id}"
              style="background:hsla(0,62%,50%,0.1);color:hsl(0,62%,50%);border-color:hsla(0,62%,50%,0.3);">Delete</button>
          </div>
        </td>
      `;
      container.appendChild(tr);
    });

    container.querySelectorAll('.edit-gallery-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = parseInt(btn.dataset.id, 10);
        const item = galleryMediaItems.find(g => g.id === id);
        if (item) openGalleryModal(item);
      });
    });

    container.querySelectorAll('.delete-gallery-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        if (!confirm('Delete this gallery item? This cannot be undone.')) return;
        try {
          const res = await fetch(`/api/admin/gallery/${id}`, {
            method: 'DELETE',
            headers: { 'x-access-key': adminPasscode }
          });
          if (!res.ok) throw new Error('Delete failed');
          showToast('Gallery item deleted.');
          loadGallery();
        } catch (err) {
          showToast('Failed to delete item.');
        }
      });
    });

  } catch (error) {
    console.error('Error loading gallery table:', error);
    container.innerHTML = `<tr><td colspan="5" style="text-align: center; padding: 2rem; color: #c94c4c;">Failed to load media list.</td></tr>`;
  }
}

function initGalleryModal() {
  const modal = document.getElementById('gallery-edit-modal');
  const closeBtn = document.getElementById('gallery-modal-close');
  const cancelBtn = document.getElementById('btn-cancel-gal-edit');
  const form = document.getElementById('gallery-modal-form');

  wirePreviewInput('edit-gal-thumb');
  wirePreviewInput('edit-gal-url');

  const closeModal = () => modal.classList.remove('active');
  closeBtn.addEventListener('click', closeModal);
  cancelBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (activeUploadsCount > 0) {
      showToast('Please wait for the file upload to finish...');
      return;
    }

    const saveBtn = document.getElementById('btn-save-gal');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    const id = document.getElementById('edit-gal-id').value;
    const galUrl = document.getElementById('edit-gal-url').value.trim();
    const galThumb = document.getElementById('edit-gal-thumb').value.trim() || galUrl;

    const galData = {
      title: document.getElementById('edit-gal-title').value.trim(),
      tag: document.getElementById('edit-gal-tag').value.trim(),
      type: isVideoUrl(galUrl) ? 'video' : document.getElementById('edit-gal-type').value,
      url: galUrl,
      thumb: galThumb,
      is_visible: document.getElementById('edit-gal-visible').checked ? 1 : 0
    };

    const isAdd = !id;
    const url = isAdd ? '/api/admin/gallery/add' : `/api/admin/gallery/${id}/update`;

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-access-key': adminPasscode },
        body: JSON.stringify(galData)
      });
      if (!res.ok) throw new Error('Gallery save failed');
      const result = await res.json();
      if (result.success) {
        showToast(isAdd ? 'Gallery item added & saved!' : 'Gallery item updated & saved!');
        closeModal();
        loadGallery();
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to save gallery item.');
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save Media';
    }
  });
}

function openGalleryModal(item) {
  const modalTitle = document.querySelector('#gallery-edit-modal .product-modal-box h3');
  document.getElementById('edit-gal-id').value = item ? item.id : '';
  document.getElementById('edit-gal-title').value = item ? (item.title || '') : '';
  document.getElementById('edit-gal-tag').value = item ? (item.tag || '') : '';
  document.getElementById('edit-gal-type').value = item ? (item.type || 'image') : 'image';
  document.getElementById('edit-gal-url').value = item ? (item.url || '') : '';
  document.getElementById('edit-gal-thumb').value = item ? (item.thumb || '') : '';
  document.getElementById('edit-gal-visible').checked = item ? (item.is_visible !== 0) : true;

  renderFieldPreview('edit-gal-thumb');
  renderFieldPreview('edit-gal-url');

  if (modalTitle) modalTitle.textContent = item ? `Edit: ${item.title}` : 'Add New Gallery Item';
  document.getElementById('gallery-edit-modal').classList.add('active');
}

// ─── 9. FILE UPLOADERS + AUTO-SAVE + PREVIEW ──────────────────────────────

function initFileUploaders() {
  document.addEventListener('click', async (e) => {
    const clearBtn = e.target.closest('.clear-media-btn');
    if (clearBtn) {
      const targetInputId = clearBtn.dataset.target;
      const targetTextEl = document.getElementById(targetInputId);
      if (targetTextEl) {
        targetTextEl.value = '';
        renderFieldPreview(targetInputId);

        const cmsKey = targetInputId.replace(/^input-/, '');
        if (targetInputId.startsWith('input-') && CMS_FIELDS.includes(cmsKey)) {
          try {
            await fetch('/api/content', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-access-key': adminPasscode },
              body: JSON.stringify({ [cmsKey]: '' })
            });
            showToast('Media cleared & saved to database.');
          } catch {
            showToast('Cleared — click Publish to save.');
          }
        } else {
          showToast('Media cleared! Click Save to confirm.');
        }
      }
    }
  });

  document.addEventListener('change', async (e) => {
    if (e.target && e.target.classList.contains('file-uploader-input')) {
      const fileInput = e.target;
      const targetInputId = fileInput.dataset.target;
      const typeTargetId = fileInput.dataset.typeTarget;
      const file = fileInput.files[0];
      if (!file) return;

      const targetTextEl = document.getElementById(targetInputId);
      if (!targetTextEl) return;

      const labelEl = fileInput.parentElement;
      const originalText = labelEl.childNodes[0].textContent;
      labelEl.childNodes[0].textContent = 'Uploading...';
      labelEl.style.pointerEvents = 'none';
      labelEl.style.opacity = '0.7';
      activeUploadsCount++;

      const formData = new FormData();
      formData.append('file', file);

      try {
        const res = await fetch('/api/admin/upload', {
          method: 'POST',
          headers: { 'x-access-key': adminPasscode },
          body: formData
        });

        const data = await res.json();
        if (!res.ok || !data.success || !data.url) {
          throw new Error(data.error || 'File upload failed');
        }

        targetTextEl.value = data.url;
        renderFieldPreview(targetInputId);

        if (typeTargetId) {
          const typeEl = document.getElementById(typeTargetId);
          if (typeEl) {
            typeEl.value = data.mediaType === 'video' ? 'video' : 'image';
          }
        }

        // Auto-save CMS media fields immediately to DB
        const cmsKey = targetInputId.replace(/^input-/, '');
        if (targetInputId.startsWith('input-') && CMS_FIELDS.includes(cmsKey)) {
          try {
            const saveRes = await fetch('/api/content', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-access-key': adminPasscode },
              body: JSON.stringify({ [cmsKey]: data.url })
            });
            if (!saveRes.ok) throw new Error('Save failed');
            cmsCache[cmsKey] = data.url;
            showToast('Uploaded & saved permanently to database!');
          } catch {
            showToast('Uploaded — click Publish to save.');
          }
        } else {
          showToast('File uploaded & stored in database! Click Save to attach to card.');
        }
      } catch (error) {
        console.error(error);
        showToast(error.message || 'Failed to upload file.');
      } finally {
        activeUploadsCount = Math.max(0, activeUploadsCount - 1);
        labelEl.childNodes[0].textContent = originalText;
        labelEl.style.pointerEvents = 'auto';
        labelEl.style.opacity = '1';
        fileInput.value = '';
      }
    }
  });
}

// ─── 10. SAVED DATABASE MEDIA LIBRARY MODAL ────────────────────────────────

function initMediaLibraryModal() {
  const modal = document.getElementById('media-library-modal');
  const closeBtn = document.getElementById('media-library-close');
  if (!modal) return;

  const closeModal = () => modal.classList.remove('active');
  closeBtn?.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

  document.addEventListener('click', async (e) => {
    const libBtn = e.target.closest('.open-library-btn');
    if (!libBtn) return;

    activeLibraryTargetInputId = libBtn.dataset.target;
    const body = document.getElementById('media-library-body');
    body.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:2rem;opacity:0.6;">Loading saved media from database...</div>';
    modal.classList.add('active');

    try {
      const res = await fetch('/api/admin/media', {
        headers: { 'x-access-key': adminPasscode },
        cache: 'no-store'
      });
      if (!res.ok) throw new Error('Failed');
      const items = await res.json();

      if (!items.length) {
        body.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:2.5rem;opacity:0.6;">No uploaded media saved in the database yet. Upload using Browse... first!</div>';
        return;
      }

      body.innerHTML = '';
      items.forEach(item => {
        const card = document.createElement('div');
        card.className = 'media-lib-item';
        const thumb = item.mediaType === 'video'
          ? `<video src="${escapeHtml(item.url)}" muted playsinline></video>`
          : `<img src="${escapeHtml(item.url)}" loading="lazy">`;
        card.innerHTML = `${thumb}<small>${escapeHtml(item.filename)}</small>`;
        card.addEventListener('click', async () => {
          const targetEl = document.getElementById(activeLibraryTargetInputId);
          if (targetEl) {
            targetEl.value = item.url;
            renderFieldPreview(activeLibraryTargetInputId);

            // Auto-update type dropdown if applicable
            if (activeLibraryTargetInputId === 'edit-service-media-path') {
              document.getElementById('edit-service-media-type').value = item.mediaType;
            } else if (activeLibraryTargetInputId === 'edit-service-showcase-path') {
              document.getElementById('edit-service-showcase-type').value = item.mediaType;
            } else if (activeLibraryTargetInputId === 'edit-gal-url') {
              document.getElementById('edit-gal-type').value = item.mediaType;
            }

            // Auto-save CMS fields
            const cmsKey = activeLibraryTargetInputId.replace(/^input-/, '');
            if (activeLibraryTargetInputId.startsWith('input-') && CMS_FIELDS.includes(cmsKey)) {
              await fetch('/api/content', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-access-key': adminPasscode },
                body: JSON.stringify({ [cmsKey]: item.url })
              });
              showToast('Selected from Library & saved!');
            } else {
              showToast('Selected from Library!');
            }
          }
          closeModal();
        });
        body.appendChild(card);
      });
    } catch (err) {
      body.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:2rem;color:#c94c4c;">Could not load media library.</div>';
    }
  });
}

// ─── 11. FONT & TYPOGRAPHY STUDIO ──────────────────────────────────────────

let currentBodyFont = 'default';
let currentHeadingFont = 'inherit';
let activeFontTarget = 'site_font';
let fontPickerInitialized = false;

function previewFontsInDashboard(bodyKey, headingKey) {
  const resolve = window.resolveFontEntry;
  const loadG = window.loadGoogleFontEntry;
  if (!resolve || !loadG) return;

  const bFont = resolve(bodyKey || 'default');
  loadG(bFont);
  const hFont = (!headingKey || headingKey === 'inherit') ? bFont : resolve(headingKey);
  loadG(hFont);

  const previewHeading = document.getElementById('font-preview-heading');
  const previewBody = document.getElementById('font-preview-body');
  const summary = document.getElementById('font-active-summary');
  if (previewHeading) previewHeading.style.fontFamily = hFont.stack;
  if (previewBody) previewBody.style.fontFamily = bFont.stack;
  if (summary) {
    summary.textContent = `Body: ${bFont.label} · Headings: ${headingKey === 'inherit' ? 'Matches Body' : hFont.label}`;
  }
}

async function saveFontChoice(targetKey, fontVal, label) {
  if (targetKey === 'site_font') currentBodyFont = fontVal;
  else currentHeadingFont = fontVal;

  previewFontsInDashboard(currentBodyFont, currentHeadingFont);

  try {
    const r = await fetch('/api/content', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-access-key': adminPasscode },
      body: JSON.stringify({ [targetKey]: fontVal })
    });
    if (!r.ok) throw new Error('Save failed');
    showToast(`${targetKey === 'site_font' ? 'Body' : 'Headings'} font set to ${label} — live on website!`);
  } catch (e) {
    showToast('Failed to save font selection.');
  }
}

function initFontPicker() {
  const container = document.getElementById('font-picker-container');
  if (!container) return;

  currentBodyFont = cmsCache['site_font'] || 'default';
  currentHeadingFont = cmsCache['heading_font'] || 'inherit';
  previewFontsInDashboard(currentBodyFont, currentHeadingFont);

  if (fontPickerInitialized) return;
  fontPickerInitialized = true;

  const fontsList = window.SALON_FONTS || [];
  const loadG = window.loadGoogleFontEntry;

  // Target Switcher (Body vs Headings)
  document.querySelectorAll('.font-target-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      activeFontTarget = btn.dataset.target;
      document.querySelectorAll('.font-target-btn').forEach(b => {
        b.classList.remove('btn--solid', 'active');
        b.classList.add('btn--line');
      });
      btn.classList.remove('btn--line');
      btn.classList.add('btn--solid', 'active');

      const resetBtn = document.getElementById('reset-heading-inherit-btn');
      if (resetBtn) resetBtn.style.display = activeFontTarget === 'heading_font' ? 'inline-block' : 'none';
      renderFontCards(document.getElementById('font-search')?.value || '', document.getElementById('font-category')?.value || 'all');
    });
  });

  // Reset Headings to Match Body
  document.getElementById('reset-heading-inherit-btn')?.addEventListener('click', async () => {
    await saveFontChoice('heading_font', 'inherit', 'Match Body Font');
    renderFontCards(document.getElementById('font-search')?.value || '', document.getElementById('font-category')?.value || 'all');
  });

  // Custom Google Font Input
  document.getElementById('apply-custom-font-btn')?.addEventListener('click', async () => {
    const raw = (document.getElementById('custom-google-font-input')?.value || '').trim();
    if (!raw) {
      showToast('Enter a Google Font name first.');
      return;
    }
    const val = `custom:${raw}`;
    const entry = window.resolveFontEntry(val);
    loadG(entry);
    await saveFontChoice(activeFontTarget, val, raw);
    renderFontCards(document.getElementById('font-search')?.value || '', document.getElementById('font-category')?.value || 'all');
  });

  // Build Search + Category Filter
  const searchWrap = document.createElement('div');
  searchWrap.style.cssText = 'grid-column:1/-1;display:flex;gap:1rem;align-items:center;flex-wrap:wrap;margin-bottom:0.5rem;';
  searchWrap.innerHTML = `
    <input id="font-search" type="text" placeholder="Search ${fontsList.length}+ fonts (e.g. Playfair, Cairo, Cinzel, Poppins)..."
      style="flex:1;min-width:220px;">
    <select id="font-category" style="min-width:180px;">
      <option value="all">All Categories (${fontsList.length})</option>
      <option value="serif">Serif (Luxury & Editorial)</option>
      <option value="sans">Sans-Serif (Clean & Modern)</option>
      <option value="display">Display &amp; Calligraphy Script</option>
      <option value="mono">Monospace</option>
    </select>`;
  container.appendChild(searchWrap);

  const grid = document.createElement('div');
  grid.id = 'font-cards-grid';
  grid.style.cssText = 'grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:1rem;';
  container.appendChild(grid);

  function renderFontCards(query = '', category = 'all') {
    const q = query.toLowerCase();
    const activeVal = activeFontTarget === 'site_font' ? currentBodyFont : currentHeadingFont;
    const filtered = fontsList.filter(f => {
      const matchLabel = f.label.toLowerCase().includes(q);
      const matchCat = category === 'all' || f.category === category;
      return matchLabel && matchCat;
    });

    grid.innerHTML = '';
    filtered.forEach(font => {
      const card = document.createElement('div');
      const isActive = font.key === activeVal;
      card.style.cssText = `
        padding:1.25rem 1rem;
        background:${isActive ? 'hsla(var(--primary-color),0.14)' : 'hsl(var(--card-bg))'};
        border:2px solid ${isActive ? 'hsl(var(--primary-color))' : 'hsla(var(--border-color),0.4)'};
        border-radius:8px;cursor:pointer;transition:all 0.2s;
        display:flex;flex-direction:column;gap:0.45rem;
      `;

      const preview = document.createElement('div');
      preview.style.cssText = `font-size:1.35rem;line-height:1.3;font-family:${font.stack};`;
      preview.textContent = 'Salon Gaby · Aa Bb';

      const label = document.createElement('div');
      label.style.cssText = 'font-size:0.75rem;text-transform:uppercase;letter-spacing:0.08em;opacity:0.72;';
      label.textContent = font.label;

      if (isActive) {
        const badge = document.createElement('div');
        badge.style.cssText = 'font-size:0.68rem;color:hsl(var(--primary-color));font-weight:700;text-transform:uppercase;letter-spacing:0.1em;';
        badge.textContent = '✓ Active';
        card.appendChild(badge);
      }

      card.appendChild(preview);
      card.appendChild(label);

      card.addEventListener('mouseenter', () => {
        loadG(font);
        if (activeFontTarget === 'site_font') previewFontsInDashboard(font.key, currentHeadingFont);
        else previewFontsInDashboard(currentBodyFont, font.key);
        if (!isActive) card.style.borderColor = 'hsla(var(--primary-color),0.5)';
      });
      card.addEventListener('mouseleave', () => {
        previewFontsInDashboard(currentBodyFont, currentHeadingFont);
        if (!isActive) card.style.borderColor = 'hsla(var(--border-color),0.4)';
      });

      card.addEventListener('click', async () => {
        loadG(font);
        await saveFontChoice(activeFontTarget, font.key, font.label);
        renderFontCards(document.getElementById('font-search')?.value || '', document.getElementById('font-category')?.value || 'all');
      });

      const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            loadG(font);
            observer.disconnect();
          }
        });
      }, { rootMargin: '200px' });
      observer.observe(card);

      grid.appendChild(card);
    });

    if (filtered.length === 0) {
      grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:3rem;opacity:0.5;">No fonts in preset list — try typing any Google Font name in the Custom Google Font box above!</div>';
    }
  }

  renderFontCards();

  document.getElementById('font-search')?.addEventListener('input', (e) => {
    renderFontCards(e.target.value, document.getElementById('font-category')?.value || 'all');
  });
  document.getElementById('font-category')?.addEventListener('change', (e) => {
    renderFontCards(document.getElementById('font-search')?.value || '', e.target.value);
  });
}

// ─── 12. DESIGN & CHOICES TAB ──────────────────────────────────────────────

let designTabWired = false;

async function saveDesignSetting(key, value) {
  cmsCache[key] = value;
  try {
    const res = await fetch('/api/content', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-access-key': adminPasscode },
      body: JSON.stringify({ [key]: value })
    });
    if (!res.ok) throw new Error('Failed');
    showToast('Design choice saved live!');
  } catch (e) {
    showToast('Failed to save design choice.');
  }
}

function syncDesignTabUI() {
  // Swatches & Color Picker
  const accent = cmsCache['accent_color'] || '#d4af37';
  const colorInput = document.getElementById('design-accent-color');
  if (colorInput) colorInput.value = accent;
  document.querySelectorAll('#accent-swatches .color-swatch').forEach(sw => {
    sw.classList.toggle('active', sw.dataset.color.toLowerCase() === accent.toLowerCase());
  });

  // Choice chips
  document.querySelectorAll('#tab-design .choice-grid').forEach(grid => {
    const key = grid.dataset.designKey;
    const current = cmsCache[key] || grid.querySelector('.choice-chip')?.dataset.val;
    grid.querySelectorAll('.choice-chip').forEach(chip => {
      chip.classList.toggle('active', chip.dataset.val === current);
    });
  });

  // Section visibility checkboxes
  document.querySelectorAll('#tab-design input[data-sec-key]').forEach(cb => {
    const key = cb.dataset.secKey;
    cb.checked = cmsCache[key] !== '0';
  });
}

function initDesignTab() {
  syncDesignTabUI();
  if (designTabWired) return;
  designTabWired = true;

  // Color Swatches
  document.querySelectorAll('#accent-swatches .color-swatch').forEach(sw => {
    sw.addEventListener('click', () => {
      const col = sw.dataset.color;
      cmsCache['accent_color'] = col;
      syncDesignTabUI();
      saveDesignSetting('accent_color', col);
    });
  });

  document.getElementById('design-accent-color')?.addEventListener('change', (e) => {
    const col = e.target.value;
    cmsCache['accent_color'] = col;
    syncDesignTabUI();
    saveDesignSetting('accent_color', col);
  });

  // Choice Chips
  document.querySelectorAll('#tab-design .choice-grid').forEach(grid => {
    const key = grid.dataset.designKey;
    grid.querySelectorAll('.choice-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const val = chip.dataset.val;
        cmsCache[key] = val;
        syncDesignTabUI();
        saveDesignSetting(key, val);
      });
    });
  });

  // Section Toggles
  document.querySelectorAll('#tab-design input[data-sec-key]').forEach(cb => {
    cb.addEventListener('change', () => {
      const key = cb.dataset.secKey;
      const val = cb.checked ? '1' : '0';
      saveDesignSetting(key, val);
    });
  });

  // Wipe All Media Button
  document.getElementById('wipe-all-media-btn')?.addEventListener('click', async () => {
    if (!confirm('Wipe ALL images & videos from Hero, Intro, Services, and Gallery? Text and services will be kept, only media will be cleared.')) return;
    try {
      const res = await fetch('/api/admin/wipe-media', {
        method: 'POST',
        headers: { 'x-access-key': adminPasscode }
      });
      if (!res.ok) throw new Error('Wipe failed');
      showToast('All images & videos wiped! Ready for fresh uploads.');
      loadServices();
      loadGallery();
      loadCmsDataIntoDashboard();
    } catch (err) {
      showToast('Failed to wipe media.');
    }
  });
}

// ─── 13. ADDITIONAL SOCIAL CREDENTIALS EDITOR ──────────────────────────────

function getExtraSocialsArray() {
  const hidden = document.getElementById('input-extra_socials');
  if (!hidden) return [];
  try {
    const parsed = JSON.parse(hidden.value || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function setExtraSocialsArray(arr) {
  const hidden = document.getElementById('input-extra_socials');
  if (hidden) hidden.value = JSON.stringify(arr);
}

function renderExtraSocialsEditor() {
  const list = document.getElementById('extra-socials-editor-list');
  if (!list) return;
  const socials = getExtraSocialsArray();
  list.innerHTML = '';

  if (socials.length === 0) {
    list.innerHTML = `<div style="font-size:0.78rem;color:hsla(var(--text-color),0.45);padding:0.5rem 0;">No extra social links added yet. Click "+ Add Social" above to add TikTok, YouTube, Snapchat, etc.</div>`;
    return;
  }

  socials.forEach((item, idx) => {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;padding:0.75rem;border:1px solid hsla(var(--border-color),0.4);border-radius:6px;background:hsla(var(--bg-color),0.35);';
    row.innerHTML = `
      <input type="text" class="extra-soc-label" list="social-platform-presets" placeholder="Platform (e.g. TikTok)" value="${escapeHtml(item.label || '')}" style="flex:1 1 130px;">
      <input type="text" class="extra-soc-value" placeholder="Handle / Display Name" value="${escapeHtml(item.value || '')}" style="flex:1 1 140px;">
      <input type="text" class="extra-soc-url" placeholder="https://... (optional)" value="${escapeHtml(item.url || '')}" style="flex:1.5 1 170px;">
      <button type="button" class="btn btn--line remove-extra-social-btn" style="border-color:#c94c4c;color:#c94c4c;padding:0.7rem 0.85rem;font-size:0.72rem;">Remove</button>
    `;

    const syncRow = () => {
      const current = getExtraSocialsArray();
      current[idx] = {
        label: row.querySelector('.extra-soc-label').value,
        value: row.querySelector('.extra-soc-value').value,
        url: row.querySelector('.extra-soc-url').value
      };
      setExtraSocialsArray(current);
      setUnsavedState(true);
    };

    row.querySelector('.extra-soc-label').addEventListener('input', syncRow);
    row.querySelector('.extra-soc-value').addEventListener('input', syncRow);
    row.querySelector('.extra-soc-url').addEventListener('input', syncRow);
    row.querySelector('.remove-extra-social-btn').addEventListener('click', () => {
      const current = getExtraSocialsArray();
      current.splice(idx, 1);
      setExtraSocialsArray(current);
      setUnsavedState(true);
      renderExtraSocialsEditor();
    });

    list.appendChild(row);
  });
}

function initExtraSocialsEditor() {
  if (!document.getElementById('social-platform-presets')) {
    const dl = document.createElement('datalist');
    dl.id = 'social-platform-presets';
    ['TikTok', 'YouTube', 'Snapchat', 'Pinterest', 'Threads', 'X (Twitter)', 'LinkedIn', 'Website', 'Booking Link'].forEach(p => {
      const opt = document.createElement('option');
      opt.value = p;
      dl.appendChild(opt);
    });
    document.body.appendChild(dl);
  }

  document.getElementById('add-extra-social-btn')?.addEventListener('click', () => {
    const current = getExtraSocialsArray();
    current.push({ label: '', value: '', url: '' });
    setExtraSocialsArray(current);
    setUnsavedState(true);
    renderExtraSocialsEditor();
  });
}
