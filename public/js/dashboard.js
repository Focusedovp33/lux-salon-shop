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
      'footer_desc', 'footer_address', 'footer_phone', 'footer_email'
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
