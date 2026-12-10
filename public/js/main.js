/* --- SALON GABY INTERACTION CONTROLLER --- */

let cmsData = {};
let servicesList = [];
let galleryDataList = [];

document.addEventListener('DOMContentLoaded', async () => {
  initNavScroll();
  initIntersectionObserver();
  await loadCmsContent();
  initTheme();
  loadServices();
  initGallery();
  initCounterAnimation();
  const yearEl = document.getElementById('year-label');
  if (yearEl) yearEl.textContent = new Date().getFullYear();
});

// ─── HELPERS ────────────────────────────────────────────────────────────────

function isVideoUrl(url) {
  if (!url) return false;
  return ['.mp4', '.m4v', '.webm', '.ogg', '.mov', '.avi', '.mkv'].some(ext => url.toLowerCase().includes(ext));
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function placeholderHTML(label = 'No media yet', subtext = 'Upload from dashboard') {
  return `
    <div class="media-placeholder">
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
        <path stroke-linecap="round" stroke-linejoin="round"
          d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14
             m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/>
      </svg>
      <p>${escapeHtml(label)}</p>
      <small>${escapeHtml(subtext)}</small>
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
    video.onerror = () => { container.innerHTML = placeholderHTML('Video unavailable', 'Re-upload from dashboard'); };
    container.appendChild(video);
  } else {
    const img = document.createElement('img');
    img.src = url; img.alt = altText;
    Object.assign(img.style, { width: '100%', height: '100%', objectFit: 'cover' });
    img.onerror = () => { container.innerHTML = placeholderHTML('Image unavailable', 'Re-upload from dashboard'); };
    container.appendChild(img);
  }
}

function hexToHslTuple(hex) {
  if (!hex || !/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex)) return null;
  let c = hex.substring(1);
  if (c.length === 3) c = c.split('').map(ch => ch + ch).join('');
  const r = parseInt(c.slice(0, 2), 16) / 255;
  const g = parseInt(c.slice(2, 4), 16) / 255;
  const b = parseInt(c.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return `${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%`;
}

// ─── 1. THEME SWITCHER ──────────────────────────────────────────────────────

function initTheme() {
  const toggleBtn = document.getElementById('theme-toggle');
  const icon = document.getElementById('theme-icon');
  const adminDefault = cmsData['default_theme'] || 'auto';
  let savedTheme = localStorage.getItem('theme');
  if (!savedTheme || adminDefault === 'force-dark' || adminDefault === 'force-light') {
    if (adminDefault === 'light' || adminDefault === 'force-light') savedTheme = 'light';
    else savedTheme = 'dark';
  }
  document.documentElement.setAttribute('data-theme', savedTheme);
  if (icon) updateThemeIcon(savedTheme, icon);

  toggleBtn?.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('theme', next);
    if (icon) updateThemeIcon(next, icon);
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
  if (!header) return;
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

async function loadServices() {
  const container = document.getElementById('services-list');
  if (!container) return;

  try {
    const res = await fetch('/api/services', { cache: 'no-store' });
    if (!res.ok) throw new Error('API failed');
    const allServices = await res.json();
    servicesList = (allServices || []).filter(s => s.is_visible !== 0);
    container.innerHTML = '';

    if (servicesList.length === 0) {
      container.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:3rem;color:hsla(var(--text-color),0.5);">No services published yet.</div>`;
      return;
    }

    const tiltEnabled = (cmsData['card_tilt'] || 'on') !== 'off';

    servicesList.forEach((s, idx) => {
      const card = document.createElement('div');
      card.className = 'product-card reveal';
      card.style.animationDelay = `${idx * 80}ms`;

      const idxStr = String(idx + 1).padStart(2, '0');
      const coverUrl = s.media_path || '';
      const hoverUrl = s.hover_media_path || '';
      const clickAction = s.click_action || 'same';
      const showcaseUrl = (clickAction === 'lightbox' && s.showcase_media_path)
        ? s.showcase_media_path
        : (s.showcase_media_path || coverUrl);
      const showcaseIsVideo = s.showcase_media_type === 'video' || isVideoUrl(showcaseUrl);
      const exteriorIsVideo = isVideoUrl(coverUrl) && !hoverUrl;

      let mediaMarkup = '';
      if (!coverUrl) {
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
      } else if (exteriorIsVideo) {
        mediaMarkup = `
          <video src="${escapeHtml(coverUrl)}" autoplay loop muted playsinline
            class="product-card__img product-card__img--primary"></video>
          <div class="video-play-indicator">
            <svg width="20" height="20" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
          </div>`;
      } else {
        mediaMarkup = `<img src="${escapeHtml(coverUrl)}" alt="${escapeHtml(s.name)}"
          class="product-card__img product-card__img--primary" loading="lazy"
          onerror="this.parentElement.innerHTML='<div class=\\'media-placeholder\\' style=\\'min-height:100%;border:none;\\'><small>Media unavailable</small></div>'">`;
        if (hoverUrl && !isVideoUrl(hoverUrl)) {
          mediaMarkup += `<img src="${escapeHtml(hoverUrl)}" alt="${escapeHtml(s.name)}"
            class="product-card__img product-card__img--secondary" loading="lazy">`;
        }
      }

      // Show sleek video pill on exterior photo when clicking plays a video!
      const showVideoPill = (s.show_play_badge !== 0) && showcaseUrl && showcaseIsVideo && !exteriorIsVideo;
      const playPillHtml = showVideoPill
        ? `<div class="service-play-pill"><svg width="12" height="12" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg> Video</div>`
        : '';

      const customBadgeHtml = s.badge_text
        ? `<div class="service-custom-badge">${escapeHtml(s.badge_text)}</div>`
        : '';

      const btnLabel = s.button_text || (showVideoPill ? 'Watch Video' : 'View Showcase');

      card.innerHTML = `
        <div class="product-card__images">
          <div class="service-media-container">${mediaMarkup}</div>
          ${customBadgeHtml}
          ${playPillHtml}
          <div class="product-card__overlay">
            <button type="button" class="product-card__add-btn view-service-media-btn" data-id="${s.id}">${escapeHtml(btnLabel)}</button>
          </div>
        </div>
        <div class="product-card__content">
          <span class="product-card__tagline">№ ${idxStr}</span>
          <h3 class="product-card__name">${escapeHtml(s.name)}</h3>
          <p style="font-size:0.85rem;line-height:1.55;margin-top:0.5rem;color:hsla(var(--text-color),0.7);">
            ${escapeHtml(s.description)}
          </p>
        </div>`;

      container.appendChild(card);
      if (tiltEnabled) apply3DTilt(card);
      if (window.revealObserver) window.revealObserver.observe(card);

      card.addEventListener('click', () => handleServiceClick(s));
    });

  } catch (error) {
    console.error('Error loading services:', error);
    container.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:3rem;color:#c94c4c;">
      Failed to load services catalog. Please check that the server is running.</div>`;
  }
}

function handleServiceClick(service) {
  const action = service.click_action || 'same';

  if (action === 'whatsapp') {
    const waNum = (cmsData['contact_whatsapp'] || '+96170225515').replace(/[^\d+]/g, '');
    const msg = encodeURIComponent(`Hello Salon Gaby, I would like to inquire/book: ${service.name}`);
    window.open(`https://wa.me/${waNum}?text=${msg}`, '_blank');
    return;
  }

  if (action === 'scroll_contact') {
    const target = document.getElementById('reservation') || document.getElementById('contact');
    target?.scrollIntoView({ behavior: 'smooth' });
    return;
  }

  if (action === 'link' && service.custom_link) {
    window.open(service.custom_link, '_blank');
    return;
  }

  const targetUrl = (action === 'lightbox' && service.showcase_media_path)
    ? service.showcase_media_path
    : (service.showcase_media_path || service.media_path);

  if (!targetUrl) {
    showToast('No media uploaded for this service yet.');
    return;
  }

  const targetType = (service.showcase_media_path && action === 'lightbox')
    ? (service.showcase_media_type || (isVideoUrl(targetUrl) ? 'video' : 'image'))
    : (isVideoUrl(targetUrl) ? 'video' : 'image');

  openLightbox({
    type: targetType,
    url: targetUrl,
    title: service.name
  }, document.getElementById('lightbox-modal'), document.getElementById('lightbox-content'));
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

async function initGallery() {
  const container = document.getElementById('gallery-list');
  const modal = document.getElementById('lightbox-modal');
  const closeBtn = document.getElementById('lightbox-close');
  const content = document.getElementById('lightbox-content');
  if (!container) return;

  try {
    const res = await fetch('/api/gallery', { cache: 'no-store' });
    if (!res.ok) throw new Error('Failed to fetch gallery');
    const allGallery = await res.json();
    galleryDataList = (allGallery || []).filter(g => g.is_visible !== 0);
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

        const isVid = item.type === 'video' || isVideoUrl(item.url);
        const iconSvg = isVid
          ? `<svg width="24" height="24" fill="white" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>`
          : `<svg width="24" height="24" fill="none" stroke="white" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v6m3-3H7"/></svg>`;

        const thumbUrl = item.thumb || item.url;
        const mediaEl = isVideoUrl(thumbUrl)
          ? `<video src="${escapeHtml(thumbUrl)}" muted loop autoplay playsinline class="gallery-card__media"></video>`
          : `<img src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(item.title)}" class="gallery-card__media" loading="lazy"
               onerror="this.style.opacity='0.25'">`;

        card.innerHTML = `
          ${mediaEl}
          <div class="gallery-card__overlay">
            <div class="gallery-card__icon">${iconSvg}</div>
            <h4 class="gallery-card__title">${escapeHtml(item.title)}</h4>
            <span class="gallery-card__tag">${escapeHtml(item.tag || '')}</span>
          </div>`;

        card.addEventListener('click', () => openLightbox({
          ...item,
          type: isVid ? 'video' : 'image'
        }, modal, content));
        container.appendChild(card);
        if (window.revealObserver) window.revealObserver.observe(card);
      });
    }

  } catch (error) {
    console.error('Error loading gallery:', error);
    container.innerHTML = `<p style="grid-column:1/-1;text-align:center;color:#c94c4c;">Failed to load gallery.</p>`;
  }

  closeBtn?.addEventListener('click', () => closeLightbox(modal, content));
  modal?.addEventListener('click', (e) => { if (e.target === modal) closeLightbox(modal, content); });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal?.classList.contains('active')) closeLightbox(modal, content);
  });
}

function openLightbox(item, modal, content) {
  if (!modal || !content) return;
  content.innerHTML = '';
  const isVid = item.type === 'video' || isVideoUrl(item.url);
  if (isVid) {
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
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `
    <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
      <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
    </svg>
    <span>${escapeHtml(message)}</span>`;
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
  const target = parseInt(el.dataset.target, 10) || 0;
  const duration = 1800;
  const startTime = performance.now();

  function update(now) {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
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
    const res = await fetch('/api/content', { cache: 'no-store' });
    if (!res.ok) throw new Error('CMS API failed');
    const content = await res.json();
    cmsData = content || {};

    // Allow rich text formatting (breaks & <em> tags) on display headlines, safe escape elsewhere
    const setHtml = (id, key) => {
      const el = document.getElementById(id);
      if (el && content[key] !== undefined && content[key] !== null && content[key] !== '') {
        el.innerHTML = String(content[key]).replace(/\n/g, '<br>');
      }
    };
    const setPlain = (id, key) => {
      const el = document.getElementById(id);
      if (el && content[key] !== undefined && content[key] !== null) {
        el.textContent = String(content[key]);
      }
    };

    // ── Meta & Navigation ──
    if (content['site_page_title']) document.title = content['site_page_title'];
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && content['site_meta_desc']) metaDesc.setAttribute('content', content['site_meta_desc']);

    setHtml('cms-logo', 'logo_text');
    setPlain('cms-nav-about', 'nav_link_about');
    setPlain('cms-nav-services', 'nav_link_services');
    setPlain('cms-nav-hours', 'nav_link_hours');
    setPlain('cms-nav-contact', 'nav_link_contact');
    setPlain('cms-nav-book', 'nav_link_book');
    setPlain('cms-nav-dashboard', 'nav_link_dashboard');

    // ── Hero ──
    setPlain('cms-hero-eyebrow', 'hero_eyebrow');
    setHtml('cms-hero-title', 'hero_title');
    setHtml('cms-hero-desc', 'hero_desc');
    setPlain('cms-hero-btn1', 'hero_btn1');
    setPlain('cms-hero-btn2', 'hero_btn2');
    setPlain('cms-hero-caption-left', 'hero_caption_left');
    setPlain('cms-hero-caption-right', 'hero_caption_right');

    // Hero background
    const heroBg = document.getElementById('hero-bg');
    if (heroBg) {
      if (content['hero_image_url']) {
        const url = content['hero_image_url'];
        if (isVideoUrl(url)) {
          heroBg.innerHTML = `<video src="${escapeHtml(url)}" autoplay loop muted playsinline
            style="width:100%;height:100%;object-fit:cover;object-position:center top;"></video>`;
        } else {
          heroBg.innerHTML = `<img src="${escapeHtml(url)}" alt="Salon Gaby"
            style="width:100%;height:100%;object-fit:cover;object-position:center top;">`;
        }
      } else {
        heroBg.style.background = `
          radial-gradient(ellipse at 60% 40%, hsla(43,40%,18%,0.6) 0%, transparent 65%),
          linear-gradient(145deg, hsl(24,10%,8%) 0%, hsl(24,10%,14%) 100%)`;
      }
    }

    // Hero floating card
    const heroFrame = document.getElementById('hero-frame');
    if (heroFrame) {
      if (content['hero_feature_url']) {
        const url = content['hero_feature_url'];
        if (isVideoUrl(url)) {
          heroFrame.innerHTML = `<video src="${escapeHtml(url)}" autoplay loop muted playsinline
            style="width:100%;height:100%;object-fit:cover;"></video>`;
        } else {
          heroFrame.innerHTML = `<img src="${escapeHtml(url)}" alt="Salon Gaby"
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

    // ── Intro / About ──
    setPlain('cms-intro-eyebrow', 'intro_eyebrow');
    setHtml('cms-intro-title', 'intro_title');
    setHtml('cms-intro-desc1', 'intro_desc1');
    setHtml('cms-intro-desc2', 'intro_desc2');
    setPlain('cms-intro-bridal-badge', 'intro_bridal_badge');
    setPlain('cms-intro-certificates-badge', 'intro_certificates_badge');

    renderMediaElement('intro-bridal-placeholder', content['intro_bridal_photo'], 'Bridal Showcase');
    renderMediaElement('intro-certificates-placeholder', content['intro_certificates_photo'], 'Expert Certificates');

    // Wire click-to-lightbox on Intro Cards (supports separate click video/photo!)
    const bridalCard = document.getElementById('intro-bridal-card');
    if (bridalCard) {
      bridalCard.onclick = () => {
        const clickUrl = content['intro_bridal_click_media'] || content['intro_bridal_photo'];
        if (!clickUrl) { showToast('No media uploaded yet.'); return; }
        openLightbox({
          type: isVideoUrl(clickUrl) ? 'video' : 'image',
          url: clickUrl,
          title: content['intro_bridal_badge'] || 'Bridal Showcase'
        }, document.getElementById('lightbox-modal'), document.getElementById('lightbox-content'));
      };
    }
    const certCard = document.getElementById('intro-certificates-card');
    if (certCard) {
      certCard.onclick = () => {
        const clickUrl = content['intro_certificates_click_media'] || content['intro_certificates_photo'];
        if (!clickUrl) { showToast('No media uploaded yet.'); return; }
        openLightbox({
          type: isVideoUrl(clickUrl) ? 'video' : 'image',
          url: clickUrl,
          title: content['intro_certificates_badge'] || 'Expert Certificates'
        }, document.getElementById('lightbox-modal'), document.getElementById('lightbox-content'));
      };
    }

    // ── Services Header ──
    setPlain('cms-services-eyebrow', 'services_eyebrow');
    setHtml('cms-services-title', 'services_title');
    setHtml('cms-services-desc', 'services_desc');

    // ── Hours ──
    setPlain('cms-hours-eyebrow', 'hours_eyebrow');
    setHtml('cms-hours-title', 'hours_title');
    setHtml('cms-hours-desc', 'hours_desc');
    setPlain('cms-hours-summer-eyebrow', 'hours_summer_eyebrow');
    setPlain('cms-hours-summer-icon', 'hours_summer_icon');
    const sumHeader = document.getElementById('cms-hours-summer-header');
    if (sumHeader && content['hours_summer_bg']) sumHeader.setAttribute('data-bg', content['hours_summer_bg']);
    setHtml('cms-hours-summer-title', 'hours_summer_title');
    setHtml('cms-hours-summer-line1', 'hours_summer_line1');
    setHtml('cms-hours-summer-line2', 'hours_summer_line2');
    setHtml('cms-hours-summer-line3', 'hours_summer_line3');

    setPlain('cms-hours-winter-eyebrow', 'hours_winter_eyebrow');
    setPlain('cms-hours-winter-icon', 'hours_winter_icon');
    const winHeader = document.getElementById('cms-hours-winter-header');
    if (winHeader && content['hours_winter_bg']) winHeader.setAttribute('data-bg', content['hours_winter_bg']);
    setHtml('cms-hours-winter-title', 'hours_winter_title');
    setHtml('cms-hours-winter-line1', 'hours_winter_line1');
    setHtml('cms-hours-winter-line2', 'hours_winter_line2');
    setHtml('cms-hours-winter-line3', 'hours_winter_line3');

    // ── Contact & Address ──
    setPlain('cms-contact-eyebrow', 'contact_eyebrow');
    setHtml('cms-contact-section-title', 'contact_section_title');
    setHtml('cms-contact-section-desc', 'contact_section_desc');
    setHtml('cms-address-title', 'address_title');
    setPlain('cms-address-label1', 'address_label1');
    setHtml('cms-address-line1', 'address_line1');
    setPlain('cms-address-label2', 'address_label2');
    setHtml('cms-address-line2', 'address_line2');
    setPlain('cms-address-label3', 'address_label3');
    setHtml('cms-address-line3', 'address_line3');
    setPlain('cms-address-map-btn', 'address_map_btn');
    const mapLink = document.getElementById('cms-address-map-link');
    if (mapLink && content['address_map_link']) mapLink.href = content['address_map_link'];

    setHtml('cms-contact-title', 'contact_title');
    setPlain('cms-contact-label-phone', 'contact_label_phone');
    setHtml('cms-contact-phone', 'contact_phone');
    setPlain('cms-contact-label-whatsapp', 'contact_label_whatsapp');
    setPlain('cms-contact-label-email', 'contact_label_email');
    setPlain('cms-credentials-label-instagram', 'credentials_label_instagram');
    setPlain('cms-credentials-label-facebook', 'credentials_label_facebook');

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

    const instaVal = (content['credentials_instagram'] || '').trim();
    const instaRow = document.getElementById('cms-instagram-row');
    if (instaVal) {
      if (instaRow) instaRow.style.display = '';
      const instaEl = document.getElementById('cms-credentials-instagram');
      const instaLink = document.getElementById('cms-credentials-instagram-link');
      if (instaEl) instaEl.textContent = instaVal;
      if (instaLink) instaLink.href = `https://instagram.com/${instaVal.replace(/^@/, '')}`;
    } else if (content['credentials_instagram'] !== undefined && instaRow) {
      instaRow.style.display = 'none';
    }

    const fbVal = (content['credentials_facebook'] || '').trim();
    const fbRow = document.getElementById('cms-facebook-row');
    if (fbVal) {
      if (fbRow) fbRow.style.display = '';
      const fbEl = document.getElementById('cms-credentials-facebook');
      const fbLink = document.getElementById('cms-credentials-facebook-link');
      if (fbEl) fbEl.textContent = fbVal;
      if (fbLink) fbLink.href = `https://facebook.com/${encodeURIComponent(fbVal)}`;
    } else if (content['credentials_facebook'] !== undefined && fbRow) {
      fbRow.style.display = 'none';
    }

    // Render additional dynamic social credentials
    const extraSocialsEl = document.getElementById('cms-extra-socials');
    if (extraSocialsEl) {
      extraSocialsEl.innerHTML = '';
      let socials = [];
      try {
        socials = JSON.parse(content['extra_socials'] || '[]');
      } catch { socials = []; }
      if (Array.isArray(socials)) {
        socials.forEach((item, idx) => {
          const label = (item.label || '').trim();
          const value = (item.value || '').trim();
          const url = (item.url || '').trim();
          if (!label && !value) return;

          const row = document.createElement('div');
          row.className = 'contact-detail-item';
          // If both Instagram and Facebook were hidden, give the first extra social the top divider spacing
          if (!instaVal && !fbVal && idx === 0) {
            row.style.cssText = 'border-top: 1px dashed hsla(var(--border-color), 0.5); padding-top: 1.5rem; margin-top: 0.75rem;';
          }
          const span = document.createElement('span');
          span.textContent = label || 'Social';
          row.appendChild(span);

          if (url) {
            const a = document.createElement('a');
            a.href = /^https?:\/\//i.test(url) ? url : `https://${url}`;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            const strong = document.createElement('strong');
            strong.textContent = value || url;
            a.appendChild(strong);
            row.appendChild(a);
          } else {
            const strong = document.createElement('strong');
            strong.textContent = value;
            row.appendChild(strong);
          }
          extraSocialsEl.appendChild(row);
        });
      }
    }

    // ── Reservation CTA ──
    const s1 = document.getElementById('cms-res-stat1-num');
    if (s1 && content['res_stat1_num'] !== undefined && content['res_stat1_num'] !== '') s1.dataset.target = content['res_stat1_num'];
    setPlain('cms-res-stat1-suffix', 'res_stat1_suffix');
    setPlain('cms-res-stat1-label', 'res_stat1_label');

    const s2 = document.getElementById('cms-res-stat2-num');
    if (s2 && content['res_stat2_num'] !== undefined && content['res_stat2_num'] !== '') s2.dataset.target = content['res_stat2_num'];
    setPlain('cms-res-stat2-suffix', 'res_stat2_suffix');
    setPlain('cms-res-stat2-label', 'res_stat2_label');

    const s3 = document.getElementById('cms-res-stat3-num');
    if (s3 && content['res_stat3_num'] !== undefined && content['res_stat3_num'] !== '') s3.dataset.target = content['res_stat3_num'];
    setPlain('cms-res-stat3-suffix', 'res_stat3_suffix');
    setPlain('cms-res-stat3-label', 'res_stat3_label');

    setPlain('cms-res-eyebrow', 'res_eyebrow');
    setHtml('cms-res-title', 'res_title');
    setHtml('cms-res-desc', 'res_desc');
    setPlain('cms-res-btn-whatsapp', 'res_btn_whatsapp');
    setPlain('cms-res-btn-phone', 'res_btn_phone');

    const resWa = document.getElementById('cms-reservation-whatsapp');
    if (resWa && whatsappNum) {
      resWa.href = `https://wa.me/${whatsappNum.replace(/[^\d+]/g, '')}`;
    }
    const resPhone = document.getElementById('cms-reservation-phone');
    if (resPhone && content['contact_phone']) {
      resPhone.href = `tel:${content['contact_phone'].replace(/[^\d+]/g, '')}`;
    }

    // ── Gallery Header ──
    setPlain('cms-gallery-eyebrow', 'gallery_eyebrow');
    setHtml('cms-gallery-title', 'gallery_title');
    setHtml('cms-gallery-desc', 'gallery_desc');

    // ── Footer ──
    setHtml('cms-footer-logo', 'logo_text');
    setHtml('cms-footer-desc', 'footer_desc');
    setPlain('cms-footer-col1-title', 'footer_col1_title');
    setPlain('cms-footer-link-about', 'nav_link_about');
    setPlain('cms-footer-link-services', 'nav_link_services');
    setPlain('cms-footer-link-hours', 'nav_link_hours');
    setPlain('cms-footer-col2-title', 'footer_col2_title');
    setPlain('cms-footer-address', 'footer_address');
    setPlain('cms-footer-phone', 'footer_phone');
    setPlain('cms-footer-email', 'footer_email');
    setPlain('cms-footer-copyright', 'footer_copyright');
    setPlain('cms-footer-partner-badge', 'footer_partner_badge');

    // ── Section Visibility Toggles ──
    const sectionMap = {
      about: 'show_section_about',
      services: 'show_section_services',
      hours: 'show_section_hours',
      contact: 'show_section_contact',
      reservation: 'show_section_reservation',
      gallery: 'show_section_gallery'
    };
    Object.entries(sectionMap).forEach(([id, key]) => {
      const sec = document.getElementById(id);
      if (sec && content[key] === '0') sec.style.display = 'none';
      else if (sec) sec.style.display = '';
    });

    // ── Design, Layout & Accent Choices ──
    if (content['accent_color']) {
      const hsl = hexToHslTuple(content['accent_color']);
      if (hsl) document.documentElement.style.setProperty('--primary-color', hsl);
    }
    if (content['services_columns']) {
      const cols = parseInt(content['services_columns'], 10);
      if ([2, 3, 4].includes(cols)) {
        document.documentElement.style.setProperty('--services-columns', `repeat(${cols}, minmax(0, 1fr))`);
      }
    }
    if (content['services_aspect']) {
      document.documentElement.style.setProperty('--services-aspect', content['services_aspect']);
    }
    if (content['services_fit']) {
      document.documentElement.style.setProperty('--services-fit', content['services_fit']);
    }
    if (content['card_radius']) {
      document.documentElement.style.setProperty('--card-radius', content['card_radius']);
    }

    // ── Site Fonts ──
    applySiteFonts(content['site_font'] || 'default', content['heading_font'] || 'inherit');

  } catch (error) {
    console.error('Error loading CMS content:', error);
  }
}

// ─── 10. SITE FONT APPLICATION ─────────────────────────────────────────────

function applySiteFonts(bodyFontKey, headingFontKey) {
  const resolve = window.resolveFontEntry;
  const loadG = window.loadGoogleFontEntry;
  if (!resolve || !loadG) return;

  const bodyFont = resolve(bodyFontKey || 'default');
  if (bodyFont.key === 'default') {
    document.documentElement.style.setProperty('--site-font-family', "'Inter', sans-serif");
  } else {
    loadG(bodyFont);
    document.documentElement.style.setProperty('--site-font-family', bodyFont.stack);
  }

  if (!headingFontKey || headingFontKey === 'inherit') {
    if (bodyFont.key === 'default') {
      document.documentElement.style.setProperty('--heading-font-family', "'Bodoni Moda', serif");
      document.documentElement.style.setProperty('--accent-font-family', "'Cormorant Garamond', serif");
    } else {
      document.documentElement.style.setProperty('--heading-font-family', bodyFont.stack);
      document.documentElement.style.setProperty('--accent-font-family', bodyFont.stack);
    }
  } else if (headingFontKey === 'default') {
    document.documentElement.style.setProperty('--heading-font-family', "'Bodoni Moda', serif");
    document.documentElement.style.setProperty('--accent-font-family', "'Cormorant Garamond', serif");
  } else {
    const headFont = resolve(headingFontKey);
    loadG(headFont);
    document.documentElement.style.setProperty('--heading-font-family', headFont.stack);
    document.documentElement.style.setProperty('--accent-font-family', headFont.stack);
  }
}
