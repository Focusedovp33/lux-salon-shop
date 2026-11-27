require('dotenv').config();
const path = require('path');

let db;
const isTiDB = !!process.env.TIDB_HOST;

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

  db.run = function(query, params, callback) {
    db.query(query, params, function(err, results) {
      const context = { lastID: results?.insertId, changes: results?.affectedRows };
      if (callback) callback.call(context, err);
    });
  };

  db.get = (query, params, callback) => {
    db.query(query, params, (err, results) => {
      callback(err, results ? results[0] : null);
    });
  };

  initializeSchema();

} else {
  const sqlite3 = require('sqlite3').verbose();
  const dbPath = path.join(__dirname, 'shop.db');
  db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
      console.error('Database connection error:', err.message);
    } else {
      console.log('Connected to local SQLite database.');
      db.serialize(() => {
        // Enable WAL mode for better concurrent write reliability
        db.run('PRAGMA journal_mode=WAL', [], (e) => {
          if (e) console.error('WAL pragma error:', e.message);
          else console.log('SQLite WAL mode enabled.');
        });
        db.run('PRAGMA synchronous=NORMAL', [], () => {});
        db.run('PRAGMA cache_size=-64000', [], () => {}); // 64MB cache
        initializeSchema();
      });
    }
  });
}

function initializeSchema() {
  // Drop legacy e-commerce tables (unused) then build salon tables
  if (isTiDB) {
    // TiDB: run drops sequentially then chain table creation
    db.run('DROP TABLE IF EXISTS order_items', [], () => {
      db.run('DROP TABLE IF EXISTS orders', [], () => {
        db.run('DROP TABLE IF EXISTS products', [], () => {
          createSiteContentTable();
        });
      });
    });
  } else {
    // SQLite: run inside serialize() so operations are ordered
    db.serialize(() => {
      db.run('DROP TABLE IF EXISTS order_items', [], (err) => {
        if (err) console.error('Drop order_items:', err.message);
      });
      db.run('DROP TABLE IF EXISTS orders', [], (err) => {
        if (err) console.error('Drop orders:', err.message);
      });
      db.run('DROP TABLE IF EXISTS products', [], (err) => {
        if (err) console.error('Drop products:', err.message);
      });
      createSiteContentTable();
    });
  }
}

function createSiteContentTable() {
  const q = `CREATE TABLE IF NOT EXISTS site_content (content_key VARCHAR(255) PRIMARY KEY, content_value TEXT)`;
  db.run(q, [], (err) => {
    if (err) console.error('Error creating site_content table:', err.message);
    else createGalleryMediaTable();
  });
}

function createGalleryMediaTable() {
  const q = isTiDB
    ? `CREATE TABLE IF NOT EXISTS gallery_media (id INT AUTO_INCREMENT PRIMARY KEY, type VARCHAR(50) NOT NULL, title VARCHAR(255) NOT NULL, tag VARCHAR(100), url TEXT NOT NULL, thumb TEXT NOT NULL)`
    : `CREATE TABLE IF NOT EXISTS gallery_media (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, title TEXT NOT NULL, tag TEXT, url TEXT NOT NULL, thumb TEXT NOT NULL)`;
  db.run(q, [], (err) => {
    if (err) console.error('Error creating gallery_media table:', err.message);
    else createServicesTable();
  });
}

function createServicesTable() {
  const q = isTiDB
    ? `CREATE TABLE IF NOT EXISTS services (id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255) NOT NULL, description TEXT NOT NULL, media_path TEXT NOT NULL, media_type VARCHAR(50) DEFAULT 'image', order_index INT DEFAULT 0)`
    : `CREATE TABLE IF NOT EXISTS services (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, description TEXT NOT NULL, media_path TEXT NOT NULL, media_type TEXT DEFAULT 'image', order_index INTEGER DEFAULT 0)`;
  db.run(q, [], (err) => {
    if (err) console.error('Error creating services table:', err.message);
    else {
      clearExternalMediaUrls(); // migration: always wipe old hardcoded URLs
      migrateTextContent();     // migration: fix em dashes and ATELIER→SALON
      seedSiteContent();
      seedGalleryMedia();
      seedServices();
    }
  });
}

function clearExternalMediaUrls() {
  // Wipe any external/hardcoded URLs that aren't user-uploaded (/uploads/)
  const clearServices = "UPDATE services SET media_path = '' WHERE media_path != '' AND media_path NOT LIKE '/uploads/%'";
  const clearGalleryUrl = "UPDATE gallery_media SET url = '', thumb = '' WHERE url != '' AND url NOT LIKE '/uploads/%'";
  db.run(clearServices, [], (err) => {
    if (err) console.error('Migration error (services):', err.message);
    else console.log('Migration: external service image URLs cleared.');
  });
  db.run(clearGalleryUrl, [], (err) => {
    if (err) console.error('Migration error (gallery):', err.message);
    else console.log('Migration: external gallery image URLs cleared.');
  });
}

function migrateTextContent() {
  // Fix em dash in intro_desc2 (existing DB rows)
  const fixDesc2 = `UPDATE site_content SET content_value = REPLACE(content_value, '\u2014', ', ') WHERE content_key = 'intro_desc2' AND content_value LIKE '%\u2014%'`;
  // Update ATELIER GABY → SALON GABY in logo_text (existing DB rows)
  const fixLogo = `UPDATE site_content SET content_value = 'SALON GABY' WHERE content_key = 'logo_text' AND content_value = 'ATELIER GABY'`;
  // Update hero_title if it still says Atelier
  const fixHeroTitle = `UPDATE site_content SET content_value = REPLACE(content_value, 'Atelier care', 'Salon care') WHERE content_key = 'hero_title' AND content_value LIKE '%Atelier care%'`;
  db.run(fixDesc2, [], (err) => { if (err) console.error('Migration fixDesc2:', err.message); else console.log('Migration: em dash removed from intro_desc2.'); });
  db.run(fixLogo, [], (err) => { if (err) console.error('Migration fixLogo:', err.message); else console.log('Migration: logo_text updated to SALON GABY.'); });
  db.run(fixHeroTitle, [], (err) => { if (err) console.error('Migration fixHeroTitle:', err.message); else console.log('Migration: hero_title Atelier→Salon.'); });
}

function seedSiteContent() {
  // IMPORTANT: Use INSERT OR IGNORE — never overwrite existing data.
  // This means admin changes (uploaded images, edited text) persist across restarts.
  const defaultContent = [
    ['logo_text', 'SALON GABY'],
    ['hero_title', 'Salon care,\nquietly\nrefined.'],
    ['hero_desc', 'Where Experience Meets Passion. Professional styling and haircare services designed by Gaby Abou Khalil, tailored to bring salon-grade discipline and natural glass shine to your hair.'],
    ['hero_btn1', 'Explore Services'],
    ['hero_btn2', 'The Story'],
    ['hero_image_url', ''],
    ['hero_feature_url', ''],
    ['intro_title', 'Where Experience Meets Passion'],
    ['intro_desc1', 'With over 30 years in the beauty industry, Gaby has built a reputation for delivering exceptional results with care, creativity, and professionalism. Through years of dedication, continuous education, and working with a wide range of clients, they have grown from a passionate stylist to an advanced hairstylist, earning recognition for their expertise and commitment to excellence.'],
    ['intro_desc2', 'Every client is welcomed with personalized service, the latest techniques, and the confidence that comes from years of experience, because great hair starts with someone you can trust.'],
    ['intro_bridal_photo', ''],
    ['intro_certificates_photo', ''],
    ['hours_summer_title', 'Summer schedule'],
    ['hours_summer_line1', 'Mon-sat 8:00am - 7:00pm'],
    ['hours_summer_line2', 'Sunday 8:00am - 12:00pm'],
    ['hours_summer_line3', 'Wednesday Closed'],
    ['hours_winter_title', 'Winter Schedule'],
    ['hours_winter_line1', 'Mon-Sat 8:00am - 7:00pm'],
    ['hours_winter_line2', 'Hours may differ due to occasions'],
    ['hours_winter_line3', 'Sunday Closed'],
    ['address_title', 'Address'],
    ['address_line1', 'Sayde Church Street'],
    ['address_line2', 'Facing Hypco Station'],
    ['address_line3', 'Sin El Fil, Beirut, Lebanon'],
    ['address_map_link', 'https://www.google.com/maps/search/?api=1&query=Sayde+Church+Street+Sin+El+Fil+Beirut+Lebanon'],
    ['credentials_title', 'Credentials'],
    ['credentials_instagram', 'gaby_aboukhalil'],
    ['credentials_facebook', 'Gaby Abou Khalil'],
    ['contact_title', 'Contact info: for reservation'],
    ['contact_phone', '+961 1 489 887'],
    ['contact_whatsapp', '+961 70 225 515'],
    ['contact_email', 'gabyabouk73@gmail.com'],
    ['footer_desc', 'Curated cosmetic formulations and tools designed by Gaby Abou Khalil, Beirut partner salon.'],
    ['footer_address', 'Sayde Church Street, Sin El Fil'],
    ['footer_phone', 'WhatsApp: +961 70 225 515'],
    ['footer_email', 'Email: gabyabouk73@gmail.com'],
    ['site_font', 'default']
  ];

  // SQLite uses "INSERT OR IGNORE", MySQL/TiDB uses "INSERT IGNORE"
  const insertQuery = isTiDB
    ? 'INSERT IGNORE INTO site_content (content_key, content_value) VALUES (?, ?)'
    : 'INSERT OR IGNORE INTO site_content (content_key, content_value) VALUES (?, ?)';

  let i = 0;
  function next() {
    if (i >= defaultContent.length) {
      console.log('Site content defaults ensured (existing values preserved).');
      return;
    }
    db.run(insertQuery, defaultContent[i], (err) => {
      if (err) console.error('Seeding site content error:', err.message);
      i++;
      next();
    });
  }
  next();
}


function seedGalleryMedia() {
  // Gallery starts empty - admin uploads their own via dashboard
  db.get('SELECT COUNT(*) as count FROM gallery_media', [], (err, row) => {
    if (err) { console.error('Error checking gallery count:', err.message); return; }
    const count = row ? (row.count !== undefined ? row.count : row['COUNT(*)']) : 0;
    if (count === 0) {
      console.log('Gallery media starts empty - ready for admin uploads.');
    }
  });
}

function seedServices() {
  db.get('SELECT COUNT(*) as count FROM services', [], (err, row) => {
    if (err) { console.error('Error checking services count:', err.message); return; }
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
      let i = 0;
      function next() {
        if (i >= services.length) { console.log('Seeded services catalog.'); return; }
        db.run('INSERT INTO services (name, description, media_path, media_type, order_index) VALUES (?, ?, ?, ?, ?)', services[i], (err) => {
          if (err) console.error('Seeding service error:', err.message);
          i++; next();
        });
      }
      next();
    }
  });
}

module.exports = db;
