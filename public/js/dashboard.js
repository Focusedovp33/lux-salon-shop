/* --- ATELIER GABY OPERATIONS CONTROLLER --- */

let adminPasscode = '';
let productsCatalog = [];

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

  // Check if already unlocked in this session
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
      
      // Animate transition
      lockView.style.opacity = '0';
      setTimeout(() => {
        lockView.style.display = 'none';
        dashboardView.style.display = 'block';
        dashboardView.style.opacity = '0';
        // Fade in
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

// 2. INITIALIZE UNLOCKED OPERATIONS DASHBOARD
function initDashboardPanel() {
  initTabs();
  loadAnalytics();
  loadOrders();
  loadInventory();
  loadCmsForm();
  initProductModal();
  loadGallery();
  initGalleryModal();
  initFileUploaders();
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

// 4. LOAD ANALYTICS & DRAW SVG SALES CHART
async function loadAnalytics() {
  try {
    const res = await fetch('/api/admin/stats');
    if (!res.ok) throw new Error('Failed to fetch stats');
    const stats = await res.json();

    document.getElementById('stat-revenue').textContent = `$${(stats.totalSales || 0).toFixed(2)}`;
    document.getElementById('stat-orders').textContent = stats.totalOrders || 0;
    document.getElementById('stat-pending').textContent = stats.pendingOrders || 0;
    document.getElementById('stat-low-stock').textContent = stats.lowStockProducts || 0;

    let points = [];
    if (stats.history && stats.history.length > 0) {
      points = stats.history.map(item => ({
        label: formatDate(item.order_date),
        value: item.daily_sales
      }));
    } else {
      points = [
        { label: "Jun 24", value: 120 },
        { label: "Jun 25", value: 280 },
        { label: "Jun 26", value: 190 },
        { label: "Jun 27", value: 340 },
        { label: "Jun 28", value: 410 },
        { label: "Jun 29", value: 310 },
        { label: "Jun 30", value: 580 }
      ];
    }

    renderSVGChart(points);

  } catch (error) {
    console.error('Error loading analytics:', error);
    showToast('Failed to load metrics.');
  }
}

function renderSVGChart(points) {
  const linePath = document.getElementById('chart-line-path');
  const areaPath = document.getElementById('chart-area-path');
  const dotsGroup = document.getElementById('chart-dots');
  const labelsGroup = document.getElementById('chart-labels-x');

  dotsGroup.innerHTML = '';
  labelsGroup.innerHTML = '';

  const chartWidth = 900;
  const chartHeight = 240;
  const xStart = 50;
  const yBase = 290;

  const maxVal = Math.max(...points.map(p => p.value), 100) * 1.1;
  const stepX = chartWidth / (points.length - 1);

  let pathCoords = [];
  
  points.forEach((p, index) => {
    const x = xStart + (index * stepX);
    const heightPercent = p.value / maxVal;
    const y = yBase - (heightPercent * chartHeight);
    pathCoords.push({ x, y });

    const txt = document.createElementNS("http://www.w3.org/2000/svg", "text");
    txt.setAttribute("x", x);
    txt.setAttribute("y", yBase + 25);
    txt.setAttribute("class", "chart-label");
    txt.textContent = p.label;
    labelsGroup.appendChild(txt);

    const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    circle.setAttribute("cx", x);
    circle.setAttribute("cy", y);
    circle.setAttribute("r", 5);
    circle.setAttribute("fill", "hsl(var(--primary-color))");
    circle.setAttribute("stroke", "hsl(var(--white))");
    circle.setAttribute("stroke-width", 2);
    circle.setAttribute("class", "chart-dot");

    circle.addEventListener('mouseenter', () => {
      showToast(`Sales: $${p.value.toFixed(2)} on ${p.label}`);
    });
    dotsGroup.appendChild(circle);
  });

  let dLine = `M ${pathCoords[0].x} ${pathCoords[0].y}`;
  for(let i=1; i<pathCoords.length; i++) {
    dLine += ` L ${pathCoords[i].x} ${pathCoords[i].y}`;
  }

  const dArea = `${dLine} L ${pathCoords[pathCoords.length - 1].x} ${yBase} L ${pathCoords[0].x} ${yBase} Z`;

  linePath.setAttribute('d', dLine);
  areaPath.setAttribute('d', dArea);

  const length = linePath.getTotalLength();
  linePath.style.strokeDasharray = length;
  linePath.style.strokeDashoffset = length;
  linePath.getBoundingClientRect();
  linePath.style.transition = 'stroke-dashoffset 2.5s cubic-bezier(0.25, 1, 0.5, 1)';
  linePath.style.strokeDashoffset = '0';
}

// 5. FETCH RECENT TRANSACTIONS
async function loadOrders() {
  const container = document.getElementById('orders-table-body');
  try {
    const res = await fetch('/api/admin/orders');
    if (!res.ok) throw new Error('API failed');
    const orders = await res.json();

    if (orders.length === 0) {
      container.innerHTML = `<tr><td colspan="6" style="text-align: center; padding: 2rem; color: hsla(var(--text-color), 0.5);">No orders placed yet.</td></tr>`;
      return;
    }

    container.innerHTML = '';
    orders.forEach(o => {
      const itemsList = o.items.map(item => `<li>${item.product_name} (x${item.quantity})</li>`).join('');
      
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>#00${o.id}</strong><br><small style="color:hsla(var(--text-color),0.5);">${formatDateTime(o.created_at)}</small></td>
        <td>
          <strong>${o.customer_name}</strong><br>
          <small>${o.customer_email}</small><br>
          <small style="color:hsl(var(--primary-color)); font-weight:500;">${o.customer_phone || 'No WhatsApp'}</small>
        </td>
        <td>
          <ul class="order-items-list">${itemsList}</ul>
        </td>
        <td><strong>$${o.total_price.toFixed(2)}</strong></td>
        <td>
          <span class="status-badge status-badge--${o.status}">${o.status}</span>
        </td>
        <td>
          <select class="order-actions-select" data-id="${o.id}">
            <option value="pending" ${o.status === 'pending' ? 'selected' : ''}>Pending</option>
            <option value="shipped" ${o.status === 'shipped' ? 'selected' : ''}>Shipped</option>
            <option value="completed" ${o.status === 'completed' ? 'selected' : ''}>Completed</option>
            <option value="cancelled" ${o.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
          </select>
        </td>
      `;
      container.appendChild(tr);
    });

    container.querySelectorAll('.order-actions-select').forEach(select => {
      select.addEventListener('change', async (e) => {
        const id = e.target.dataset.id;
        const newStatus = e.target.value;
        await updateOrderStatus(id, newStatus);
      });
    });

  } catch (error) {
    console.error('Error fetching orders:', error);
    container.innerHTML = `<tr><td colspan="6" style="text-align: center; padding: 2rem; color: #c94c4c;">Failed to load transactions.</td></tr>`;
  }
}

async function updateOrderStatus(id, status) {
  try {
    const res = await fetch(`/api/admin/orders/${id}/status`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'x-access-key': adminPasscode
      },
      body: JSON.stringify({ status })
    });
    if (!res.ok) throw new Error('Update failed');
    
    showToast(`Order #00${id} status updated to ${status}`);
    loadAnalytics();
    loadOrders();
  } catch (err) {
    console.error(err);
    showToast('Failed to update status');
  }
}

// 6. FETCH AND RENDER PRODUCT CATALOG FOR EDITING
async function loadInventory() {
  const container = document.getElementById('products-table-body');
  try {
    const res = await fetch('/api/products');
    if (!res.ok) throw new Error('API failed');
    productsCatalog = await res.json();

    container.innerHTML = '';
    productsCatalog.forEach(p => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${p.name}</strong><br><small style="color:hsla(var(--text-color),0.5);">${p.tagline}</small></td>
        <td>${p.category}</td>
        <td><strong>$${parseFloat(p.price).toFixed(2)}</strong></td>
        <td>
          <span style="font-weight: 600;" class="${p.inventory < 10 ? 'text-danger' : ''}">
            ${p.inventory} units
          </span>
        </td>
        <td>
          <button class="inventory-save-btn edit-product-btn" data-id="${p.id}">Edit Item</button>
        </td>
      `;
      container.appendChild(tr);
    });

    container.querySelectorAll('.edit-product-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = parseInt(e.target.dataset.id);
        const product = productsCatalog.find(p => p.id === id);
        if (product) openProductModal(product);
      });
    });

  } catch (error) {
    console.error('Error loading inventory:', error);
    container.innerHTML = `<tr><td colspan="5" style="text-align: center; padding: 2rem; color: #c94c4c;">Failed to load catalog.</td></tr>`;
  }
}

// 7. PRODUCT MODAL CONFIG & SAVE
function initProductModal() {
  const modal = document.getElementById('product-edit-modal');
  const closeBtn = document.getElementById('product-modal-close');
  const cancelBtn = document.getElementById('btn-cancel-prod-edit');
  const form = document.getElementById('product-modal-form');

  const closeModal = () => modal.classList.remove('active');

  closeBtn.addEventListener('click', closeModal);
  cancelBtn.addEventListener('click', closeModal);
  
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('edit-prod-id').value;
    
    const prodData = {
      name: document.getElementById('edit-prod-name').value,
      tagline: document.getElementById('edit-prod-tagline').value,
      price: parseFloat(document.getElementById('edit-prod-price').value),
      inventory: parseInt(document.getElementById('edit-prod-inventory').value),
      category: document.getElementById('edit-prod-category').value,
      featured: parseInt(document.getElementById('edit-prod-featured').value),
      description: document.getElementById('edit-prod-desc').value,
      image: document.getElementById('edit-prod-image').value,
      secondary_image: document.getElementById('edit-prod-sec-image').value
    };

    try {
      const res = await fetch(`/api/admin/products/${id}/update`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-access-key': adminPasscode
        },
        body: JSON.stringify(prodData)
      });

      if (!res.ok) throw new Error('Product update failed');
      const result = await res.json();

      if (result.success) {
        showToast('Product updated successfully!');
        closeModal();
        loadInventory();
        loadAnalytics(); // Reload metrics in case stock status shifted
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to update product details.');
    }
  });
}

function openProductModal(p) {
  document.getElementById('edit-prod-id').value = p.id;
  document.getElementById('edit-prod-name').value = p.name || '';
  document.getElementById('edit-prod-tagline').value = p.tagline || '';
  document.getElementById('edit-prod-price').value = p.price || 0;
  document.getElementById('edit-prod-inventory').value = p.inventory || 0;
  document.getElementById('edit-prod-category').value = p.category || '';
  document.getElementById('edit-prod-featured').value = p.featured !== undefined ? p.featured : 0;
  document.getElementById('edit-prod-desc').value = p.description || '';
  document.getElementById('edit-prod-image').value = p.image || '';
  document.getElementById('edit-prod-sec-image').value = p.secondary_image || '';

  document.getElementById('product-edit-modal').classList.add('active');
}

// 8. FETCH AND POPULATE STOREFRONT COPY EDITOR FORM
async function loadCmsForm() {
  const form = document.getElementById('cms-editor-form');
  try {
    const res = await fetch('/api/content');
    if (!res.ok) throw new Error('Failed to load content');
    const content = await res.json();

    // Loop through keys and populate values
    Object.keys(content).forEach(key => {
      const input = document.getElementById(`input-${key}`);
      if (input) {
        input.value = content[key];
      }
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const saveBtn = form.querySelector('button[type="submit"]');
      saveBtn.textContent = 'Publishing...';
      saveBtn.disabled = true;

      const updates = {};
      const fields = [
        'logo_text', 'hero_title', 'hero_desc', 'hero_image_url', 
        'about_title', 'about_desc', 'footer_desc', 
        'footer_address', 'footer_phone', 'footer_email'
      ];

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

// 9. HELPER UTILS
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

// 10. TOAST SYSTEM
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

// 11. GALLERY MEDIA CONTROLS
let galleryMediaItems = [];

async function loadGallery() {
  const container = document.getElementById('gallery-table-body');
  try {
    const res = await fetch('/api/gallery');
    if (!res.ok) throw new Error('API failed');
    galleryMediaItems = await res.json();

    container.innerHTML = '';
    galleryMediaItems.forEach(item => {
      const mediaHtml = item.type === 'video'
        ? `<video src="${item.url}" style="width: 80px; height: 50px; object-fit: cover; border-radius: 4px;" muted></video>`
        : `<img src="${item.thumb}" style="width: 80px; height: 50px; object-fit: cover; border-radius: 4px;">`;

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${mediaHtml}</td>
        <td><strong>${item.title}</strong></td>
        <td><span class="status-badge" style="background-color: hsla(var(--primary-color), 0.1); color: hsl(var(--primary-color)); font-size: 0.75rem;">${item.tag}</span></td>
        <td><span class="status-badge status-badge--${item.type === 'video' ? 'pending' : 'completed'}">${item.type}</span></td>
        <td>
          <button class="inventory-save-btn edit-gallery-btn" data-id="${item.id}">Edit Item</button>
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
  
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('edit-gal-id').value;
    
    const galData = {
      title: document.getElementById('edit-gal-title').value,
      tag: document.getElementById('edit-gal-tag').value,
      type: document.getElementById('edit-gal-type').value,
      url: document.getElementById('edit-gal-url').value,
      thumb: document.getElementById('edit-gal-thumb').value
    };

    try {
      const res = await fetch(`/api/admin/gallery/${id}/update`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-access-key': adminPasscode
        },
        body: JSON.stringify(galData)
      });

      if (!res.ok) throw new Error('Gallery update failed');
      const result = await res.json();

      if (result.success) {
        showToast('Gallery item updated successfully!');
        closeModal();
        loadGallery();
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to update gallery details.');
    }
  });
}

function openGalleryModal(item) {
  document.getElementById('edit-gal-id').value = item.id;
  document.getElementById('edit-gal-title').value = item.title || '';
  document.getElementById('edit-gal-tag').value = item.tag || '';
  document.getElementById('edit-gal-type').value = item.type || 'image';
  document.getElementById('edit-gal-url').value = item.url || '';
  document.getElementById('edit-gal-thumb').value = item.thumb || '';

  document.getElementById('gallery-edit-modal').classList.add('active');
}

// 12. DUAL FILE UPLOADS
function initFileUploaders() {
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
