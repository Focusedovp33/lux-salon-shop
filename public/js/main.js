/* --- ATELIER GABY INTERACTION CONTROLLER --- */

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initNavScroll();
  initIntersectionObserver();
  loadServices();
  initGallery();
  loadCmsContent();
  initCounterAnimation();
  document.getElementById('year-label').textContent = new Date().getFullYear();
});

// ─── HELPERS ────────────────────────────────────────────────────────────────

function isVideoUrl(url) {
  if (!url) return false;
  return ['.mp4', '.webm', '.ogg', '.mov'].some(ext => url.toLowerCase().includes(ext));
}

function placeholderHTML(label = 'No media yet', subtext = 'Upload from dashboard') {
  return `
    <div class="media-placeholder">
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
        <path stroke-linecap="round" stroke-linejoin="round"
          d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14
             m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
      </svg>
      <p>${label}</p>
      <small>${subtext}</small>
    </div>`;
}

function renderMediaElement(containerId, url, altText = '') {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '';
  if (!url) {
    container.innerHTML = placeholderHTML();
    return;
  }
  if (isVideoUrl(url)) {
    const video = document.createElement('video');
    video.src = url; video.autoplay = true; video.loop = true;
    video.muted = true; video.playsInline = true;
    Object.assign(video.style, { width: '100%', height: '100%', objectFit: 'cover' });
    container.appendChild(video);
  } else {
    const img = document.createElement('img');
    img.src = url; img.alt = altText;
    Object.assign(img.style, { width: '100%', height: '100%', objectFit: 'cover' });
    container.appendChild(img);
  }
}

// ─── 1. THEME SWITCHER ──────────────────────────────────────────────────────

function initTheme() {
  const toggleBtn = document.getElementById('theme-toggle');
  const icon = document.getElementById('theme-icon');
  const savedTheme = localStorage.getItem('theme') || 'dark';
  document.documentElement.setAttribute('data-theme', savedTheme);
  updateThemeIcon(savedTheme, icon);

  toggleBtn.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('theme', next);
    updateThemeIcon(next, icon);
    showToast(`Switched to ${next} theme`);
  });
}

function updateThemeIcon(theme, icon) {
  if (theme === 'dark') {
    icon.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />';
  } else {
    icon.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m0-12.728l.707.707m12.728 12.728l.707.707M12 8a4 4 0 100 8 4 4 0 000-8z" />';
  }
}

// ─── 2. NAV SCROLL ──────────────────────────────────────────────────────────

function initNavScroll() {
  const header = document.getElementById('nav');
  window.addEventListener('scroll', () => {
    header.classList.toggle('scrolled', window.scrollY > 50);
  });
}

// ─── 3. INTERSECTION OBSERVER (REVEAL) ─────────────────────────────────────

function initIntersectionObserver() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('active');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });

  document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
  window.revealObserver = observer;
}

// ─── 4. SERVICES CATALOG ────────────────────────────────────────────────────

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
      card.className = 'product-card reveal';
      // Stagger animation delay
      card.style.animationDelay = `${idx * 80}ms`;

      const idxStr = String(idx + 1).padStart(2, '0');
      let mediaMarkup = '';

      if (!s.media_path) {
        // Styled placeholder when no image uploaded yet
        mediaMarkup = `
          <div style="width:100%;height:100%;display:flex;flex-direction:column;align-items:center;
            justify-content:center;gap:0.5rem;background:linear-gradient(135deg,hsl(var(--card-bg)),
            hsla(var(--primary-color),0.04));color:hsla(var(--text-color),0.3);">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0
                   012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
            </svg>
            <small style="font-size:0.7rem;text-transform:uppercase;letter-spacing:.1em;">No media</small>
          </div>`;
      } else if (isVideoUrl(s.media_path)) {
        mediaMarkup = `
          <video src="${s.media_path}" autoplay loop muted playsinline
            class="product-card__img product-card__img--primary" loading="lazy"></video>
          <div class="video-play-indicator">
            <svg width="20" height="20" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
          </div>`;
      } else {
        mediaMarkup = `<img src="${s.media_path}" alt="${s.name}"
          class="product-card__img product-card__img--primary" loading="lazy">`;
      }

      card.innerHTML = `
        <div class="product-card__images">
          <div class="service-media-container">${mediaMarkup}</div>
          <div class="product-card__overlay">
            <button class="product-card__add-btn view-service-media-btn" data-id="${s.id}">View Showcase</button>
          </div>
        </div>
        <div class="product-card__content">
          <span class="product-card__tagline">№ ${idxStr}</span>
          <h3 class="product-card__name">${s.name}</h3>
          <p style="font-size:0.85rem;line-height:1.55;margin-top:0.5rem;color:hsla(var(--text-color),0.7);">
            ${s.description}
          </p>
        </div>`;

      container.appendChild(card);
      apply3DTilt(card);
      if (window.revealObserver) window.revealObserver.observe(card);
    });

    // Wire up "View Showcase" buttons
    container.querySelectorAll('.view-service-media-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const id = parseInt(e.target.dataset.id);
        const service = servicesList.find(s => s.id === id);
        if (!service || !service.media_path) {
          showToast('No media uploaded for this service yet.');
          return;
        }
        openLightbox({
          type: isVideoUrl(service.media_path) ? 'video' : 'image',
          url: service.media_path,
          title: service.name
        }, document.getElementById('lightbox-modal'), document.getElementById('lightbox-content'));
      });
    });

  } catch (error) {
    console.error('Error loading services:', error);
    container.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:3rem;color:#c94c4c;">
      Failed to load services catalog. Please check that the server is running.</div>`;
  }
}

// ─── 5. 3D TILT ──────────────────────────────────────────────────────────────

function apply3DTilt(card) {
  card.addEventListener('mousemove', (e) => {
    const rect = card.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    card.style.transform = `perspective(1000px) rotateX(${py * -14}deg) rotateY(${px * 14}deg) translateY(-5px)`;
  });
  card.addEventListener('mouseleave', () => {
    card.style.transform = 'perspective(1000px) rotateX(0) rotateY(0) translateY(0)';
  });
}

// ─── 6. GALLERY & LIGHTBOX ──────────────────────────────────────────────────

let galleryDataList = [];

async function initGallery() {
  const container = document.getElementById('gallery-list');
  const modal = document.getElementById('lightbox-modal');
  const closeBtn = document.getElementById('lightbox-close');
  const content = document.getElementById('lightbox-content');
  if (!container) return;

  try {
    const res = await fetch('/api/gallery');
    if (!res.ok) throw new Error('Failed to fetch gallery');
    galleryDataList = await res.json();
    container.innerHTML = '';

    if (galleryDataList.length === 0) {
      container.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:4rem 2rem;">
        <div class="media-placeholder" style="max-width:400px;margin:0 auto;">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2">
            <path stroke-linecap="round" stroke-linejoin="round"
              d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14
                 m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
          </svg>
          <p>Gallery is empty</p>
          <small>Add photos & videos from the dashboard</small>
        </div>
      </div>`;
    } else {
      galleryDataList.forEach((item, idx) => {
        const card = document.createElement('div');
        card.className = 'gallery-card reveal';
        card.style.animationDelay = `${idx * 60}ms`;

        const iconSvg = item.type === 'video'
          ? `<svg width="24" height="24" fill="white" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>`
          : `<svg width="24" height="24" fill="none" stroke="white" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v6m3-3H7"/></svg>`;

        card.innerHTML = `
          <img src="${item.thumb || item.url}" alt="${item.title}" class="gallery-card__media" loading="lazy">
          <div class="gallery-card__overlay">
            <div class="gallery-card__icon">${iconSvg}</div>
            <h4 class="gallery-card__title">${item.title}</h4>
            <span class="gallery-card__tag">${item.tag || ''}</span>
          </div>`;

        card.addEventListener('click', () => openLightbox(item, modal, content));
        container.appendChild(card);
        if (window.revealObserver) window.revealObserver.observe(card);
      });
    }

  } catch (error) {
    console.error('Error loading gallery:', error);
    container.innerHTML = `<p style="grid-column:1/-1;text-align:center;color:#c94c4c;">Failed to load gallery.</p>`;
  }

  closeBtn.addEventListener('click', () => closeLightbox(modal, content));
  modal.addEventListener('click', (e) => { if (e.target === modal) closeLightbox(modal, content); });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('active')) closeLightbox(modal, content);
  });
}

function openLightbox(item, modal, content) {
  content.innerHTML = '';
  if (item.type === 'video') {
    const video = document.createElement('video');
    video.src = item.url; video.controls = true;
    video.autoplay = true; video.playsInline = true;
    content.appendChild(video);
  } else {
    const img = document.createElement('img');
    img.src = item.url; img.alt = item.title || '';
    content.appendChild(img);
  }
  modal.classList.add('active');
}

function closeLightbox(modal, content) {
  modal.classList.remove('active');
  const video = content.querySelector('video');
  if (video) { video.pause(); video.src = ''; video.load(); }
  setTimeout(() => { content.innerHTML = ''; }, 400);
}

// ─── 7. TOAST ────────────────────────────────────────────────────────────────

function showToast(message) {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `
    <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
      <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
    </svg>
    <span>${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('fade-out');
    toast.addEventListener('transitionend', () => toast.remove());
  }, 3000);
}

// ─── 8. COUNTER ANIMATION (Reservation stats) ───────────────────────────────

function initCounterAnimation() {
  const counters = document.querySelectorAll('.res-stat-num');
  if (!counters.length) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        animateCounter(entry.target);
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.5 });

  counters.forEach(c => observer.observe(c));
}

function animateCounter(el) {
  const target = parseInt(el.dataset.target, 10);
  const duration = 1800;
  const startTime = performance.now();

  function update(now) {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
    // Cubic ease-out
    const ease = 1 - Math.pow(1 - progress, 3);
    el.textContent = Math.floor(ease * target);
    if (progress < 1) requestAnimationFrame(update);
    else el.textContent = target;
  }

  requestAnimationFrame(update);
}

// ─── 9. CMS CONTENT BINDINGS ─────────────────────────────────────────────────

async function loadCmsContent() {
  try {
    const res = await fetch('/api/content');
    if (!res.ok) throw new Error('CMS API failed');
    const content = await res.json();

    const setText = (id, key) => {
      const el = document.getElementById(id);
      if (el && content[key]) el.innerHTML = content[key].replace(/\n/g, '<br>');
    };

    // ── Brand & Hero ──
    setText('cms-logo', 'logo_text');
    setText('cms-hero-title', 'hero_title');
    setText('cms-hero-desc', 'hero_desc');

    // ── Hero background (full-bleed behind entire section) ──
    const heroBg = document.getElementById('hero-bg');
    if (heroBg) {
      if (content['hero_image_url']) {
        const url = content['hero_image_url'];
        if (isVideoUrl(url)) {
          heroBg.innerHTML = `<video src="${url}" autoplay loop muted playsinline
            style="width:100%;height:100%;object-fit:cover;object-position:center top;"></video>`;
        } else {
          heroBg.innerHTML = `<img src="${url}" alt="Atelier Gaby"
            style="width:100%;height:100%;object-fit:cover;object-position:center top;">`;
        }
      } else {
        // No image: premium dark editorial gradient as fallback
        heroBg.style.background = `
          radial-gradient(ellipse at 60% 40%, hsla(43,40%,18%,0.6) 0%, transparent 65%),
          linear-gradient(145deg, hsl(24,10%,8%) 0%, hsl(24,10%,14%) 100%)`;
      }
    }

    // ── Hero card frame (floating image on the right) ──
    const heroFrame = document.getElementById('hero-frame');
    if (heroFrame) {
      if (content['hero_feature_url']) {
        const url = content['hero_feature_url'];
        if (isVideoUrl(url)) {
          heroFrame.innerHTML = `<video src="${url}" autoplay loop muted playsinline
            style="width:100%;height:100%;object-fit:cover;"></video>`;
        } else {
          heroFrame.innerHTML = `<img src="${url}" alt="Atelier Gaby"
            style="width:100%;height:100%;object-fit:cover;">`;
        }
      } else {
        heroFrame.innerHTML = `
          <div class="media-placeholder" style="min-height:340px;background:rgba(255,255,255,0.05);
            border:1px dashed rgba(212,175,55,0.3);">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="rgba(212,175,55,0.6)" stroke-width="1.3">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0
                   012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
            </svg>
            <p style="color:rgba(255,255,255,0.5);">Feature Card Image</p>
            <small style="color:rgba(255,255,255,0.3);">Upload from Dashboard → Storefront Copy</small>
          </div>`;
      }
    }

    // ── Intro ──
    setText('cms-intro-title', 'intro_title');
    setText('cms-intro-desc1', 'intro_desc1');
    setText('cms-intro-desc2', 'intro_desc2');

    // Intro media inserts
    renderMediaElement('intro-bridal-placeholder', content['intro_bridal_photo'], 'Bridal Showcase');
    renderMediaElement('intro-certificates-placeholder', content['intro_certificates_photo'], 'Expert Certificates');

    // ── Hours ──
    setText('cms-hours-summer-title', 'hours_summer_title');
    setText('cms-hours-summer-line1', 'hours_summer_line1');
    setText('cms-hours-summer-line2', 'hours_summer_line2');
    setText('cms-hours-summer-line3', 'hours_summer_line3');
    setText('cms-hours-winter-title', 'hours_winter_title');
    setText('cms-hours-winter-line1', 'hours_winter_line1');
    setText('cms-hours-winter-line2', 'hours_winter_line2');
    setText('cms-hours-winter-line3', 'hours_winter_line3');

    // ── Address ──
    setText('cms-address-title', 'address_title');
    setText('cms-address-line1', 'address_line1');
    setText('cms-address-line2', 'address_line2');
    setText('cms-address-line3', 'address_line3');
    const mapLink = document.getElementById('cms-address-map-link');
    if (mapLink && content['address_map_link']) mapLink.href = content['address_map_link'];

    // ── Contact ──
    setText('cms-contact-title', 'contact_title');
    setText('cms-contact-phone', 'contact_phone');

    const whatsappNum = content['contact_whatsapp'];
    if (whatsappNum) {
      const waEl = document.getElementById('cms-contact-whatsapp');
      const waLink = document.getElementById('cms-contact-whatsapp-link');
      if (waEl) waEl.textContent = whatsappNum;
      if (waLink) waLink.href = `https://wa.me/${whatsappNum.replace(/[^\d+]/g, '')}`;
    }

    const emailVal = content['contact_email'];
    if (emailVal) {
      const emailEl = document.getElementById('cms-contact-email');
      const emailLink = document.getElementById('cms-contact-email-link');
      if (emailEl) emailEl.textContent = emailVal;
      if (emailLink) emailLink.href = `mailto:${emailVal}`;
    }

    const instaVal = content['credentials_instagram'];
    if (instaVal) {
      const instaEl = document.getElementById('cms-credentials-instagram');
      const instaLink = document.getElementById('cms-credentials-instagram-link');
      if (instaEl) instaEl.textContent = instaVal;
      if (instaLink) instaLink.href = `https://instagram.com/${instaVal}`;
    }

    const fbVal = content['credentials_facebook'];
    if (fbVal) {
      const fbEl = document.getElementById('cms-credentials-facebook');
      const fbLink = document.getElementById('cms-credentials-facebook-link');
      if (fbEl) fbEl.textContent = fbVal;
      if (fbLink) fbLink.href = `https://facebook.com/${encodeURIComponent(fbVal)}`;
    }

    // ── Reservation CTA Buttons (from CMS phone & whatsapp) ──
    const resWa = document.getElementById('cms-reservation-whatsapp');
    if (resWa && whatsappNum) {
      resWa.href = `https://wa.me/${whatsappNum.replace(/[^\d+]/g, '')}`;
    }
    const resPhone = document.getElementById('cms-reservation-phone');
    if (resPhone && content['contact_phone']) {
      resPhone.href = `tel:${content['contact_phone'].replace(/[^\d+]/g, '')}`;
    }

    // ── Footer ──
    setText('cms-footer-logo', 'logo_text');
    setText('cms-footer-desc', 'footer_desc');
    setText('cms-footer-address', 'footer_address');
    setText('cms-footer-phone', 'footer_phone');
    setText('cms-footer-email', 'footer_email');

    // ── Site Font ──
    applySiteFont(content['site_font'] || 'default');

  } catch (error) {
    console.error('Error loading CMS content:', error);
  }
}


// ─── 10. SITE FONT APPLICATION ─────────────────────────────────────────────

// Font map — mirrors the one in dashboard.js; maps key → {stack, google, label}
const SITE_FONT_MAP = {
  'default': { stack: 'system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif', google: false, label: 'Default' },
  'playfair': { stack: '"Playfair Display",Georgia,serif', google: true, label: 'Playfair Display' },
  'merriweather': { stack: '"Merriweather",Georgia,serif', google: true, label: 'Merriweather' },
  'lora': { stack: '"Lora",Georgia,serif', google: true, label: 'Lora' },
  'cormorant': { stack: '"Cormorant Garamond",Georgia,serif', google: true, label: 'Cormorant Garamond' },
  'eb_garamond': { stack: '"EB Garamond",Georgia,serif', google: true, label: 'EB Garamond' },
  'crimson': { stack: '"Crimson Text",Georgia,serif', google: true, label: 'Crimson Text' },
  'libre_baskerville': { stack: '"Libre Baskerville",Georgia,serif', google: true, label: 'Libre Baskerville' },
  'pt_serif': { stack: '"PT Serif",Georgia,serif', google: true, label: 'PT Serif' },
  'source_serif': { stack: '"Source Serif 4",Georgia,serif', google: true, label: 'Source Serif 4' },
  'bitter': { stack: '"Bitter",Georgia,serif', google: true, label: 'Bitter' },
  'gelasio': { stack: '"Gelasio",Georgia,serif', google: true, label: 'Gelasio' },
  'cardo': { stack: '"Cardo",Georgia,serif', google: true, label: 'Cardo' },
  'spectral': { stack: '"Spectral",Georgia,serif', google: true, label: 'Spectral' },
  'vidaloka': { stack: '"Vidaloka",Georgia,serif', google: true, label: 'Vidaloka' },
  'forum': { stack: '"Forum",Georgia,serif', google: true, label: 'Forum' },
  'fraunces': { stack: '"Fraunces",Georgia,serif', google: true, label: 'Fraunces' },
  'young_serif': { stack: '"Young Serif",Georgia,serif', google: true, label: 'Young Serif' },
  'dm_serif': { stack: '"DM Serif Display",Georgia,serif', google: true, label: 'DM Serif Display' },
  'bodoni_moda': { stack: '"Bodoni Moda",Georgia,serif', google: true, label: 'Bodoni Moda' },
  'italiana': { stack: '"Italiana",serif', google: true, label: 'Italiana' },
  'cinzel': { stack: '"Cinzel",Georgia,serif', google: true, label: 'Cinzel' },
  'marcellus': { stack: '"Marcellus",Georgia,serif', google: true, label: 'Marcellus' },
  'tinos': { stack: '"Tinos",Georgia,serif', google: true, label: 'Tinos' },
  'neuton': { stack: '"Neuton",Georgia,serif', google: true, label: 'Neuton' },
  'josefin_slab': { stack: '"Josefin Slab",Georgia,serif', google: true, label: 'Josefin Slab' },
  'enriqueta': { stack: '"Enriqueta",Georgia,serif', google: true, label: 'Enriqueta' },
  'arvo': { stack: '"Arvo",Georgia,serif', google: true, label: 'Arvo' },
  'rokkitt': { stack: '"Rokkitt",Georgia,serif', google: true, label: 'Rokkitt' },
  'quattrocento': { stack: '"Quattrocento",Georgia,serif', google: true, label: 'Quattrocento' },
  'old_standard': { stack: '"Old Standard TT",Georgia,serif', google: true, label: 'Old Standard TT' },
  'alice': { stack: '"Alice",Georgia,serif', google: true, label: 'Alice' },
  'abhaya_libre': { stack: '"Abhaya Libre",Georgia,serif', google: true, label: 'Abhaya Libre' },
  'inter': { stack: '"Inter",sans-serif', google: true, label: 'Inter' },
  'roboto': { stack: '"Roboto",sans-serif', google: true, label: 'Roboto' },
  'open_sans': { stack: '"Open Sans",sans-serif', google: true, label: 'Open Sans' },
  'lato': { stack: '"Lato",sans-serif', google: true, label: 'Lato' },
  'montserrat': { stack: '"Montserrat",sans-serif', google: true, label: 'Montserrat' },
  'poppins': { stack: '"Poppins",sans-serif', google: true, label: 'Poppins' },
  'nunito': { stack: '"Nunito",sans-serif', google: true, label: 'Nunito' },
  'raleway': { stack: '"Raleway",sans-serif', google: true, label: 'Raleway' },
  'oswald': { stack: '"Oswald",sans-serif', google: true, label: 'Oswald' },
  'ubuntu': { stack: '"Ubuntu",sans-serif', google: true, label: 'Ubuntu' },
  'work_sans': { stack: '"Work Sans",sans-serif', google: true, label: 'Work Sans' },
  'dm_sans': { stack: '"DM Sans",sans-serif', google: true, label: 'DM Sans' },
  'noto_sans': { stack: '"Noto Sans",sans-serif', google: true, label: 'Noto Sans' },
  'source_sans': { stack: '"Source Sans 3",sans-serif', google: true, label: 'Source Sans 3' },
  'pt_sans': { stack: '"PT Sans",sans-serif', google: true, label: 'PT Sans' },
  'fira_sans': { stack: '"Fira Sans",sans-serif', google: true, label: 'Fira Sans' },
  'rubik': { stack: '"Rubik",sans-serif', google: true, label: 'Rubik' },
  'cabin': { stack: '"Cabin",sans-serif', google: true, label: 'Cabin' },
  'josefin_sans': { stack: '"Josefin Sans",sans-serif', google: true, label: 'Josefin Sans' },
  'karla': { stack: '"Karla",sans-serif', google: true, label: 'Karla' },
  'questrial': { stack: '"Questrial",sans-serif', google: true, label: 'Questrial' },
  'barlow': { stack: '"Barlow",sans-serif', google: true, label: 'Barlow' },
  'exo2': { stack: '"Exo 2",sans-serif', google: true, label: 'Exo 2' },
  'hind': { stack: '"Hind",sans-serif', google: true, label: 'Hind' },
  'mulish': { stack: '"Mulish",sans-serif', google: true, label: 'Mulish' },
  'manrope': { stack: '"Manrope",sans-serif', google: true, label: 'Manrope' },
  'outfit': { stack: '"Outfit",sans-serif', google: true, label: 'Outfit' },
  'figtree': { stack: '"Figtree",sans-serif', google: true, label: 'Figtree' },
  'plus_jakarta': { stack: '"Plus Jakarta Sans",sans-serif', google: true, label: 'Plus Jakarta Sans' },
  'be_vietnam': { stack: '"Be Vietnam Pro",sans-serif', google: true, label: 'Be Vietnam Pro' },
  'lexend': { stack: '"Lexend",sans-serif', google: true, label: 'Lexend' },
  'sora': { stack: '"Sora",sans-serif', google: true, label: 'Sora' },
  'nunito_sans': { stack: '"Nunito Sans",sans-serif', google: true, label: 'Nunito Sans' },
  'schibsted': { stack: '"Schibsted Grotesk",sans-serif', google: true, label: 'Schibsted Grotesk' },
  'onest': { stack: '"Onest",sans-serif', google: true, label: 'Onest' },
  'geist': { stack: '"Geist",sans-serif', google: true, label: 'Geist' },
  'libre_franklin': { stack: '"Libre Franklin",sans-serif', google: true, label: 'Libre Franklin' },
  'mulish': { stack: '"Mulish",sans-serif', google: true, label: 'Mulish' },
  'abril_fatface': { stack: '"Abril Fatface",cursive', google: true, label: 'Abril Fatface' },
  'anton': { stack: '"Anton",sans-serif', google: true, label: 'Anton' },
  'bebas': { stack: '"Bebas Neue",sans-serif', google: true, label: 'Bebas Neue' },
  'cinzel': { stack: '"Cinzel",serif', google: true, label: 'Cinzel' },
  'comfortaa': { stack: '"Comfortaa",cursive', google: true, label: 'Comfortaa' },
  'dancing_script': { stack: '"Dancing Script",cursive', google: true, label: 'Dancing Script' },
  'fjalla': { stack: '"Fjalla One",sans-serif', google: true, label: 'Fjalla One' },
  'fredoka': { stack: '"Fredoka",sans-serif', google: true, label: 'Fredoka' },
  'great_vibes': { stack: '"Great Vibes",cursive', google: true, label: 'Great Vibes' },
  'lobster': { stack: '"Lobster",cursive', google: true, label: 'Lobster' },
  'pacifico': { stack: '"Pacifico",cursive', google: true, label: 'Pacifico' },
  'parisienne': { stack: '"Parisienne",cursive', google: true, label: 'Parisienne' },
  'philosopher': { stack: '"Philosopher",serif', google: true, label: 'Philosopher' },
  'poiret_one': { stack: '"Poiret One",cursive', google: true, label: 'Poiret One' },
  'righteous': { stack: '"Righteous",cursive', google: true, label: 'Righteous' },
  'satisfy': { stack: '"Satisfy",cursive', google: true, label: 'Satisfy' },
  'shadows_into': { stack: '"Shadows Into Light",cursive', google: true, label: 'Shadows Into Light' },
  'fira_code': { stack: '"Fira Code",monospace', google: true, label: 'Fira Code' },
  'inconsolata': { stack: '"Inconsolata",monospace', google: true, label: 'Inconsolata' },
  'jetbrains': { stack: '"JetBrains Mono",monospace', google: true, label: 'JetBrains Mono' },
  'roboto_mono': { stack: '"Roboto Mono",monospace', google: true, label: 'Roboto Mono' },
  'source_code': { stack: '"Source Code Pro",monospace', google: true, label: 'Source Code Pro' },
  'space_mono': { stack: '"Space Mono",monospace', google: true, label: 'Space Mono' },
};

function applySiteFont(fontKey) {
  const font = SITE_FONT_MAP[fontKey];
  if (!font) return;

  // Load Google Font if needed
  if (font.google) {
    const encoded = font.label.replace(/\s+/g, '+');
    const linkId = `gfont-${fontKey}`;
    if (!document.getElementById(linkId)) {
      const link = document.createElement('link');
      link.id = linkId;
      link.rel = 'stylesheet';
      link.href = `https://fonts.googleapis.com/css2?family=${encoded}:wght@400;500;600;700&display=swap`;
      document.head.appendChild(link);
    }
  }

  // Apply to entire site via CSS variable
  document.documentElement.style.setProperty('--site-font-family', font.stack);
}
