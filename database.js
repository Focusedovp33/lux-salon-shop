require('dotenv').config();
const path = require('path');
const fs = require('fs');

let db;
const isTiDB = !!process.env.TIDB_HOST;

let schemaReadyResolve;
let schemaReadyReject;
const readyPromise = new Promise((resolve, reject) => {
  schemaReadyResolve = resolve;
  schemaReadyReject = reject;
});

function attachHelpers(targetDb) {
  targetDb.isTiDB = isTiDB;
  targetDb.ready = readyPromise;
  targetDb.qAll = (q, p = []) => new Promise((res, rej) => targetDb.all(q, p, (e, r) => e ? rej(e) : res(r)));
  targetDb.qRun = (q, p = []) => new Promise((res, rej) => targetDb.run(q, p, function (e) { e ? rej(e) : res({ id: this.lastID, changes: this.changes }); }));
  targetDb.qGet = (q, p = []) => new Promise((res, rej) => targetDb.get(q, p, (e, r) => e ? rej(e) : res(r)));
}

if (isTiDB) {
  const mysql = require('mysql2');
  db = mysql.createPool({
    host: process.env.TIDB_HOST,
    port: process.env.TIDB_PORT || 4000,
    user: process.env.TIDB_USER,
    password: process.env.TIDB_PASSWORD,
    database: process.env.TIDB_DATABASE || 'test',
    ssl: {
      minVersion: 'TLSv1.2',
      rejectUnauthorized: true
    },
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000
  });

  db.on('error', (err) => {
    console.error('TiDB Pool Connection Error:', err.message);
  });

  console.log('Connected to the cloud TiDB database pool.');

  db.all = (query, params, callback) => {
    db.query(query, params, (err, results) => {
      callback(err, results);
    });
  };

  db.run = function (query, params, callback) {
    db.query(query, params, function (err, results) {
      const context = { lastID: results?.insertId, changes: results?.affectedRows };
      if (callback) callback.call(context, err);
    });
  };

  db.get = (query, params, callback) => {
    db.query(query, params, (err, results) => {
      callback(err, results ? results[0] : null);
    });
  };

  attachHelpers(db);
  initializeSchema();

} else {
  const sqlite3 = require('sqlite3').verbose();
  const dbPath = path.join(__dirname, 'shop.db');
  db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
      console.error('Database connection error:', err.message);
      schemaReadyReject(err);
    } else {
      console.log('Connected to local SQLite database.');
      db.serialize(() => {
        db.run('PRAGMA journal_mode=WAL', [], (e) => {
          if (e) console.error('WAL pragma error:', e.message);
          else console.log('SQLite WAL mode enabled.');
        });
        db.run('PRAGMA busy_timeout=5000', [], () => {});
        db.run('PRAGMA synchronous=NORMAL', [], () => {});
        db.run('PRAGMA cache_size=-64000', [], () => {});
        initializeSchema();
      });
    }
  });
  attachHelpers(db);
}

async function ensureColumn(table, column, definition) {
  try {
    if (isTiDB) {
      const rows = await db.qAll(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
        [table, column]
      );
      if (!rows || rows.length === 0) {
        await db.qRun(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
        console.log(`Added column ${table}.${column}`);
      }
    } else {
      const cols = await db.qAll(`PRAGMA table_info(${table})`);
      if (!cols.some(c => c.name === column)) {
        await db.qRun(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
        console.log(`Added column ${table}.${column}`);
      }
    }
  } catch (err) {
    console.error(`ensureColumn error (${table}.${column}):`, err.message);
  }
}

async function initializeSchema() {
  try {
    await db.qRun('DROP TABLE IF EXISTS order_items');
    await db.qRun('DROP TABLE IF EXISTS orders');
    await db.qRun('DROP TABLE IF EXISTS products');

    await db.qRun(`CREATE TABLE IF NOT EXISTS site_content (
      content_key VARCHAR(255) PRIMARY KEY,
      content_value TEXT
    )`);

    // Ensure site_content.content_value is LONGTEXT on TiDB so large values never truncate
    if (isTiDB) {
      try {
        await db.qRun(`ALTER TABLE site_content MODIFY COLUMN content_value LONGTEXT`);
      } catch (e) { /* ignore if already LONGTEXT */ }
    }

    await db.qRun(isTiDB
      ? `CREATE TABLE IF NOT EXISTS gallery_media (
          id INT AUTO_INCREMENT PRIMARY KEY,
          type VARCHAR(50) NOT NULL,
          title VARCHAR(255) NOT NULL,
          tag VARCHAR(100),
          url TEXT NOT NULL,
          thumb TEXT NOT NULL,
          order_index INT DEFAULT 0,
          is_visible INT DEFAULT 1
        )`
      : `CREATE TABLE IF NOT EXISTS gallery_media (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          type TEXT NOT NULL,
          title TEXT NOT NULL,
          tag TEXT,
          url TEXT NOT NULL,
          thumb TEXT NOT NULL,
          order_index INTEGER DEFAULT 0,
          is_visible INTEGER DEFAULT 1
        )`);

    await db.qRun(isTiDB
      ? `CREATE TABLE IF NOT EXISTS services (
          id INT AUTO_INCREMENT PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          description TEXT NOT NULL,
          media_path TEXT NOT NULL,
          media_type VARCHAR(50) DEFAULT 'image',
          order_index INT DEFAULT 0
        )`
      : `CREATE TABLE IF NOT EXISTS services (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          description TEXT NOT NULL,
          media_path TEXT NOT NULL,
          media_type TEXT DEFAULT 'image',
          order_index INTEGER DEFAULT 0
        )`);

    // Persistent DB media storage (survives Render ephemeral disk wipes/restarts)
    await db.qRun(isTiDB
      ? `CREATE TABLE IF NOT EXISTS media_files (
          filename VARCHAR(255) PRIMARY KEY,
          mime_type VARCHAR(120) NOT NULL,
          size_bytes INT NOT NULL,
          total_chunks INT NOT NULL DEFAULT 1,
          created_at BIGINT NOT NULL
        )`
      : `CREATE TABLE IF NOT EXISTS media_files (
          filename TEXT PRIMARY KEY,
          mime_type TEXT NOT NULL,
          size_bytes INTEGER NOT NULL,
          total_chunks INTEGER NOT NULL DEFAULT 1,
          created_at INTEGER NOT NULL
        )`);

    await db.qRun(isTiDB
      ? `CREATE TABLE IF NOT EXISTS media_chunks (
          filename VARCHAR(255) NOT NULL,
          chunk_index INT NOT NULL,
          data LONGBLOB NOT NULL,
          PRIMARY KEY (filename, chunk_index)
        )`
      : `CREATE TABLE IF NOT EXISTS media_chunks (
          filename TEXT NOT NULL,
          chunk_index INTEGER NOT NULL,
          data BLOB NOT NULL,
          PRIMARY KEY (filename, chunk_index)
        )`);

    // Migrate existing services & gallery_media tables with rich customization columns
    await ensureColumn('services', 'hover_media_path', "TEXT");
    await ensureColumn('services', 'showcase_media_path', "TEXT");
    await ensureColumn('services', 'showcase_media_type', isTiDB ? "VARCHAR(50) DEFAULT 'image'" : "TEXT DEFAULT 'image'");
    await ensureColumn('services', 'click_action', isTiDB ? "VARCHAR(50) DEFAULT 'same'" : "TEXT DEFAULT 'same'");
    await ensureColumn('services', 'custom_link', "TEXT");
    await ensureColumn('services', 'button_text', isTiDB ? "VARCHAR(120) DEFAULT 'View Showcase'" : "TEXT DEFAULT 'View Showcase'");
    await ensureColumn('services', 'badge_text', isTiDB ? "VARCHAR(120) DEFAULT ''" : "TEXT DEFAULT ''");
    await ensureColumn('services', 'show_play_badge', isTiDB ? "INT DEFAULT 1" : "INTEGER DEFAULT 1");
    await ensureColumn('services', 'is_visible', isTiDB ? "INT DEFAULT 1" : "INTEGER DEFAULT 1");

    await ensureColumn('gallery_media', 'order_index', isTiDB ? "INT DEFAULT 0" : "INTEGER DEFAULT 0");
    await ensureColumn('gallery_media', 'is_visible', isTiDB ? "INT DEFAULT 1" : "INTEGER DEFAULT 1");

    await migrateTextContent();
    await seedSiteContent();
    await seedGalleryMedia();
    await seedServices();
    await cleanOrphanedAndHardcodedMedia();

    schemaReadyResolve();
  } catch (err) {
    console.error('Database schema initialization error:', err.message);
    schemaReadyReject(err);
  }
}

async function migrateTextContent() {
  try {
    await db.qRun(`UPDATE site_content SET content_value = REPLACE(content_value, '\u2014', ', ') WHERE content_key = 'intro_desc2' AND content_value LIKE '%\u2014%'`);
    await db.qRun(`UPDATE site_content SET content_value = 'SALON GABY' WHERE content_key = 'logo_text' AND content_value = 'ATELIER GABY'`);
    await db.qRun(`UPDATE site_content SET content_value = REPLACE(content_value, 'Atelier care', 'Salon care') WHERE content_key = 'hero_title' AND content_value LIKE '%Atelier care%'`);
  } catch (err) {
    console.error('Migration error:', err.message);
  }
}

const MIME_BY_EXT_DB = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif',
  '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.m4v': 'video/mp4',
  '.webm': 'video/webm', '.ogg': 'video/ogg', '.mov': 'video/quicktime'
};

async function isMediaUrlAlive(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed.startsWith('/uploads/')) return false;

  const filename = path.basename(trimmed);
  if (!filename) return false;

  const inDb = await db.qGet('SELECT filename FROM media_files WHERE filename = ?', [filename]);
  if (inDb) return true;

  // If present on local disk but not yet in DB, migrate it into DB so it persists
  const diskPath = path.join(__dirname, 'public', 'uploads', filename);
  if (fs.existsSync(diskPath)) {
    try {
      const buf = await fs.promises.readFile(diskPath);
      const ext = path.extname(filename).toLowerCase();
      const mime = MIME_BY_EXT_DB[ext] || 'application/octet-stream';
      const CHUNK = 768 * 1024;
      const totalChunks = Math.max(1, Math.ceil(buf.length / CHUNK));
      await db.qRun('INSERT INTO media_files (filename, mime_type, size_bytes, total_chunks, created_at) VALUES (?, ?, ?, ?, ?)',
        [filename, mime, buf.length, totalChunks, Date.now()]);
      for (let i = 0; i < totalChunks; i++) {
        await db.qRun('INSERT INTO media_chunks (filename, chunk_index, data) VALUES (?, ?, ?)',
          [filename, i, buf.subarray(i * CHUNK, Math.min((i + 1) * CHUNK, buf.length))]);
      }
      console.log(`Migrated disk file into DB: ${filename}`);
      return true;
    } catch (e) {
      console.error(`Failed to migrate disk file ${filename}:`, e.message);
    }
  }
  return false;
}

async function cleanOrphanedAndHardcodedMedia() {
  try {
    // 1. Clean site_content image/video slots if broken or external hardcoded
    const mediaKeys = [
      'hero_image_url', 'hero_feature_url',
      'intro_bridal_photo', 'intro_bridal_click_media',
      'intro_certificates_photo', 'intro_certificates_click_media'
    ];
    for (const key of mediaKeys) {
      const row = await db.qGet('SELECT content_value FROM site_content WHERE content_key = ?', [key]);
      if (row && row.content_value) {
        const alive = await isMediaUrlAlive(row.content_value);
        if (!alive) {
          await db.qRun('UPDATE site_content SET content_value = ? WHERE content_key = ?', ['', key]);
          console.log(`Cleared stale/hardcoded media in site_content.${key}`);
        }
      }
    }

    // 2. Clean services media columns if broken or external hardcoded
    const services = await db.qAll('SELECT id, media_path, hover_media_path, showcase_media_path FROM services');
    for (const s of (services || [])) {
      if (s.media_path && !(await isMediaUrlAlive(s.media_path))) {
        await db.qRun('UPDATE services SET media_path = ? WHERE id = ?', ['', s.id]);
        console.log(`Cleared stale/hardcoded service #${s.id} media_path`);
      }
      if (s.hover_media_path && !(await isMediaUrlAlive(s.hover_media_path))) {
        await db.qRun('UPDATE services SET hover_media_path = ? WHERE id = ?', ['', s.id]);
      }
      if (s.showcase_media_path && !(await isMediaUrlAlive(s.showcase_media_path))) {
        await db.qRun('UPDATE services SET showcase_media_path = ? WHERE id = ?', ['', s.id]);
      }
    }

    // 3. Clean gallery_media rows if broken or external hardcoded
    const gallery = await db.qAll('SELECT id, url, thumb FROM gallery_media');
    for (const g of (gallery || [])) {
      const urlAlive = await isMediaUrlAlive(g.url);
      if (!urlAlive) {
        await db.qRun('DELETE FROM gallery_media WHERE id = ?', [g.id]);
        console.log(`Removed stale/hardcoded gallery item #${g.id}`);
      } else if (g.thumb && !(await isMediaUrlAlive(g.thumb))) {
        await db.qRun('UPDATE gallery_media SET thumb = ? WHERE id = ?', [g.url, g.id]);
      }
    }
  } catch (err) {
    console.error('cleanOrphanedAndHardcodedMedia error:', err.message);
  }
}

async function seedSiteContent() {
  // IMPORTANT: Use INSERT IGNORE / INSERT OR IGNORE — never overwrite existing admin changes.
  const defaultContent = [
    // Page Meta & Navigation
    ['site_page_title', 'SALON GABY — Salon Gaby Website'],
    ['site_meta_desc', 'Where Experience Meets Passion. Editorial hair services, bridal styling, and classic cuts by Gaby Abou Khalil in Beirut.'],
    ['logo_text', 'SALON GABY'],
    ['nav_link_about', 'Why Clients Trust Us'],
    ['nav_link_services', 'Services'],
    ['nav_link_hours', 'Hours'],
    ['nav_link_contact', 'Contact'],
    ['nav_link_book', 'Book'],
    ['nav_link_dashboard', 'Dashboard'],

    // Hero
    ['hero_eyebrow', 'I · Salon · Sin El Fil · Beirut'],
    ['hero_title', 'Salon care,\nquietly\nrefined.'],
    ['hero_desc', 'Where Experience Meets Passion. Professional styling and haircare services designed by Gaby Abou Khalil, tailored to bring salon-grade discipline and natural glass shine to your hair.'],
    ['hero_btn1', 'Explore Services'],
    ['hero_btn2', 'The Story'],
    ['hero_image_url', ''],
    ['hero_feature_url', ''],
    ['hero_caption_left', 'GABY'],
    ['hero_caption_right', 'ABOU KHALIL'],

    // Intro / About
    ['intro_eyebrow', 'II · Where Experience Meets Passion'],
    ['intro_title', 'Why Clients Trust Us'],
    ['intro_desc1', 'With over 30 years in the beauty industry, Gaby has built a reputation for delivering exceptional results with care, creativity, and professionalism. Through years of dedication, continuous education, and working with a wide range of clients, they have grown from a passionate stylist to an advanced hairstylist, earning recognition for their expertise and commitment to excellence.'],
    ['intro_desc2', 'Every client is welcomed with personalized service, the latest techniques, and the confidence that comes from years of experience, because great hair starts with someone you can trust.'],
    ['intro_bridal_badge', 'Bridal Showcase'],
    ['intro_bridal_photo', ''],
    ['intro_bridal_click_media', ''],
    ['intro_certificates_badge', 'Expert Certificates'],
    ['intro_certificates_photo', ''],
    ['intro_certificates_click_media', ''],

    // Services Section Header
    ['services_eyebrow', 'III · Services Menu'],
    ['services_title', 'The Salon Services'],
    ['services_desc', 'Carefully curated services matching our philosophy. Select any card to experience the media insert.'],

    // Hours Section
    ['hours_eyebrow', 'IV · Hours'],
    ['hours_title', 'Salon Availability'],
    ['hours_desc', 'Book your reservation according to our schedule.'],
    ['hours_summer_eyebrow', 'Current Season'],
    ['hours_summer_bg', 'SUM'],
    ['hours_summer_icon', '☀'],
    ['hours_summer_title', 'Summer schedule'],
    ['hours_summer_line1', 'Mon-sat 8:00am - 7:00pm'],
    ['hours_summer_line2', 'Sunday 8:00am - 12:00pm'],
    ['hours_summer_line3', 'Wednesday Closed'],
    ['hours_winter_eyebrow', 'Off Season'],
    ['hours_winter_bg', 'WIN'],
    ['hours_winter_icon', '❄'],
    ['hours_winter_title', 'Winter Schedule'],
    ['hours_winter_line1', 'Mon-Sat 8:00am - 7:00pm'],
    ['hours_winter_line2', 'Hours may differ due to occasions'],
    ['hours_winter_line3', 'Sunday Closed'],

    // Contact & Location
    ['contact_eyebrow', 'V · Reservation & Location'],
    ['contact_section_title', 'Connect with the Salon'],
    ['contact_section_desc', 'Visit Gaby Abou Khalil salon in Beirut. Call or message us on WhatsApp to book an appointment.'],
    ['address_title', 'Address'],
    ['address_label1', 'Street Details'],
    ['address_line1', 'Sayde Church Street'],
    ['address_label2', 'Landmarks'],
    ['address_line2', 'Facing Hypco Station'],
    ['address_label3', 'Region'],
    ['address_line3', 'Sin El Fil, Beirut, Lebanon'],
    ['address_map_btn', 'Get Directions on Google Maps'],
    ['address_map_link', 'https://www.google.com/maps/search/?api=1&query=Sayde+Church+Street+Sin+El+Fil+Beirut+Lebanon'],
    ['credentials_title', 'Credentials'],
    ['credentials_label_instagram', 'Instagram'],
    ['credentials_instagram', 'gaby_aboukhalil'],
    ['credentials_label_facebook', 'Facebook'],
    ['credentials_facebook', 'Gaby Abou Khalil'],
    ['extra_socials', '[]'],
    ['contact_title', 'Contact info: for reservation'],
    ['contact_label_phone', 'Salon Phone'],
    ['contact_phone', '+961 1 489 887'],
    ['contact_label_whatsapp', 'WhatsApp Reservation'],
    ['contact_whatsapp', '+961 70 225 515'],
    ['contact_label_email', 'Email'],
    ['contact_email', 'gabyabouk73@gmail.com'],

    // Reservation CTA Section
    ['res_stat1_num', '30'],
    ['res_stat1_suffix', '+'],
    ['res_stat1_label', 'Years of Excellence'],
    ['res_stat2_num', '11'],
    ['res_stat2_suffix', ''],
    ['res_stat2_label', 'Signature Services'],
    ['res_stat3_num', '100'],
    ['res_stat3_suffix', '%'],
    ['res_stat3_label', 'Dedicated to You'],
    ['res_eyebrow', 'VI · Book an Appointment'],
    ['res_title', 'Reserve your\n<em>moment</em> at\nSalon Gaby.'],
    ['res_desc', 'Call or WhatsApp to book your personal appointment. Experience the art of precision styling in the heart of Beirut.'],
    ['res_btn_whatsapp', 'WhatsApp Us'],
    ['res_btn_phone', 'Call the Salon'],

    // Gallery Section
    ['gallery_eyebrow', 'VII · Visuals'],
    ['gallery_title', 'From the Chair'],
    ['gallery_desc', 'Explore recent bridal cuts, styling workflows, and editorial designs. Select any image or video to watch and experience it instantly.'],

    // Footer
    ['footer_desc', 'Curated cosmetic formulations and tools designed by Gaby Abou Khalil, Beirut partner salon.'],
    ['footer_col1_title', 'Explore'],
    ['footer_col2_title', 'Salon Contact'],
    ['footer_address', 'Sayde Church Street, Sin El Fil'],
    ['footer_phone', 'WhatsApp: +961 70 225 515'],
    ['footer_email', 'Email: gabyabouk73@gmail.com'],
    ['footer_copyright', 'Salon Gaby. All Rights Reserved.'],
    ['footer_partner_badge', "L'Oréal Professionnel Partner Salon"],

    // Typography & Design Choices
    ['site_font', 'default'],
    ['heading_font', 'inherit'],
    ['accent_color', '#d4af37'],
    ['default_theme', 'auto'],
    ['services_columns', '3'],
    ['services_aspect', '1/1'],
    ['services_fit', 'cover'],
    ['card_tilt', 'on'],
    ['card_radius', '4px'],
    ['show_section_about', '1'],
    ['show_section_services', '1'],
    ['show_section_hours', '1'],
    ['show_section_contact', '1'],
    ['show_section_reservation', '1'],
    ['show_section_gallery', '1']
  ];

  const insertQuery = isTiDB
    ? 'INSERT IGNORE INTO site_content (content_key, content_value) VALUES (?, ?)'
    : 'INSERT OR IGNORE INTO site_content (content_key, content_value) VALUES (?, ?)';

  for (const pair of defaultContent) {
    try {
      await db.qRun(insertQuery, pair);
    } catch (err) {
      console.error(`Seeding site_content error (${pair[0]}):`, err.message);
    }
  }
  console.log('Site content defaults ensured (existing values preserved).');
}

async function seedGalleryMedia() {
  try {
    const row = await db.qGet('SELECT COUNT(*) as count FROM gallery_media');
    const count = row ? (row.count !== undefined ? row.count : row['COUNT(*)']) : 0;
    if (count === 0) {
      console.log('Gallery media starts empty - ready for admin uploads.');
    }
  } catch (err) {
    console.error('Error checking gallery count:', err.message);
  }
}

async function seedServices() {
  try {
    const row = await db.qGet('SELECT COUNT(*) as count FROM services');
    const count = row ? (row.count !== undefined ? row.count : row['COUNT(*)']) : 0;
    if (count === 0) {
      const services = [
        ['Haircut', 'Consultation, shampoo, and a precision cut tailored to your face. Trusted by clients who want healthier, stronger-looking hair.', '', 'image', 1],
        ['Blowout', 'Wash and blowout. Smooth, polished, and finished to perfection.', '', 'image', 2],
        ['Waves & Styling', 'Your vision, brought to life with a style that suits you.', '', 'image', 3],
        ['Hair color', 'The perfect shade starts with expert color matching. Every formula is customized for seamless, beautiful results.', '', 'image', 4],
        ['Highlights & Balayage', 'Dimension, brightness, and a naturally radiant finish.', '', 'image', 5],
        ['Keratin Treatment', 'A lasting solution for frizz, volume, and everyday styling.', '', 'image', 6],
        ['Hair Treatments', '(includes consultation and hair botox) Repair. Nourish. Revive. Every treatment is chosen to give your hair exactly what it needs.', '', 'image', 7],
        ['Hair extensions', 'Natural-looking length and volume, seamlessly blended.', '', 'image', 8],
        ['Hair soldering', 'The art of invisible hair enhancement. Undetectable blending. Exceptional results.', '', 'image', 9],
        ['Updos & Chignons', 'Elegant styles designed to last all day and night.', '', 'image', 10],
        ['Bridal & Editorial Styling', 'Every detail styled to perfection for your unforgettable moment.', '', 'image', 11]
      ];
      for (const s of services) {
        await db.qRun('INSERT INTO services (name, description, media_path, media_type, order_index) VALUES (?, ?, ?, ?, ?)', s);
      }
      console.log('Seeded services catalog.');
    }
  } catch (err) {
    console.error('Error seeding services:', err.message);
  }
}

module.exports = db;
