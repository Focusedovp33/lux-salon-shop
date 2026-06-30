/* --- ATELIER GABY OPERATIONS CONTROLLER --- */

document.addEventListener('DOMContentLoaded', () => {
  loadDashboardData();
});

async function loadDashboardData() {
  await Promise.all([
    fetchStatsAndRenderChart(),
    fetchOrders(),
    fetchInventory()
  ]);
}

// 1. FETCH METRICS AND RENDER CUSTOM VECTOR CHART
async function fetchStatsAndRenderChart() {
  try {
    const res = await fetch('/api/admin/stats');
    if (!res.ok) throw new Error('Failed to fetch stats');
    const stats = await res.json();

    // Populate Key Metrics
    document.getElementById('stat-revenue').textContent = `$${(stats.totalSales || 0).toFixed(2)}`;
    document.getElementById('stat-orders').textContent = stats.totalOrders || 0;
    document.getElementById('stat-pending').textContent = stats.pendingOrders || 0;
    document.getElementById('stat-low-stock').textContent = stats.lowStockProducts || 0;

    // Compile chart points
    // If no real database transactions are present yet, draw an elegant default trendline
    let points = [];
    if (stats.history && stats.history.length > 0) {
      points = stats.history.map(item => ({
        label: formatDate(item.order_date),
        value: item.daily_sales
      }));
    } else {
      // Mock history showing organic brand growth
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
    console.error('Error fetching stats:', error);
    showToast('Failed to load real-time analytics.');
  }
}

// 2. RENDER THE PREMIUM SVG LINE CHART WITH GRADIENTS
function renderSVGChart(points) {
  const chartSvg = document.getElementById('sales-chart');
  const linePath = document.getElementById('chart-line-path');
  const areaPath = document.getElementById('chart-area-path');
  const dotsGroup = document.getElementById('chart-dots');
  const labelsGroup = document.getElementById('chart-labels-x');

  // Clear past dynamic renders
  dotsGroup.innerHTML = '';
  labelsGroup.innerHTML = '';

  const chartWidth = 900;  // drawing canvas boundaries (x: 50 to 950)
  const chartHeight = 240; // drawing canvas boundaries (y: 50 to 290)
  const xStart = 50;
  const yBase = 290;

  const maxVal = Math.max(...points.map(p => p.value), 100) * 1.1; // Add 10% spacing on top
  const stepX = chartWidth / (points.length - 1);

  let pathCoords = [];
  
  points.forEach((p, index) => {
    const x = xStart + (index * stepX);
    const heightPercent = p.value / maxVal;
    const y = yBase - (heightPercent * chartHeight);
    pathCoords.push({ x, y, label: p.label, value: p.value });

    // 1. Draw Axis X Labels
    const txt = document.createElementNS("http://www.w3.org/2000/svg", "text");
    txt.setAttribute("x", x);
    txt.setAttribute("y", yBase + 25);
    txt.setAttribute("class", "chart-label");
    txt.textContent = p.label;
    labelsGroup.appendChild(txt);

    // 2. Draw Interactive Dots
    const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    circle.setAttribute("cx", x);
    circle.setAttribute("cy", y);
    circle.setAttribute("r", 5);
    circle.setAttribute("fill", "hsl(var(--primary-color))");
    circle.setAttribute("stroke", "hsl(var(--white))");
    circle.setAttribute("stroke-width", 2);
    circle.setAttribute("class", "chart-dot");

    // Simple tooltip behavior
    circle.addEventListener('mouseenter', () => {
      showToast(`Sales: $${p.value.toFixed(2)} on ${p.label}`);
    });
    dotsGroup.appendChild(circle);
  });

  // Compile Path strings
  let dLine = `M ${pathCoords[0].x} ${pathCoords[0].y}`;
  for(let i=1; i<pathCoords.length; i++) {
    dLine += ` L ${pathCoords[i].x} ${pathCoords[i].y}`;
  }

  // Area path closes at base
  const dArea = `${dLine} L ${pathCoords[pathCoords.length - 1].x} ${yBase} L ${pathCoords[0].x} ${yBase} Z`;

  // Apply to SVG
  linePath.setAttribute('d', dLine);
  areaPath.setAttribute('d', dArea);

  // Trigger CSS stroke animation
  const length = linePath.getTotalLength();
  linePath.style.strokeDasharray = length;
  linePath.style.strokeDashoffset = length;
  
  // Force reflow
  linePath.getBoundingClientRect();
  
  linePath.style.transition = 'stroke-dashoffset 2s cubic-bezier(0.25, 1, 0.5, 1)';
  linePath.style.strokeDashoffset = '0';
}

// 3. FETCH AND POPULATE RECENT ORDERS LOG
async function fetchOrders() {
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
      // Format items list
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

    // Wire up change events
    container.querySelectorAll('.order-actions-select').forEach(select => {
      select.addEventListener('change', async (e) => {
        const id = e.target.dataset.id;
        const newStatus = e.target.value;
        await updateOrderStatus(id, newStatus);
      });
    });

  } catch (error) {
    console.error('Error fetching orders:', error);
    container.innerHTML = `<tr><td colspan="6" style="text-align: center; padding: 2rem; color: #c94c4c;">Failed to load transactions history.</td></tr>`;
  }
}

async function updateOrderStatus(id, status) {
  try {
    const res = await fetch(`/api/admin/orders/${id}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    if (!res.ok) throw new Error('Update failed');
    
    showToast(`Order #00${id} status updated to ${status}`);
    
    // Refresh stats and table to update totals & colors
    loadDashboardData();
  } catch (err) {
    console.error(err);
    showToast('Failed to update order status');
  }
}

// 4. FETCH AND POPULATE INVENTORY LEVEL ADJUSTER
async function fetchInventory() {
  const container = document.getElementById('products-table-body');
  try {
    const res = await fetch('/api/products');
    if (!res.ok) throw new Error('API failed');
    const products = await res.json();

    container.innerHTML = '';
    products.forEach(p => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${p.name}</strong><br><small style="color:hsla(var(--text-color),0.5);">${p.tagline}</small></td>
        <td>${p.category}</td>
        <td>
          <span style="font-weight: 600;" class="${p.inventory < 10 ? 'text-danger' : ''}">
            ${p.inventory} units
          </span>
        </td>
        <td>
          <div class="inventory-control-cell">
            <input type="number" class="inventory-input" value="${p.inventory}" min="0" id="stock-val-${p.id}">
            <button class="inventory-save-btn" data-id="${p.id}">Update</button>
          </div>
        </td>
      `;
      container.appendChild(tr);
    });

    // Wire up update handlers
    container.querySelectorAll('.inventory-save-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const id = e.target.dataset.id;
        const inputVal = parseInt(document.getElementById(`stock-val-${id}`).value);
        if (isNaN(inputVal) || inputVal < 0) {
          showToast('Please enter a valid stock amount.');
          return;
        }
        await updateStock(id, inputVal);
      });
    });

  } catch (error) {
    console.error('Error loading inventory:', error);
    container.innerHTML = `<tr><td colspan="4" style="text-align: center; padding: 2rem; color: #c94c4c;">Failed to load products inventory.</td></tr>`;
  }
}

async function updateStock(id, newQty) {
  try {
    const res = await fetch(`/api/admin/products/${id}/inventory`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inventory: newQty })
    });
    if (!res.ok) throw new Error('Inventory update failed');
    
    showToast(`Inventory updated successfully.`);
    loadDashboardData();
  } catch (err) {
    console.error(err);
    showToast('Failed to update stock levels.');
  }
}

// 5. HELPER UTILS
function formatDate(dateStr) {
  // Converts YYYY-MM-DD to "Jun 24" format
  const date = new Date(dateStr);
  if (isNaN(date)) return dateStr;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatDateTime(dateTimeStr) {
  const date = new Date(dateTimeStr);
  if (isNaN(date)) return dateTimeStr;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// 6. TOAST MESSENGER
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
