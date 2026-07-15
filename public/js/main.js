/* --- ATELIER GABY INTERACTION CONTROLLER --- */

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initNavScroll();
  initIntersectionObserver();
  loadServices();
  initGallery();
  loadCmsContent();
  document.getElementById('year-label').textContent = new Date().getFullYear();
});

// Helper to check if URL represents video media
function isVideoUrl(url) {
  if (!url) return false;
  const videoExtensions = ['.mp4', '.webm', '.ogg', '.mov'];
  const lowercaseUrl = url.toLowerCase();
  return videoExtensions.some(ext => lowercaseUrl.includes(ext) || lowercaseUrl.endsWith(ext));
}

// Helper to render media element dynamically (picture or video)
function renderMediaElement(containerId, url, altText = '') {
  const container = document.getElementById(containerId);
  if (!container || !url) return;
  container.innerHTML = '';
  
  if (isVideoUrl(url)) {
    const video = document.createElement('video');
    video.src = url;
    video.autoplay = true;
    video.loop = true;
    video.muted = true;
    video.playsInline = true;
    video.style.width = '100%';
    video.style.height = '100%';
    video.style.objectFit = 'cover';
    container.appendChild(video);
  } else {
    const img = document.createElement('img');
    img.src = url;
    img.alt = altText;
    img.style.width = '100%';
    img.style.height = '100%';
    img.style.objectFit = 'cover';
    container.appendChild(img);
  }
}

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

// 4. FETCH AND RENDER DYNAMIC SERVICES CATALOG
let servicesList = [];

async function loadServices() {
  const container = document.getElementById('services-list');
  if (!container) return;
  try {
    const res = await fetch('/api/services');
    if (!res.ok) throw new Error('API failed');
    servicesList = await res.json();

    container.innerHTML = '';
    
    servicesList.forEach((s, idx) => {
      const card = document.createElement('div');
      card.className = 'product-card reveal'; // Reuses premium card layout styling
      
      const idxStr = String(idx + 1).padStart(2, '0');
      
      let mediaMarkup = '';
      if (isVideoUrl(s.media_path)) {
        mediaMarkup = `
          <video src="${s.media_path}" autoplay loop muted playsinline class="product-card__img product-card__img--primary" loading="lazy"></video>
          <div class="video-play-indicator">
            <svg width="20" height="20" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
          </div>
        `;
      } else {
        mediaMarkup = `
          <img src="${s.media_path}" alt="${s.name}" class="product-card__img product-card__img--primary" loading="lazy">
        `;
      }

      card.innerHTML = `
        <div class="product-card__images">
          <div class="service-media-container">
            ${mediaMarkup}
          </div>
          <div class="product-card__overlay">
            <button class="product-card__add-btn view-service-media-btn" data-id="${s.id}">View Showcase</button>
          </div>
        </div>
        <div class="product-card__content">
          <span class="product-card__tagline">№ ${idxStr} &middot; Hair Design</span>
          <h3 class="product-card__name">${s.name}</h3>
          <p style="font-size: 0.85rem; line-height: 1.5; margin-top: 0.5rem; color: hsla(var(--text-color), 0.7);">${s.description}</p>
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

    // Wire up View Showcase button listeners
    container.querySelectorAll('.view-service-media-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = parseInt(e.target.dataset.id);
        const service = servicesList.find(s => s.id === id);
        if (service) {
          const modal = document.getElementById('lightbox-modal');
          const content = document.getElementById('lightbox-content');
          openLightbox({
            type: isVideoUrl(service.media_path) ? 'video' : 'image',
            url: service.media_path,
            title: service.name
          }, modal, content);
        }
      });
    });

  } catch (error) {
    console.error('Error loading services:', error);
    container.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 3rem; color: #c94c4c;">Failed to load services catalog. Please check that the server is running.</div>`;
  }
}

// 5. 3D TILT EFFECT
function apply3DTilt(card) {
  card.addEventListener('mousemove', (e) => {
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    const px = (x / rect.width) - 0.5;
    const py = (y / rect.height) - 0.5;
    
    const rotateX = py * -16;
    const rotateY = px * 16;
    
    card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-5px)`;
  });

  card.addEventListener('mouseleave', () => {
    card.style.transform = `perspective(1000px) rotateX(0deg) rotateY(0deg) translateY(0)`;
  });
}

// 6. MEDIA GALLERY & LIGHTBOX
let galleryDataList = [];

async function initGallery() {
  const container = document.getElementById('gallery-list');
  const modal = document.getElementById('lightbox-modal');
  const closeBtn = document.getElementById('lightbox-close');
  const content = document.getElementById('lightbox-content');

  if (!container) return;

  try {
    const res = await fetch('/api/gallery');
    if (!res.ok) throw new Error('Failed to fetch gallery items');
    galleryDataList = await res.json();

    container.innerHTML = '';

    galleryDataList.forEach(item => {
      const card = document.createElement('div');
      card.className = 'gallery-card reveal';
      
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

  } catch (error) {
    console.error('Error loading gallery details:', error);
    container.innerHTML = `<p style="grid-column: 1/-1; text-align: center; color: #c94c4c;">Failed to load visual gallery.</p>`;
  }

  // Lightbox Close triggers
  closeBtn.addEventListener('click', () => closeLightbox(modal, content));
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeLightbox(modal, content);
  });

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

  setTimeout(() => {
    toast.classList.add('fade-out');
    toast.addEventListener('transitionend', () => toast.remove());
  }, 3000);
}

// 8. DYNAMIC CMS BINDINGS (Binds all copy and photo/video inserts)
async function loadCmsContent() {
  try {
    const res = await fetch('/api/content');
    if (!res.ok) throw new Error('CMS API failed');
    const content = await res.json();

    const setCmsText = (id, key) => {
      const el = document.getElementById(id);
      if (el && content[key]) {
        el.innerHTML = content[key].replace(/\n/g, '<br>');
      }
    };

    // Bind Brand Info & Hero
    setCmsText('cms-logo', 'logo_text');
    setCmsText('cms-hero-title', 'hero_title');
    setCmsText('cms-hero-desc', 'hero_desc');
    const heroImage = document.getElementById('cms-hero-image');
    if (heroImage && content['hero_image_url']) {
      heroImage.src = content['hero_image_url'];
    }

    // Bind Intro Text & Philosophy
    setCmsText('cms-intro-title', 'intro_title');
    setCmsText('cms-intro-desc1', 'intro_desc1');
    setCmsText('cms-intro-desc2', 'intro_desc2');

    // Bind Intro Inserts ( Bridal & Certificate Media )
    renderMediaElement('intro-bridal-placeholder', content['intro_bridal_photo'], 'Bridal Showcase');
    renderMediaElement('intro-certificates-placeholder', content['intro_certificates_photo'], 'Expert Certificates');

    // Bind Hours
    setCmsText('cms-hours-summer-title', 'hours_summer_title');
    setCmsText('cms-hours-summer-line1', 'hours_summer_line1');
    setCmsText('cms-hours-summer-line2', 'hours_summer_line2');
    setCmsText('cms-hours-summer-line3', 'hours_summer_line3');

    setCmsText('cms-hours-winter-title', 'hours_winter_title');
    setCmsText('cms-hours-winter-line1', 'hours_winter_line1');
    setCmsText('cms-hours-winter-line2', 'hours_winter_line2');
    setCmsText('cms-hours-winter-line3', 'hours_winter_line3');

    // Bind Address Details
    setCmsText('cms-address-title', 'address_title');
    setCmsText('cms-address-line1', 'address_line1');
    setCmsText('cms-address-line2', 'address_line2');
    setCmsText('cms-address-line3', 'address_line3');

    const mapLink = document.getElementById('cms-address-map-link');
    if (mapLink && content['address_map_link']) {
      mapLink.href = content['address_map_link'];
    }

    // Bind Contacts & Social Links
    setCmsText('cms-contact-title', 'contact_title');
    setCmsText('cms-contact-phone', 'contact_phone');

    const whatsapp = document.getElementById('cms-contact-whatsapp');
    if (whatsapp && content['contact_whatsapp']) {
      whatsapp.textContent = content['contact_whatsapp'];
      document.getElementById('cms-contact-whatsapp-link').href = `https://wa.me/${content['contact_whatsapp'].replace(/[^\d+]/g, '')}`;
    }

    const email = document.getElementById('cms-contact-email');
    if (email && content['contact_email']) {
      email.textContent = content['contact_email'];
      document.getElementById('cms-contact-email-link').href = `mailto:${content['contact_email']}`;
    }

    const insta = document.getElementById('cms-credentials-instagram');
    if (insta && content['credentials_instagram']) {
      insta.textContent = content['credentials_instagram'];
      document.getElementById('cms-credentials-instagram-link').href = `https://instagram.com/${content['credentials_instagram']}`;
    }

    const facebook = document.getElementById('cms-credentials-facebook');
    if (facebook && content['credentials_facebook']) {
      facebook.textContent = content['credentials_facebook'];
      document.getElementById('cms-credentials-facebook-link').href = `https://facebook.com/${encodeURIComponent(content['credentials_facebook'])}`;
    }

    // Bind Footer Info
    setCmsText('cms-footer-logo', 'logo_text');
    setCmsText('cms-footer-desc', 'footer_desc');
    setCmsText('cms-footer-address', 'footer_address');
    setCmsText('cms-footer-phone', 'footer_phone');
    setCmsText('cms-footer-email', 'footer_email');

  } catch (error) {
    console.error('Error loading storefront CMS content:', error);
  }
}
