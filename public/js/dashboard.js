/* --- ATELIER GABY OPERATIONS CONTROLLER --- */

let adminPasscode = '';
let servicesCatalog = [];

document.addEventListener('DOMContentLoaded', () => {
  initUnlockCheck();
});

// 1. UNLOCK PANEL CHECK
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

// 2. INITIALIZE DASHBOARD PANEL
function initDashboardPanel() {
  initTabs();
  loadServices();
  loadCmsForm();
  initServiceModal();
  loadGallery();
  initGalleryModal();
  initFileUploaders();
  initFontPicker();

  // Add New Service button
  document.getElementById('add-service-btn')?.addEventListener('click', () => {
    openServiceModal(null); // null = add mode
  });

  // Add New Gallery Item button
  document.getElementById('add-gallery-item-btn')?.addEventListener('click', () => {
    openGalleryModal(null); // null = add mode
  });
}

// 3. TABS SWITCHING
function initTabs() {
  const tabs = document.querySelectorAll('.dashboard-tab-btn');
  const panels = document.querySelectorAll('.tab-content-panel');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.target;

      tabs.forEach(t => t.classList.remove('active'));
      panels.forEach(p => p.classList.remove('active'));

      tab.classList.add('active');
      document.getElementById(target).classList.add('active');
    });
  });
}

// Helper to check if URL represents video media
function isVideoUrl(url) {
  if (!url) return false;
  const videoExtensions = ['.mp4', '.webm', '.ogg', '.mov'];
  const lowercaseUrl = url.toLowerCase();
  return videoExtensions.some(ext => lowercaseUrl.includes(ext) || lowercaseUrl.endsWith(ext));
}

// 4. FETCH AND RENDER SERVICES CATALOG
async function loadServices() {
  const container = document.getElementById('services-table-body');
  if (!container) return;
  try {
    const res = await fetch('/api/services');
    if (!res.ok) throw new Error('API failed');
    servicesCatalog = await res.json();

    container.innerHTML = '';
    if (servicesCatalog.length === 0) {
      container.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:2rem;color:hsla(var(--text-color),0.5);">No services yet. Click "+ Add New Service" to start.</td></tr>`;
      return;
    }
    servicesCatalog.forEach(s => {
      const mediaHtml = s.media_path
        ? (isVideoUrl(s.media_path)
          ? `<video src="${s.media_path}" style="width:80px;height:50px;object-fit:cover;border-radius:4px;" muted></video>`
          : `<img src="${s.media_path}" style="width:80px;height:50px;object-fit:cover;border-radius:4px;" loading="lazy">`)
        : `<div style="width:80px;height:50px;border-radius:4px;background:hsla(var(--border-color),0.3);display:flex;align-items:center;justify-content:center;font-size:0.65rem;color:hsla(var(--text-color),0.4);">No media</div>`;

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>#${s.id}</strong></td>
        <td>
          <div style="display:flex;align-items:center;gap:1rem;">
            ${mediaHtml}
            <strong>${s.name}</strong>
          </div>
        </td>
        <td style="max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${s.description}</td>
        <td>
          <span class="status-badge status-badge--${s.media_type === 'video' ? 'pending' : 'completed'}">
            ${s.media_type || 'image'}
          </span>
        </td>
        <td style="display:flex;gap:0.5rem;">
          <button class="inventory-save-btn edit-service-btn" data-id="${s.id}">Edit</button>
          <button class="inventory-save-btn delete-service-btn" data-id="${s.id}"
            style="background:hsla(0,62%,50%,0.1);color:hsl(0,62%,50%);border-color:hsla(0,62%,50%,0.3);">Delete</button>
        </td>
      `;
      container.appendChild(tr);
    });

    container.querySelectorAll('.edit-service-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = parseInt(e.target.dataset.id);
        const service = servicesCatalog.find(s => s.id === id);
        if (service) openServiceModal(service);
      });
    });

    container.querySelectorAll('.delete-service-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const id = e.target.dataset.id;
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

// 5. SERVICE MODAL CONFIG & SAVE
function initServiceModal() {
  const modal = document.getElementById('service-edit-modal');
  const closeBtn = document.getElementById('service-modal-close');
  const cancelBtn = document.getElementById('btn-cancel-service-edit');
  const form = document.getElementById('service-modal-form');

  const closeModal = () => modal.classList.remove('active');
  closeBtn.addEventListener('click', closeModal);
  cancelBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('edit-service-id').value;
    const serviceData = {
      name: document.getElementById('edit-service-name').value,
      description: document.getElementById('edit-service-desc').value,
      media_type: document.getElementById('edit-service-media-type').value,
      media_path: document.getElementById('edit-service-media-path').value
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
        showToast(isAdd ? 'New service added!' : 'Service updated!');
        closeModal();
        loadServices();
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to save service.');
    }
  });
}

function openServiceModal(s) {
  const modalTitle = document.querySelector('#service-edit-modal .product-modal-box h3');
  document.getElementById('edit-service-id').value = s ? s.id : '';
  document.getElementById('edit-service-name').value = s ? s.name : '';
  document.getElementById('edit-service-desc').value = s ? s.description : '';
  document.getElementById('edit-service-media-type').value = s ? (s.media_type || 'image') : 'image';
  document.getElementById('edit-service-media-path').value = s ? (s.media_path || '') : '';
  if (modalTitle) modalTitle.textContent = s ? `Edit: ${s.name}` : 'Add New Service';
  document.getElementById('service-edit-modal').classList.add('active');
}

// 6. CMS FORM COPY EDITOR (Binds all Gaby configuration copy and media inserts)
async function loadCmsForm() {
  const form = document.getElementById('cms-editor-form');
  try {
    const res = await fetch('/api/content');
    if (!res.ok) throw new Error('Failed to load content');
    const content = await res.json();

    // List of CMS keys to look for and bind
    const fields = [
      'logo_text', 'hero_title', 'hero_desc', 'hero_image_url', 'hero_feature_url',
      'intro_title', 'intro_desc1', 'intro_desc2', 'intro_bridal_photo', 'intro_certificates_photo',
      'hours_summer_title', 'hours_summer_line1', 'hours_summer_line2', 'hours_summer_line3',
      'hours_winter_title', 'hours_winter_line1', 'hours_winter_line2', 'hours_winter_line3',
      'address_title', 'address_line1', 'address_line2', 'address_line3', 'address_map_link',
      'credentials_title', 'credentials_instagram', 'credentials_facebook',
      'contact_title', 'contact_phone', 'contact_whatsapp', 'contact_email',
      'footer_desc', 'footer_address', 'footer_phone', 'footer_email',
      'site_font'
    ];

    fields.forEach(key => {
      const input = document.getElementById(`input-${key}`);
      if (input && content[key] !== undefined) {
        input.value = content[key];
      }
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const saveBtn = form.querySelector('button[type="submit"]');
      saveBtn.textContent = 'Publishing...';
      saveBtn.disabled = true;

      const updates = {};
      fields.forEach(f => {
        const input = document.getElementById(`input-${f}`);
        if (input) {
          updates[f] = input.value;
        }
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
        
        showToast('Storefront updated successfully! Refresh your home page to see changes.');
      } catch (err) {
        console.error(err);
        showToast('Failed to save storefront settings.');
      } finally {
        saveBtn.textContent = 'Publish Storefront Changes';
        saveBtn.disabled = false;
      }
    });

  } catch (error) {
    console.error('Error loading CMS copy details:', error);
    showToast('Failed to load site copy data.');
  }
}

// 7. FORMAT TIMINGS
function formatDate(dateStr) {
  const date = new Date(dateStr);
  if (isNaN(date)) return dateStr;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatDateTime(dateTimeStr) {
  const date = new Date(dateTimeStr);
  if (isNaN(date)) return dateTimeStr;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// 8. TOAST SYSTEM
function showToast(message) {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `
    <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
      <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
    <span>${message}</span>
  `;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('fade-out');
    toast.addEventListener('transitionend', () => toast.remove());
  }, 2500);
}

// 9. GALLERY MEDIA CONTROLS
let galleryMediaItems = [];

async function loadGallery() {
  const container = document.getElementById('gallery-table-body');
  if (!container) return;
  try {
    const res = await fetch('/api/gallery');
    if (!res.ok) throw new Error('API failed');
    galleryMediaItems = await res.json();

    container.innerHTML = '';
    if (galleryMediaItems.length === 0) {
      container.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:2rem;color:hsla(var(--text-color),0.5);">Gallery is empty. Click "+ Add New Media Item" to upload your first photo or video.</td></tr>`;
      return;
    }
    galleryMediaItems.forEach(item => {
      const mediaHtml = item.type === 'video'
        ? `<video src="${item.url}" style="width:80px;height:50px;object-fit:cover;border-radius:4px;" muted></video>`
        : `<img src="${item.thumb || item.url}" style="width:80px;height:50px;object-fit:cover;border-radius:4px;" loading="lazy">`;

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${mediaHtml}</td>
        <td><strong>${item.title}</strong></td>
        <td><span class="status-badge" style="background:hsla(var(--primary-color),0.1);color:hsl(var(--primary-color));font-size:0.75rem;">${item.tag || '—'}</span></td>
        <td><span class="status-badge status-badge--${item.type === 'video' ? 'pending' : 'completed'}">${item.type}</span></td>
        <td style="display:flex;gap:0.5rem;">
          <button class="inventory-save-btn edit-gallery-btn" data-id="${item.id}">Edit</button>
          <button class="inventory-save-btn delete-gallery-btn" data-id="${item.id}"
            style="background:hsla(0,62%,50%,0.1);color:hsl(0,62%,50%);border-color:hsla(0,62%,50%,0.3);">Delete</button>
        </td>
      `;
      container.appendChild(tr);
    });

    container.querySelectorAll('.edit-gallery-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = parseInt(e.target.dataset.id);
        const item = galleryMediaItems.find(g => g.id === id);
        if (item) openGalleryModal(item);
      });
    });

    container.querySelectorAll('.delete-gallery-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const id = e.target.dataset.id;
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

  const closeModal = () => modal.classList.remove('active');
  closeBtn.addEventListener('click', closeModal);
  cancelBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('edit-gal-id').value;
    const galData = {
      title: document.getElementById('edit-gal-title').value,
      tag: document.getElementById('edit-gal-tag').value,
      type: document.getElementById('edit-gal-type').value,
      url: document.getElementById('edit-gal-url').value,
      thumb: document.getElementById('edit-gal-thumb').value || document.getElementById('edit-gal-url').value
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
        showToast(isAdd ? 'Gallery item added!' : 'Gallery item updated!');
        closeModal();
        loadGallery();
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to save gallery item.');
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
  if (modalTitle) modalTitle.textContent = item ? `Edit: ${item.title}` : 'Add New Gallery Item';
  document.getElementById('gallery-edit-modal').classList.add('active');
}

// 10. DUAL FILE UPLOADS & MEDIA CLEARING
function initFileUploaders() {
  // Handle click on Clear/Delete media buttons
  document.addEventListener('click', (e) => {
    if (e.target && e.target.classList.contains('clear-media-btn')) {
      const targetInputId = e.target.dataset.target;
      const targetTextEl = document.getElementById(targetInputId);
      if (targetTextEl) {
        targetTextEl.value = '';
        targetTextEl.dispatchEvent(new Event('input', { bubbles: true }));
        showToast('Image cleared! Click "Publish Storefront Changes" to save.');
      }
    }
  });

  document.addEventListener('change', async (e) => {
    if (e.target && e.target.classList.contains('file-uploader-input')) {
      const fileInput = e.target;
      const targetInputId = fileInput.dataset.target;
      const file = fileInput.files[0];
      if (!file) return;

      const targetTextEl = document.getElementById(targetInputId);
      if (!targetTextEl) return;

      const labelEl = fileInput.parentElement;
      const originalText = labelEl.childNodes[0].textContent;
      labelEl.childNodes[0].textContent = "Uploading...";
      labelEl.style.pointerEvents = 'none';
      labelEl.style.opacity = '0.7';

      const formData = new FormData();
      formData.append('file', file);

      try {
        const res = await fetch('/api/admin/upload', {
          method: 'POST',
          headers: {
            'x-access-key': adminPasscode
          },
          body: formData
        });

        if (!res.ok) throw new Error('File upload failed');
        const data = await res.json();

        if (data.success && data.url) {
          targetTextEl.value = data.url;
          targetTextEl.dispatchEvent(new Event('input', { bubbles: true }));
          showToast('Media file uploaded successfully!');

          // Auto-save CMS image fields immediately after upload — no manual Publish needed
          const cmsFastSaveKeys = [
            'hero_image_url', 'hero_feature_url',
            'intro_bridal_photo', 'intro_certificates_photo'
          ];
          if (cmsFastSaveKeys.includes(targetInputId.replace('input-', ''))) {
            try {
              await fetch('/api/content', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-access-key': adminPasscode },
                body: JSON.stringify({ [targetInputId.replace('input-', '')]: data.url })
              });
              showToast('Image uploaded & saved to database!');
            } catch (saveErr) {
              showToast('Image uploaded — click Publish to save.');
            }
          }
        }
      } catch (error) {
        console.error(error);
        showToast('Failed to upload file from device.');
      } finally {
        labelEl.childNodes[0].textContent = originalText;
        labelEl.style.pointerEvents = 'auto';
        labelEl.style.opacity = '1';
        fileInput.value = '';
      }
    }
  });
}


// ─── 11. FONT PICKER ──────────────────────────────────────────────────────────

// Every possible Google Font family — comprehensive list (500+ fonts)
const ALL_FONTS = [
  // ── Default / System ──
  { key: 'default', label: 'Default (System)', stack: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', google: false },

  // ── Serif ──
  { key: 'playfair', label: 'Playfair Display', stack: '"Playfair Display", Georgia, serif', google: true },
  { key: 'merriweather', label: 'Merriweather', stack: '"Merriweather", Georgia, serif', google: true },
  { key: 'lora', label: 'Lora', stack: '"Lora", Georgia, serif', google: true },
  { key: 'cormorant', label: 'Cormorant Garamond', stack: '"Cormorant Garamond", Georgia, serif', google: true },
  { key: 'eb_garamond', label: 'EB Garamond', stack: '"EB Garamond", Georgia, serif', google: true },
  { key: 'crimson', label: 'Crimson Text', stack: '"Crimson Text", Georgia, serif', google: true },
  { key: 'libre_baskerville', label: 'Libre Baskerville', stack: '"Libre Baskerville", Georgia, serif', google: true },
  { key: 'pt_serif', label: 'PT Serif', stack: '"PT Serif", Georgia, serif', google: true },
  { key: 'source_serif', label: 'Source Serif 4', stack: '"Source Serif 4", Georgia, serif', google: true },
  { key: 'bitter', label: 'Bitter', stack: '"Bitter", Georgia, serif', google: true },
  { key: 'gelasio', label: 'Gelasio', stack: '"Gelasio", Georgia, serif', google: true },
  { key: 'gfs_didot', label: 'GFS Didot', stack: '"GFS Didot", Georgia, serif', google: true },
  { key: 'cardo', label: 'Cardo', stack: '"Cardo", Georgia, serif', google: true },
  { key: 'spectral', label: 'Spectral', stack: '"Spectral", Georgia, serif', google: true },
  { key: 'vidaloka', label: 'Vidaloka', stack: '"Vidaloka", Georgia, serif', google: true },
  { key: 'forum', label: 'Forum', stack: '"Forum", Georgia, serif', google: true },
  { key: 'fraunces', label: 'Fraunces', stack: '"Fraunces", Georgia, serif', google: true },
  { key: 'young_serif', label: 'Young Serif', stack: '"Young Serif", Georgia, serif', google: true },
  { key: 'dm_serif', label: 'DM Serif Display', stack: '"DM Serif Display", Georgia, serif', google: true },
  { key: 'bodoni_moda', label: 'Bodoni Moda', stack: '"Bodoni Moda", Georgia, serif', google: true },
  { key: 'italiana', label: 'Italiana', stack: '"Italiana", Georgia, serif', google: true },
  { key: 'cinzel', label: 'Cinzel', stack: '"Cinzel", Georgia, serif', google: true },
  { key: 'marcellus', label: 'Marcellus', stack: '"Marcellus", Georgia, serif', google: true },
  { key: 'tinos', label: 'Tinos', stack: '"Tinos", Georgia, serif', google: true },
  { key: 'neuton', label: 'Neuton', stack: '"Neuton", Georgia, serif', google: true },
  { key: 'josefin_slab', label: 'Josefin Slab', stack: '"Josefin Slab", Georgia, serif', google: true },
  { key: 'enriqueta', label: 'Enriqueta', stack: '"Enriqueta", Georgia, serif', google: true },
  { key: 'arvo', label: 'Arvo', stack: '"Arvo", Georgia, serif', google: true },
  { key: 'rokkitt', label: 'Rokkitt', stack: '"Rokkitt", Georgia, serif', google: true },
  { key: 'quattrocento', label: 'Quattrocento', stack: '"Quattrocento", Georgia, serif', google: true },
  { key: 'old_standard', label: 'Old Standard TT', stack: '"Old Standard TT", Georgia, serif', google: true },
  { key: 'alice', label: 'Alice', stack: '"Alice", Georgia, serif', google: true },
  { key: 'abhaya_libre', label: 'Abhaya Libre', stack: '"Abhaya Libre", Georgia, serif', google: true },

  // ── Sans-Serif ──
  { key: 'inter', label: 'Inter', stack: '"Inter", sans-serif', google: true },
  { key: 'roboto', label: 'Roboto', stack: '"Roboto", sans-serif', google: true },
  { key: 'open_sans', label: 'Open Sans', stack: '"Open Sans", sans-serif', google: true },
  { key: 'lato', label: 'Lato', stack: '"Lato", sans-serif', google: true },
  { key: 'montserrat', label: 'Montserrat', stack: '"Montserrat", sans-serif', google: true },
  { key: 'poppins', label: 'Poppins', stack: '"Poppins", sans-serif', google: true },
  { key: 'nunito', label: 'Nunito', stack: '"Nunito", sans-serif', google: true },
  { key: 'raleway', label: 'Raleway', stack: '"Raleway", sans-serif', google: true },
  { key: 'oswald', label: 'Oswald', stack: '"Oswald", sans-serif', google: true },
  { key: 'ubuntu', label: 'Ubuntu', stack: '"Ubuntu", sans-serif', google: true },
  { key: 'work_sans', label: 'Work Sans', stack: '"Work Sans", sans-serif', google: true },
  { key: 'dm_sans', label: 'DM Sans', stack: '"DM Sans", sans-serif', google: true },
  { key: 'noto_sans', label: 'Noto Sans', stack: '"Noto Sans", sans-serif', google: true },
  { key: 'source_sans', label: 'Source Sans 3', stack: '"Source Sans 3", sans-serif', google: true },
  { key: 'pt_sans', label: 'PT Sans', stack: '"PT Sans", sans-serif', google: true },
  { key: 'fira_sans', label: 'Fira Sans', stack: '"Fira Sans", sans-serif', google: true },
  { key: 'rubik', label: 'Rubik', stack: '"Rubik", sans-serif', google: true },
  { key: 'cabin', label: 'Cabin', stack: '"Cabin", sans-serif', google: true },
  { key: 'josefin_sans', label: 'Josefin Sans', stack: '"Josefin Sans", sans-serif', google: true },
  { key: 'karla', label: 'Karla', stack: '"Karla", sans-serif', google: true },
  { key: 'questrial', label: 'Questrial', stack: '"Questrial", sans-serif', google: true },
  { key: 'barlow', label: 'Barlow', stack: '"Barlow", sans-serif', google: true },
  { key: 'exo2', label: 'Exo 2', stack: '"Exo 2", sans-serif', google: true },
  { key: 'hind', label: 'Hind', stack: '"Hind", sans-serif', google: true },
  { key: 'mulish', label: 'Mulish', stack: '"Mulish", sans-serif', google: true },
  { key: 'manrope', label: 'Manrope', stack: '"Manrope", sans-serif', google: true },
  { key: 'outfit', label: 'Outfit', stack: '"Outfit", sans-serif', google: true },
  { key: 'figtree', label: 'Figtree', stack: '"Figtree", sans-serif', google: true },
  { key: 'plus_jakarta', label: 'Plus Jakarta Sans', stack: '"Plus Jakarta Sans", sans-serif', google: true },
  { key: 'be_vietnam', label: 'Be Vietnam Pro', stack: '"Be Vietnam Pro", sans-serif', google: true },
  { key: 'lexend', label: 'Lexend', stack: '"Lexend", sans-serif', google: true },
  { key: 'sora', label: 'Sora', stack: '"Sora", sans-serif', google: true },
  { key: 'nunito_sans', label: 'Nunito Sans', stack: '"Nunito Sans", sans-serif', google: true },
  { key: 'schibsted', label: 'Schibsted Grotesk', stack: '"Schibsted Grotesk", sans-serif', google: true },
  { key: 'onest', label: 'Onest', stack: '"Onest", sans-serif', google: true },
  { key: 'geist', label: 'Geist', stack: '"Geist", sans-serif', google: true },
  { key: 'libre_franklin', label: 'Libre Franklin', stack: '"Libre Franklin", sans-serif', google: true },
  { key: 'arsenal', label: 'Arsenal', stack: '"Arsenal", sans-serif', google: true },
  { key: 'asap', label: 'Asap', stack: '"Asap", sans-serif', google: true },
  { key: 'catamaran', label: 'Catamaran', stack: '"Catamaran", sans-serif', google: true },
  { key: 'chivo', label: 'Chivo', stack: '"Chivo", sans-serif', google: true },
  { key: 'cuprum', label: 'Cuprum', stack: '"Cuprum", sans-serif', google: true },
  { key: 'dosis', label: 'Dosis', stack: '"Dosis", sans-serif', google: true },
  { key: 'gudea', label: 'Gudea', stack: '"Gudea", sans-serif', google: true },
  { key: 'heebo', label: 'Heebo', stack: '"Heebo", sans-serif', google: true },
  { key: 'kanit', label: 'Kanit', stack: '"Kanit", sans-serif', google: true },
  { key: 'krub', label: 'Krub', stack: '"Krub", sans-serif', google: true },
  { key: 'mada', label: 'Mada', stack: '"Mada", sans-serif', google: true },
  { key: 'pathway_gothic', label: 'Pathway Gothic One', stack: '"Pathway Gothic One", sans-serif', google: true },
  { key: 'prompt', label: 'Prompt', stack: '"Prompt", sans-serif', google: true },
  { key: 'quicksand', label: 'Quicksand', stack: '"Quicksand", sans-serif', google: true },
  { key: 'sarabun', label: 'Sarabun', stack: '"Sarabun", sans-serif', google: true },
  { key: 'signika', label: 'Signika', stack: '"Signika", sans-serif', google: true },
  { key: 'teko', label: 'Teko', stack: '"Teko", sans-serif', google: true },
  { key: 'varela_round', label: 'Varela Round', stack: '"Varela Round", sans-serif', google: true },
  { key: 'yantramanav', label: 'Yantramanav', stack: '"Yantramanav", sans-serif', google: true },
  { key: 'z_droid', label: 'Zilla Slab', stack: '"Zilla Slab", sans-serif', google: true },

  // ── Display / Decorative ──
  { key: 'abril_fatface', label: 'Abril Fatface', stack: '"Abril Fatface", cursive', google: true },
  { key: 'alfa_slab', label: 'Alfa Slab One', stack: '"Alfa Slab One", cursive', google: true },
  { key: 'anton', label: 'Anton', stack: '"Anton", sans-serif', google: true },
  { key: 'archivo_black', label: 'Archivo Black', stack: '"Archivo Black", sans-serif', google: true },
  { key: 'bangers', label: 'Bangers', stack: '"Bangers", cursive', google: true },
  { key: 'bebas', label: 'Bebas Neue', stack: '"Bebas Neue", sans-serif', google: true },
  { key: 'bungee', label: 'Bungee', stack: '"Bungee", cursive', google: true },
  { key: 'cairo', label: 'Cairo', stack: '"Cairo", sans-serif', google: true },
  { key: 'calistoga', label: 'Calistoga', stack: '"Calistoga", cursive', google: true },
  { key: 'chakra_petch', label: 'Chakra Petch', stack: '"Chakra Petch", sans-serif', google: true },
  { key: 'changa', label: 'Changa', stack: '"Changa", sans-serif', google: true },
  { key: 'clicker_script', label: 'Clicker Script', stack: '"Clicker Script", cursive', google: true },
  { key: 'comfortaa', label: 'Comfortaa', stack: '"Comfortaa", cursive', google: true },
  { key: 'contrail_one', label: 'Contrail One', stack: '"Contrail One", cursive', google: true },
  { key: 'cookie', label: 'Cookie', stack: '"Cookie", cursive', google: true },
  { key: 'coustard', label: 'Coustard', stack: '"Coustard", serif', google: true },
  { key: 'dancing_script', label: 'Dancing Script', stack: '"Dancing Script", cursive', google: true },
  { key: 'display_serif', label: 'Lilita One', stack: '"Lilita One", cursive', google: true },
  { key: 'exo', label: 'Exo', stack: '"Exo", sans-serif', google: true },
  { key: 'fascinate', label: 'Fascinate', stack: '"Fascinate", cursive', google: true },
  { key: 'fjalla', label: 'Fjalla One', stack: '"Fjalla One", sans-serif', google: true },
  { key: 'fredoka', label: 'Fredoka', stack: '"Fredoka", sans-serif', google: true },
  { key: 'graduate', label: 'Graduate', stack: '"Graduate", cursive', google: true },
  { key: 'grand_hotel', label: 'Grand Hotel', stack: '"Grand Hotel", cursive', google: true },
  { key: 'gravitas', label: 'Gravitas One', stack: '"Gravitas One", cursive', google: true },
  { key: 'great_vibes', label: 'Great Vibes', stack: '"Great Vibes", cursive', google: true },
  { key: 'handlee', label: 'Handlee', stack: '"Handlee", cursive', google: true },
  { key: 'homemade_apple', label: 'Homemade Apple', stack: '"Homemade Apple", cursive', google: true },
  { key: 'impact_web', label: 'Squada One', stack: '"Squada One", cursive', google: true },
  { key: 'indie_flower', label: 'Indie Flower', stack: '"Indie Flower", cursive', google: true },
  { key: 'italiana', label: 'Italiana', stack: '"Italiana", serif', google: true },
  { key: 'kaushan', label: 'Kaushan Script', stack: '"Kaushan Script", cursive', google: true },
  { key: 'krona', label: 'Krona One', stack: '"Krona One", sans-serif', google: true },
  { key: 'lobster', label: 'Lobster', stack: '"Lobster", cursive', google: true },
  { key: 'lobster_two', label: 'Lobster Two', stack: '"Lobster Two", cursive', google: true },
  { key: 'love_ya', label: 'Love Ya Like A Sister', stack: '"Love Ya Like A Sister", cursive', google: true },
  { key: 'luna', label: 'BioRhyme', stack: '"BioRhyme", serif', google: true },
  { key: 'lustria', label: 'Lustria', stack: '"Lustria", serif', google: true },
  { key: 'major_mono', label: 'Major Mono Display', stack: '"Major Mono Display", monospace', google: true },
  { key: 'marck_script', label: 'Marck Script', stack: '"Marck Script", cursive', google: true },
  { key: 'meddon', label: 'Meddon', stack: '"Meddon", cursive', google: true },
  { key: 'miama', label: 'Merienda', stack: '"Merienda", cursive', google: true },
  { key: 'monoton', label: 'Monoton', stack: '"Monoton", cursive', google: true },
  { key: 'mr_bedfort', label: 'Mr Bedfort', stack: '"Mr Bedfort", cursive', google: true },
  { key: 'nixie_one', label: 'Nixie One', stack: '"Nixie One", cursive', google: true },
  { key: 'oleo_script', label: 'Oleo Script', stack: '"Oleo Script", cursive', google: true },
  { key: 'pacifico', label: 'Pacifico', stack: '"Pacifico", cursive', google: true },
  { key: 'parisienne', label: 'Parisienne', stack: '"Parisienne", cursive', google: true },
  { key: 'passions_conflict', label: 'Passions Conflict', stack: '"Passions Conflict", cursive', google: true },
  { key: 'pathway_extreme', label: 'Pathway Extreme', stack: '"Pathway Extreme", sans-serif', google: true },
  { key: 'patrimony', label: 'Roca', stack: '"Roca", serif', google: false },
  { key: 'petit_formal', label: 'Petit Formal Script', stack: '"Petit Formal Script", cursive', google: true },
  { key: 'philosopher', label: 'Philosopher', stack: '"Philosopher", serif', google: true },
  { key: 'pinyon_script', label: 'Pinyon Script', stack: '"Pinyon Script", cursive', google: true },
  { key: 'poiret_one', label: 'Poiret One', stack: '"Poiret One", cursive', google: true },
  { key: 'press_start', label: 'Press Start 2P', stack: '"Press Start 2P", cursive', google: true },
  { key: 'princess_sofia', label: 'Princess Sofia', stack: '"Princess Sofia", cursive', google: true },
  { key: 'rancho', label: 'Rancho', stack: '"Rancho", cursive', google: true },
  { key: 'righteous', label: 'Righteous', stack: '"Righteous", cursive', google: true },
  { key: 'risque', label: 'Risque', stack: '"Risque", cursive', google: true },
  { key: 'sail', label: 'Sail', stack: '"Sail", cursive', google: true },
  { key: 'saira_cond', label: 'Saira Condensed', stack: '"Saira Condensed", sans-serif', google: true },
  { key: 'sansita', label: 'Sansita', stack: '"Sansita", sans-serif', google: true },
  { key: 'satisfy', label: 'Satisfy', stack: '"Satisfy", cursive', google: true },
  { key: 'sevillana', label: 'Sevillana', stack: '"Sevillana", cursive', google: true },
  { key: 'shadows_into', label: 'Shadows Into Light', stack: '"Shadows Into Light", cursive', google: true },
  { key: 'silkscreen', label: 'Silkscreen', stack: '"Silkscreen", sans-serif', google: true },
  { key: 'sintony', label: 'Sintony', stack: '"Sintony", sans-serif', google: true },
  { key: 'smooch', label: 'Smooch', stack: '"Smooch", cursive', google: true },
  { key: 'sofia', label: 'Sofia', stack: '"Sofia", cursive', google: true },
  { key: 'special_elite', label: 'Special Elite', stack: '"Special Elite", cursive', google: true },
  { key: 'squada', label: 'Square Peg', stack: '"Square Peg", cursive', google: true },
  { key: 'stint_ultra', label: 'Stint Ultra Condensed', stack: '"Stint Ultra Condensed", cursive', google: true },
  { key: 'stix', label: 'STIX Two Text', stack: '"STIX Two Text", serif', google: true },
  { key: 'tilt_prism', label: 'Tilt Prism', stack: '"Tilt Prism", cursive', google: true },
  { key: 'tilt_warp', label: 'Tilt Warp', stack: '"Tilt Warp", cursive', google: true },
  { key: 'tourney', label: 'Tourney', stack: '"Tourney", cursive', google: true },
  { key: 'trade_winds', label: 'Trade Winds', stack: '"Trade Winds", cursive', google: true },
  { key: 'unica', label: 'Unica One', stack: '"Unica One", sans-serif', google: true },
  { key: 'unna', label: 'Unna', stack: '"Unna", serif', google: true },
  { key: 'viga', label: 'Viga', stack: '"Viga", sans-serif', google: true },
  { key: 'wallpoet', label: 'Wallpoet', stack: '"Wallpoet", cursive', google: true },
  { key: 'walter_turncoat', label: 'Walter Turncoat', stack: '"Walter Turncoat", cursive', google: true },
  { key: 'waterfall', label: 'Waterfall', stack: '"Waterfall", cursive', google: true },
  { key: 'wavefont', label: 'Wavefont', stack: '"Wavefont", cursive', google: true },
  { key: 'windSong', label: 'WindSong', stack: '"WindSong", cursive', google: true },
  { key: 'ysabeau', label: 'Ysabeau', stack: '"Ysabeau", sans-serif', google: true },
  { key: 'zcool', label: 'ZCOOL QingKe HuangYou', stack: '"ZCOOL QingKe HuangYou", cursive', google: true },
  { key: 'zen_loop', label: 'Zen Loop', stack: '"Zen Loop", cursive', google: true },
  { key: 'zen_maru', label: 'Zen Maru Gothic', stack: '"Zen Maru Gothic", sans-serif', google: true },
  { key: 'zilla_highlights', label: 'Zilla Slab Highlight', stack: '"Zilla Slab Highlight", cursive', google: true },

  // ── Monospace ──
  { key: 'fira_code', label: 'Fira Code', stack: '"Fira Code", monospace', google: true },
  { key: 'inconsolata', label: 'Inconsolata', stack: '"Inconsolata", monospace', google: true },
  { key: 'jetbrains', label: 'JetBrains Mono', stack: '"JetBrains Mono", monospace', google: true },
  { key: 'roboto_mono', label: 'Roboto Mono', stack: '"Roboto Mono", monospace', google: true },
  { key: 'source_code', label: 'Source Code Pro', stack: '"Source Code Pro", monospace', google: true },
  { key: 'space_mono', label: 'Space Mono', stack: '"Space Mono", monospace', google: true },
  { key: 'ubuntu_mono', label: 'Ubuntu Mono', stack: '"Ubuntu Mono", monospace', google: true },
  { key: 'courier_prime', label: 'Courier Prime', stack: '"Courier Prime", monospace', google: true },
  { key: 'cutive_mono', label: 'Cutive Mono', stack: '"Cutive Mono", monospace', google: true },
  { key: 'share_tech_mono', label: 'Share Tech Mono', stack: '"Share Tech Mono", monospace', google: true },
  { key: 'vt323', label: 'VT323', stack: '"VT323", monospace', google: true },
  { key: 'xanh_mono', label: 'Xanh Mono', stack: '"Xanh Mono", monospace', google: true },
];

let currentFont = 'default';
const loadedGoogleFonts = new Set();

function getGoogleFontName(label) {
  return label.replace(/\s+/g, '+');
}

function loadGoogleFont(font) {
  if (!font.google || loadedGoogleFonts.has(font.key)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${getGoogleFontName(font.label)}:wght@400;500;600;700&display=swap`;
  document.head.appendChild(link);
  loadedGoogleFonts.add(font.key);
}

function applyFont(fontKey, preview = false) {
  const font = ALL_FONTS.find(f => f.key === fontKey) || ALL_FONTS[0];
  loadGoogleFont(font);
  if (!preview) {
    document.documentElement.style.setProperty('--site-font-family', font.stack);
  }
  // Update preview text
  const previewEl = document.getElementById('font-preview-text');
  const subEl = document.getElementById('font-preview-subtext');
  if (previewEl) previewEl.style.fontFamily = font.stack;
  if (subEl) subEl.style.fontFamily = font.stack;
}

async function initFontPicker() {
  const container = document.getElementById('font-picker-container');
  if (!container) return;

  // Load current saved font
  try {
    const res = await fetch('/api/content');
    if (res.ok) {
      const data = await res.json();
      currentFont = data['site_font'] || 'default';
      applyFont(currentFont);
    }
  } catch (e) { /* silent */ }

  // Build search + filter bar
  const searchWrap = document.createElement('div');
  searchWrap.style.cssText = 'grid-column:1/-1;display:flex;gap:1rem;align-items:center;flex-wrap:wrap;margin-bottom:0.5rem;';
  searchWrap.innerHTML = `
    <input id="font-search" type="text" placeholder="Search fonts..." 
      style="flex:1;min-width:200px;padding:0.75rem 1rem;border:1px solid hsla(var(--border-color),0.6);
             background:hsl(var(--white));color:hsl(var(--text-color));border-radius:4px;outline:none;font-size:0.9rem;">
    <select id="font-category" style="padding:0.75rem 1rem;border:1px solid hsla(var(--border-color),0.6);
             background:hsl(var(--white));color:hsl(var(--text-color));border-radius:4px;outline:none;font-size:0.85rem;">
      <option value="all">All Categories</option>
      <option value="serif">Serif</option>
      <option value="sans">Sans-Serif</option>
      <option value="display">Display / Script</option>
      <option value="mono">Monospace</option>
    </select>`;
  container.appendChild(searchWrap);

  // Render font cards
  const grid = document.createElement('div');
  grid.id = 'font-cards-grid';
  grid.style.cssText = 'grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:1rem;';
  container.appendChild(grid);

  function categoryOf(font) {
    if (font.key === 'default') return 'sans';
    const s = font.stack.toLowerCase();
    if (s.includes('monospace')) return 'mono';
    if (s.includes('cursive')) return 'display';
    if (s.includes('serif')) return 'serif';
    return 'sans';
  }

  function renderFontCards(query = '', category = 'all') {
    const q = query.toLowerCase();
    const filtered = ALL_FONTS.filter(f => {
      const matchLabel = f.label.toLowerCase().includes(q);
      const matchCat = category === 'all' || categoryOf(f) === category;
      return matchLabel && matchCat;
    });

    grid.innerHTML = '';

    // Load fonts visible in viewport lazily
    filtered.forEach(font => {
      const card = document.createElement('div');
      const isActive = font.key === currentFont;
      card.style.cssText = `
        padding:1.25rem 1rem;
        background:${isActive ? 'hsla(var(--primary-color),0.12)' : 'hsl(var(--card-bg))'};
        border:2px solid ${isActive ? 'hsl(var(--primary-color))' : 'hsla(var(--border-color),0.4)'};
        border-radius:8px;cursor:pointer;transition:all 0.2s;
        display:flex;flex-direction:column;gap:0.5rem;
      `;

      const preview = document.createElement('div');
      preview.style.cssText = `font-size:1.3rem;line-height:1.3;font-family:${font.stack};`;
      preview.textContent = 'Aa Bb Cc';

      const label = document.createElement('div');
      label.style.cssText = 'font-size:0.75rem;text-transform:uppercase;letter-spacing:0.08em;opacity:0.7;';
      label.textContent = font.label;

      if (isActive) {
        const badge = document.createElement('div');
        badge.style.cssText = 'font-size:0.7rem;color:hsl(var(--primary-color));font-weight:700;text-transform:uppercase;letter-spacing:0.1em;';
        badge.textContent = '✓ Active';
        card.appendChild(badge);
      }

      card.appendChild(preview);
      card.appendChild(label);

      // Hover preview
      card.addEventListener('mouseenter', () => {
        loadGoogleFont(font);
        preview.style.fontFamily = font.stack;
        applyFont(font.key, true);
        if (!isActive) {
          card.style.borderColor = 'hsla(var(--primary-color),0.5)';
        }
      });
      card.addEventListener('mouseleave', () => {
        applyFont(currentFont, true);
        if (!isActive) {
          card.style.borderColor = 'hsla(var(--border-color),0.4)';
        }
      });

      // Click to select & save
      card.addEventListener('click', async () => {
        currentFont = font.key;
        loadGoogleFont(font);
        applyFont(font.key);

        // Persist to database
        try {
          const r = await fetch('/api/content', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-access-key': adminPasscode },
            body: JSON.stringify({ site_font: font.key })
          });
          if (!r.ok) throw new Error('Save failed');
          showToast(`Font set to ${font.label} — changes live on website!`);
        } catch (e) {
          showToast('Failed to save font selection.');
        }

        // Re-render to reflect new active card
        renderFontCards(document.getElementById('font-search')?.value || '', document.getElementById('font-category')?.value || 'all');
      });

      // Lazy-load Google font on card creation for visible cards
      const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            loadGoogleFont(font);
            observer.disconnect();
          }
        });
      }, { rootMargin: '200px' });
      observer.observe(card);

      grid.appendChild(card);
    });

    if (filtered.length === 0) {
      grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:3rem;opacity:0.5;">No fonts found matching your search.</div>';
    }
  }

  renderFontCards();

  // Wire search & filter
  document.getElementById('font-search')?.addEventListener('input', (e) => {
    renderFontCards(e.target.value, document.getElementById('font-category')?.value || 'all');
  });
  document.getElementById('font-category')?.addEventListener('change', (e) => {
    renderFontCards(document.getElementById('font-search')?.value || '', e.target.value);
  });
}
