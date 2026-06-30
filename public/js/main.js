/* --- ATELIER GABY INTERACTION CONTROLLER --- */

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initNavScroll();
  initIntersectionObserver();
  loadProducts();
  initCart();
  initGallery();
  loadCmsContent();
  document.getElementById('year-label').textContent = new Date().getFullYear();
});

// 1. THEME SWITCHER
function initTheme() {
  const toggleBtn = document.getElementById('theme-toggle');
  const icon = document.getElementById('theme-icon');
  const savedTheme = localStorage.getItem('theme') || 'light';
  
  document.documentElement.setAttribute('data-theme', savedTheme);
  updateThemeIcon(savedTheme, icon);

  toggleBtn.addEventListener('click', () => {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
    updateThemeIcon(newTheme, icon);
    showToast(`Switched to ${newTheme} theme`);
  });
}

function updateThemeIcon(theme, icon) {
  if (theme === 'dark') {
    // Moon Icon SVG
    icon.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />';
  } else {
    // Sun Icon SVG
    icon.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m0-12.728l.707.707m12.728 12.728l.707.707M12 8a4 4 0 100 8 4 4 0 000-8z" />';
  }
}

// 2. SHRINK NAVIGATION HEADER ON SCROLL
function initNavScroll() {
  const header = document.getElementById('nav');
  window.addEventListener('scroll', () => {
    if (window.scrollY > 50) {
      header.classList.add('scrolled');
    } else {
      header.classList.remove('scrolled');
    }
  });
}

// 3. OBSERVE ELEMENTS FOR SMOOTH REVEALS
function initIntersectionObserver() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('active');
        observer.unobserve(entry.target); // Reveal only once
      }
    });
  }, { threshold: 0.15 });

  // Initial elements
  document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
  
  // Expose observer globally so dynamic items can use it
  window.revealObserver = observer;
}

// 4. FETCH AND RENDER CURATED PRODUCTS
// We use high-resolution editorial stock photos as fallbacks so it looks outstanding immediately.
const imageFallbacks = {
  1: {
    primary: "https://images.unsplash.com/photo-1608248597481-496100c8c836?q=80&w=600&auto=format&fit=crop",
    secondary: "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?q=80&w=600&auto=format&fit=crop"
  },
  2: {
    primary: "https://images.unsplash.com/photo-1601049676099-e7ed07d825b0?q=80&w=600&auto=format&fit=crop",
    secondary: "https://images.unsplash.com/photo-1617897903246-719242758050?q=80&w=600&auto=format&fit=crop"
  },
  3: {
    primary: "https://images.unsplash.com/photo-1608248597279-f99d160bfcbc?q=80&w=600&auto=format&fit=crop",
    secondary: "https://images.unsplash.com/photo-1535585209827-a15fcdbc4c2d?q=80&w=600&auto=format&fit=crop"
  },
  4: {
    primary: "https://images.unsplash.com/photo-1556228720-195a672e8a03?q=80&w=600&auto=format&fit=crop",
    secondary: "https://images.unsplash.com/photo-1626806787461-102c1bfaaea1?q=80&w=600&auto=format&fit=crop"
  },
  5: {
    primary: "https://images.unsplash.com/photo-1590156546746-c589a11c84f3?q=80&w=600&auto=format&fit=crop",
    secondary: "https://images.unsplash.com/photo-1630019852942-f89202989a59?q=80&w=600&auto=format&fit=crop"
  },
  6: {
    primary: "https://images.unsplash.com/photo-1583847268964-b28dc8f51f92?q=80&w=600&auto=format&fit=crop",
    secondary: "https://images.unsplash.com/photo-1576243345690-4e4b79b63288?q=80&w=600&auto=format&fit=crop"
  }
};

let productsList = [];

async function loadProducts() {
  const container = document.getElementById('products-list');
  try {
    const res = await fetch('/api/products');
    if (!res.ok) throw new Error('API failed');
    productsList = await res.json();

    container.innerHTML = '';
    
    productsList.forEach(p => {
      const images = imageFallbacks[p.id] || imageFallbacks[1];
      const card = document.createElement('div');
      card.className = 'product-card reveal';
      card.innerHTML = `
        <div class="product-card__images">
          <img src="${images.primary}" alt="${p.name}" class="product-card__img product-card__img--primary" loading="lazy">
          <img src="${images.secondary}" alt="${p.name} active view" class="product-card__img product-card__img--secondary" loading="lazy">
          <div class="product-card__overlay">
            <button class="product-card__add-btn" data-id="${p.id}">Add to Ritual</button>
          </div>
        </div>
        <div class="product-card__content">
          <span class="product-card__tagline">${p.tagline}</span>
          <h3 class="product-card__name">${p.name}</h3>
          <div class="product-card__details">
            <span class="product-card__price">$${parseFloat(p.price).toFixed(2)}</span>
            <span class="product-card__stock ${p.inventory < 10 ? 'low-stock' : ''} ${p.inventory === 0 ? 'out-of-stock' : ''}">
              ${p.inventory === 0 ? 'Sold Out' : p.inventory < 10 ? `Only ${p.inventory} left` : 'In Stock'}
            </span>
          </div>
        </div>
      `;

      container.appendChild(card);
      
      // Wire up card 3D tilt
      apply3DTilt(card);
      
      // Observe dynamic element
      if (window.revealObserver) {
        window.revealObserver.observe(card);
      }
    });

    // Wire up Add to Cart button listeners
    container.querySelectorAll('.product-card__add-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = parseInt(e.target.dataset.id);
        const product = productsList.find(p => p.id === id);
        if (product && product.inventory > 0) {
          addToCart(product);
        } else {
          showToast('Product is currently out of stock');
        }
      });
    });

  } catch (error) {
    console.error('Error loading products:', error);
    container.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:3rem; color:#c94c4c;">Failed to load catalog. Please check that the server is running.</div>`;
  }
}

// 5. 3D TILT EFFECT
function apply3DTilt(card) {
  card.addEventListener('mousemove', (e) => {
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // Normalize coordinates around zero center (-0.5 to 0.5)
    const px = (x / rect.width) - 0.5;
    const py = (y / rect.height) - 0.5;
    
    // Rotate max 8 degrees
    const rotateX = py * -16;
    const rotateY = px * 16;
    
    card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-5px)`;
  });

  card.addEventListener('mouseleave', () => {
    card.style.transform = `perspective(1000px) rotateX(0deg) rotateY(0deg) translateY(0)`;
  });
}

// 6. SHOPPING CART SYSTEM
let cart = [];

function initCart() {
  const overlay = document.getElementById('cart-overlay');
  const toggleBtn = document.getElementById('cart-toggle');
  const closeBtn = document.getElementById('cart-close');
  const checkoutTrigger = document.getElementById('checkout-trigger');
  
  // Checkout Modal triggers
  const checkoutModal = document.getElementById('checkout-modal');
  const checkoutClose = document.getElementById('checkout-close');
  const checkoutForm = document.getElementById('checkout-form');
  const successClose = document.getElementById('success-close-btn');

  // Load from local storage
  cart = JSON.parse(localStorage.getItem('cart')) || [];
  updateCartUI();

  // Drawer Toggle
  toggleBtn.addEventListener('click', () => overlay.classList.add('active'));
  closeBtn.addEventListener('click', () => overlay.classList.remove('active'));
  
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.classList.remove('active');
  });

  // Open Checkout Modal
  checkoutTrigger.addEventListener('click', () => {
    if (cart.length === 0) {
      showToast('Select items to start your ritual checkout');
      return;
    }
    overlay.classList.remove('active');
    
    // Calculate total
    const total = cart.reduce((sum, item) => sum + (item.price * item.qty), 0);
    document.getElementById('checkout-total').textContent = `$${total.toFixed(2)}`;
    
    // Show modal form
    document.getElementById('checkout-form-view').style.display = 'block';
    document.getElementById('checkout-success-view').style.display = 'none';
    checkoutModal.classList.add('active');
  });

  // Close Checkout Modal
  checkoutClose.addEventListener('click', () => checkoutModal.classList.remove('active'));
  checkoutModal.addEventListener('click', (e) => {
    if (e.target === checkoutModal) checkoutModal.classList.remove('active');
  });

  // Handle Checkout submission
  checkoutForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = checkoutForm.querySelector('button[type="submit"]');
    submitBtn.textContent = 'Processing...';
    submitBtn.disabled = true;

    const orderData = {
      customer_name: document.getElementById('cust-name').value,
      customer_email: document.getElementById('cust-email').value,
      customer_phone: document.getElementById('cust-phone').value,
      items: cart,
      total: cart.reduce((sum, item) => sum + (item.price * item.qty), 0)
    };

    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderData)
      });

      if (!res.ok) throw new Error('Checkout failed');
      const result = await res.json();

      if (result.success) {
        // Clear cart
        cart = [];
        localStorage.removeItem('cart');
        updateCartUI();

        // Switch checkout content to Success
        document.getElementById('checkout-form-view').style.display = 'none';
        document.getElementById('checkout-success-view').style.display = 'flex';
        
        showToast('Order submitted successfully!');
        
        // Reload products list to reflect updated inventory
        loadProducts();
      }
    } catch (err) {
      console.error(err);
      showToast('Checkout transaction failed. Try again.');
    } finally {
      submitBtn.textContent = 'Place Order';
      submitBtn.disabled = false;
    }
  });

  // Close success screen
  successClose.addEventListener('click', () => {
    checkoutModal.classList.remove('active');
    checkoutForm.reset();
  });
}

function addToCart(product) {
  const existing = cart.find(item => item.id === product.id);
  
  if (existing) {
    if (existing.qty >= product.inventory) {
      showToast('Maximum available stock reached.');
      return;
    }
    existing.qty++;
  } else {
    cart.push({
      id: product.id,
      name: product.name,
      price: product.price,
      qty: 1
    });
  }

  localStorage.setItem('cart', JSON.stringify(cart));
  updateCartUI();
  
  // Bounce counter bubble
  const counter = document.getElementById('cart-counter');
  counter.classList.add('bounce');
  setTimeout(() => counter.classList.remove('bounce'), 300);

  showToast(`Added ${product.name} to ritual`);
}

function updateCartUI() {
  const container = document.getElementById('cart-items-container');
  const subtotalLabel = document.getElementById('cart-subtotal');
  const counter = document.getElementById('cart-counter');

  // Count items
  const totalCount = cart.reduce((sum, item) => sum + item.qty, 0);
  counter.textContent = totalCount;

  if (cart.length === 0) {
    container.innerHTML = `<p style="text-align: center; margin-top: 4rem; color: hsla(var(--text-color), 0.5);">Your cart is empty.</p>`;
    subtotalLabel.textContent = "$0.00";
    return;
  }

  container.innerHTML = '';
  let subtotal = 0;

  cart.forEach((item, index) => {
    const images = imageFallbacks[item.id] || imageFallbacks[1];
    const totalItemPrice = item.price * item.qty;
    subtotal += totalItemPrice;

    const row = document.createElement('div');
    row.className = 'cart-item';
    row.style.animationDelay = `${index * 0.05}s`;
    row.innerHTML = `
      <img src="${images.primary}" alt="${item.name}">
      <div class="cart-item__info">
        <h4>${item.name}</h4>
        <div class="cart-item__price">$${parseFloat(item.price).toFixed(2)}</div>
        <div class="cart-item__qty">
          <button class="qty-minus" data-id="${item.id}">-</button>
          <span>${item.qty}</span>
          <button class="qty-plus" data-id="${item.id}">+</button>
        </div>
      </div>
      <button class="cart-item__remove" data-id="${item.id}" aria-label="Remove item">
        <svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
        </svg>
      </button>
    `;
    container.appendChild(row);
  });

  subtotalLabel.textContent = `$${subtotal.toFixed(2)}`;

  // Wire up quantity buttons
  container.querySelectorAll('.qty-minus').forEach(btn => {
    btn.addEventListener('click', (e) => adjustQty(parseInt(e.target.dataset.id), -1));
  });

  container.querySelectorAll('.qty-plus').forEach(btn => {
    btn.addEventListener('click', (e) => adjustQty(parseInt(e.target.dataset.id), 1));
  });

  // Wire up remove buttons
  container.querySelectorAll('.cart-item__remove').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const button = e.target.closest('.cart-item__remove');
      removeFromCart(parseInt(button.dataset.id));
    });
  });
}

function adjustQty(id, delta) {
  const item = cart.find(item => item.id === id);
  if (!item) return;

  const product = productsList.find(p => p.id === id);
  const maxStock = product ? product.inventory : 99;

  item.qty += delta;
  
  if (item.qty <= 0) {
    removeFromCart(id);
  } else if (item.qty > maxStock) {
    showToast(`Maximum stock limit reached.`);
    item.qty = maxStock;
  } else {
    localStorage.setItem('cart', JSON.stringify(cart));
    updateCartUI();
  }
}

function removeFromCart(id) {
  cart = cart.filter(item => item.id !== id);
  localStorage.setItem('cart', JSON.stringify(cart));
  updateCartUI();
  showToast('Removed item from ritual');
}

// 8. MEDIA GALLERY & LIGHTBOX
const galleryData = [
  {
    id: 1,
    type: "image",
    title: "Bridal Updo Detail",
    tag: "Editorial",
    url: "https://images.unsplash.com/photo-1595777457583-95e059d581b8?q=80&w=600&auto=format&fit=crop",
    thumb: "https://images.unsplash.com/photo-1595777457583-95e059d581b8?q=80&w=600&auto=format&fit=crop"
  },
  {
    id: 2,
    type: "video",
    title: "Styling Masterclass",
    tag: "Atelier Flow",
    url: "https://assets.mixkit.co/videos/preview/mixkit-hairdresser-brushing-customer-hair-in-salon-42861-large.mp4",
    thumb: "https://images.unsplash.com/photo-1562322140-8baeececf3df?q=80&w=600&auto=format&fit=crop"
  },
  {
    id: 3,
    type: "image",
    title: "Refined Balayage",
    tag: "Highlights",
    url: "https://images.unsplash.com/photo-1562322140-8baeececf3df?q=80&w=600&auto=format&fit=crop",
    thumb: "https://images.unsplash.com/photo-1562322140-8baeececf3df?q=80&w=600&auto=format&fit=crop"
  },
  {
    id: 4,
    type: "video",
    title: "Precision Haircut",
    tag: "Cuts",
    url: "https://assets.mixkit.co/videos/preview/mixkit-haircut-procedure-in-a-hair-salon-40292-large.mp4",
    thumb: "https://images.unsplash.com/photo-1595777457583-95e059d581b8?q=80&w=600&auto=format&fit=crop"
  },
  {
    id: 5,
    type: "image",
    title: "Editorial Chignon",
    tag: "Bridal",
    url: "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?q=80&w=600&auto=format&fit=crop",
    thumb: "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?q=80&w=600&auto=format&fit=crop"
  },
  {
    id: 6,
    type: "video",
    title: "Formulation Mist",
    tag: "Atelier Care",
    url: "https://assets.mixkit.co/videos/preview/mixkit-spraying-water-on-hair-in-salon-42864-large.mp4",
    thumb: "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?q=80&w=600&auto=format&fit=crop"
  }
];

function initGallery() {
  const container = document.getElementById('gallery-list');
  const modal = document.getElementById('lightbox-modal');
  const closeBtn = document.getElementById('lightbox-close');
  const content = document.getElementById('lightbox-content');

  if (!container) return;

  container.innerHTML = '';

  galleryData.forEach(item => {
    const card = document.createElement('div');
    card.className = 'gallery-card reveal';
    
    // Play/Zoom SVG icons
    const iconMarkup = item.type === 'video' 
      ? `<svg width="24" height="24" fill="white" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>`
      : `<svg width="24" height="24" fill="none" stroke="white" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v6m3-3H7"/></svg>`;

    card.innerHTML = `
      <img src="${item.thumb}" alt="${item.title}" class="gallery-card__media" loading="lazy">
      <div class="gallery-card__overlay">
        <div class="gallery-card__icon">${iconMarkup}</div>
        <h4 class="gallery-card__title">${item.title}</h4>
        <span class="gallery-card__tag">${item.tag}</span>
      </div>
    `;

    card.addEventListener('click', () => openLightbox(item, modal, content));
    container.appendChild(card);

    if (window.revealObserver) {
      window.revealObserver.observe(card);
    }
  });

  // Lightbox Close triggers
  closeBtn.addEventListener('click', () => closeLightbox(modal, content));
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeLightbox(modal, content);
  });

  // Keyboard support (Esc)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('active')) {
      closeLightbox(modal, content);
    }
  });
}

function openLightbox(item, modal, content) {
  content.innerHTML = '';
  
  if (item.type === 'video') {
    const video = document.createElement('video');
    video.src = item.url;
    video.controls = true;
    video.autoplay = true;
    video.playsInline = true;
    content.appendChild(video);
  } else {
    const img = document.createElement('img');
    img.src = item.url;
    img.alt = item.title;
    content.appendChild(img);
  }

  modal.classList.add('active');
}

function closeLightbox(modal, content) {
  modal.classList.remove('active');
  // Pause video and clear source to stop downloads
  const video = content.querySelector('video');
  if (video) {
    video.pause();
    video.src = '';
    video.load();
  }
  setTimeout(() => {
    content.innerHTML = '';
  }, 400);
}

// 7. TOAST MANAGER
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

  // Auto remove toast
  setTimeout(() => {
    toast.classList.add('fade-out');
    toast.addEventListener('transitionend', () => toast.remove());
  }, 3000);
}

// 9. DYNAMIC CMS BINDINGS
async function loadCmsContent() {
  try {
    const res = await fetch('/api/content');
    if (!res.ok) throw new Error('CMS API failed');
    const content = await res.json();

    // Helper to safety inject text with line breaks
    const setCmsText = (id, key) => {
      const el = document.getElementById(id);
      if (el && content[key]) {
        el.innerHTML = content[key].replace(/\n/g, '<br>');
      }
    };

    // Helper to safety inject image src
    const setCmsImage = (id, key) => {
      const el = document.getElementById(id);
      if (el && content[key]) {
        el.src = content[key];
      }
    };

    // Bind all fields
    setCmsText('cms-logo', 'logo_text');
    setCmsText('cms-hero-title', 'hero_title');
    setCmsText('cms-hero-desc', 'hero_desc');
    setCmsImage('cms-hero-image', 'hero_image_url');
    setCmsText('cms-about-title', 'about_title');
    setCmsText('cms-about-desc', 'about_desc');
    setCmsText('cms-footer-logo', 'logo_text');
    setCmsText('cms-footer-desc', 'footer_desc');
    setCmsText('cms-footer-address', 'footer_address');
    setCmsText('cms-footer-phone', 'footer_phone');
    setCmsText('cms-footer-email', 'footer_email');

  } catch (error) {
    console.error('Error loading storefront CMS content:', error);
  }
}
