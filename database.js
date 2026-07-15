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
        initializeSchema();
      });
    }
  });
}

function initializeSchema() {
  // Drop products, orders, order_items tables if they exist to clean up
  db.run("DROP TABLE IF EXISTS order_items", [], () => {});
  db.run("DROP TABLE IF EXISTS orders", [], () => {});
  db.run("DROP TABLE IF EXISTS products", [], () => {});

  createSiteContentTable();
}

function createSiteContentTable() {
  const siteContentQuery = `
    CREATE TABLE IF NOT EXISTS site_content (
      content_key VARCHAR(255) PRIMARY KEY,
      content_value TEXT
    )
  `;

  db.run(siteContentQuery, [], (err) => {
    if (err) console.error('Error creating site_content table:', err.message);
    else createGalleryMediaTable();
  });
}

function createGalleryMediaTable() {
  const galleryMediaQuery = isTiDB
    ? `CREATE TABLE IF NOT EXISTS gallery_media (
        id INT AUTO_INCREMENT PRIMARY KEY,
        type VARCHAR(50) NOT NULL,
        title VARCHAR(255) NOT NULL,
        tag VARCHAR(100),
        url TEXT NOT NULL,
        thumb TEXT NOT NULL
      )`
    : `CREATE TABLE IF NOT EXISTS gallery_media (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL,
        title TEXT NOT NULL,
        tag TEXT,
        url TEXT NOT NULL,
        thumb TEXT NOT NULL
      )`;

  db.run(galleryMediaQuery, [], (err) => {
    if (err) console.error('Error creating gallery_media table:', err.message);
    else createServicesTable();
  });
}

function createServicesTable() {
  const servicesQuery = isTiDB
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
      )`;

  db.run(servicesQuery, [], (err) => {
    if (err) console.error('Error creating services table:', err.message);
    else {
      seedSiteContent();
      seedGalleryMedia();
      seedServices();
    }
  });
}

function seedSiteContent() {
  // We first clear existing content to allow fresh seeding with the new data
  db.run("DELETE FROM site_content", [], () => {
    const defaultContent = [
      ["logo_text", "ATELIER GABY"],
      ["hero_title", "Atelier care,\nquietly\nrefined."],
      ["hero_desc", "Where Experience Meets Passion. A premium collection of professional styling and haircare services designed by Gaby Abou Khalil, tailored to bring salon-grade discipline and natural glass shine to your hair."],
      ["hero_btn1", "Explore Services"],
      ["hero_btn2", "The Story"],
      ["hero_image_url", "https://images.unsplash.com/photo-1608248597481-496100c8c836?q=80&w=800&auto=format&fit=crop"],
      
      ["intro_title", "Where Experience Meets Passion"],
      ["intro_desc1", "With over 30 years in the beauty industry, Gaby has built a reputation for delivering exceptional results with care, creativity, and professionalism. Through years of dedication, continuous education, and working with a wide range of clients, they have grown from a passionate stylist to an advanced hairstylist, earning recognition for their expertise and commitment to excellence."],
      ["intro_desc2", "Every client is welcomed with personalized service, the latest techniques, and the confidence that comes from years of experience—because great hair starts with someone you can trust."],
      ["intro_bridal_photo", "https://images.unsplash.com/photo-1595777457583-95e059d581b8?q=80&w=800&auto=format&fit=crop"],
      ["intro_certificates_photo", "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?q=80&w=800&auto=format&fit=crop"],

      ["hours_summer_title", "Summer schedule"],
      ["hours_summer_line1", "Mon-sat 8:00am - 7:00pm"],
      ["hours_summer_line2", "Sunday 8:00am - 12:00pm"],
      ["hours_summer_line3", "Wednesday Closed"],
      
      ["hours_winter_title", "Winter Schedule"],
      ["hours_winter_line1", "Mon-Sat 8:00am - 7:00pm"],
      ["hours_winter_line2", "Hours may differ due to occasions"],
      ["hours_winter_line3", "Sunday Closed"],

      ["address_title", "Address"],
      ["address_line1", "Sayde Church Street"],
      ["address_line2", "Facing Hypco Station"],
      ["address_line3", "Sin El Fil, Beirut, Lebanon"],
      ["address_map_link", "https://www.google.com/maps/search/?api=1&query=Sayde+Church+Street+Sin+El+Fil+Beirut+Lebanon"],

      ["credentials_title", "Credentials"],
      ["credentials_instagram", "gaby_aboukhalil"],
      ["credentials_facebook", "Gaby Abou Khalil"],

      ["contact_title", "Contact info: for reservation"],
      ["contact_phone", "+961 1 489 887"],
      ["contact_whatsapp", "+961 70 225 515"],
      ["contact_email", "gabyabouk73@gmail.com"]
    ];

    let insertIndex = 0;
    function insertNext() {
      if (insertIndex >= defaultContent.length) {
        console.log('Seeded storefront content strings successfully.');
        return;
      }
      db.run(
        `INSERT INTO site_content (content_key, content_value) VALUES (?, ?)`,
        defaultContent[insertIndex],
        (err) => {
          if (err) console.error('Seeding site content error:', err.message);
          insertIndex++;
          insertNext();
        }
      );
    }
    insertNext();
  });
}

function seedGalleryMedia() {
  db.get("SELECT COUNT(*) as count FROM gallery_media", [], (err, row) => {
    if (err) {
      console.error('Error checking gallery_media count:', err.message);
      return;
    }
    const count = row ? (row.count !== undefined ? row.count : row['COUNT(*)']) : 0;

    if (count === 0) {
      const defaultGallery = [
        [
          "image",
          "Bridal Updo Detail",
          "Editorial",
          "https://images.unsplash.com/photo-1595777457583-95e059d581b8?q=80&w=600&auto=format&fit=crop",
          "https://images.unsplash.com/photo-1595777457583-95e059d581b8?q=80&w=600&auto=format&fit=crop"
        ],
        [
          "video",
          "Styling Masterclass",
          "Atelier Flow",
          "https://assets.mixkit.co/videos/preview/mixkit-hairdresser-brushing-customer-hair-in-salon-42861-large.mp4",
          "https://images.unsplash.com/photo-1562322140-8baeececf3df?q=80&w=600&auto=format&fit=crop"
        ],
        [
          "image",
          "Refined Balayage",
          "Highlights",
          "https://images.unsplash.com/photo-1562322140-8baeececf3df?q=80&w=600&auto=format&fit=crop",
          "https://images.unsplash.com/photo-1562322140-8baeececf3df?q=80&w=600&auto=format&fit=crop"
        ],
        [
          "video",
          "Precision Haircut",
          "Cuts",
          "https://assets.mixkit.co/videos/preview/mixkit-haircut-procedure-in-a-hair-salon-40292-large.mp4",
          "https://images.unsplash.com/photo-1595777457583-95e059d581b8?q=80&w=600&auto=format&fit=crop"
        ],
        [
          "image",
          "Editorial Chignon",
          "Bridal",
          "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?q=80&w=600&auto=format&fit=crop",
          "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?q=80&w=600&auto=format&fit=crop"
        ],
        [
          "video",
          "Formulation Mist",
          "Atelier Care",
          "https://assets.mixkit.co/videos/preview/mixkit-spraying-water-on-hair-in-salon-42864-large.mp4",
          "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?q=80&w=600&auto=format&fit=crop"
        ]
      ];

      let insertIndex = 0;
      function insertNext() {
        if (insertIndex >= defaultGallery.length) {
          console.log('Seeded storefront visual media gallery.');
          return;
        }
        db.run(
          `INSERT INTO gallery_media (type, title, tag, url, thumb) VALUES (?, ?, ?, ?, ?)`,
          defaultGallery[insertIndex],
          (err) => {
            if (err) console.error('Seeding gallery error:', err.message);
            insertIndex++;
            insertNext();
          }
        );
      }
      insertNext();
    }
  });
}

function seedServices() {
  db.get("SELECT COUNT(*) as count FROM services", [], (err, row) => {
    if (err) {
      console.error('Error checking services count:', err.message);
      return;
    }
    const count = row ? (row.count !== undefined ? row.count : row['COUNT(*)']) : 0;

    if (count === 0) {
      const defaultServices = [
        [
          "Haircut",
          "Consultation, shampoo, and a precision cut tailored to you face. Trusted by clients who want healthier, stronger-looking hair.",
          "https://images.unsplash.com/photo-1595777457583-95e059d581b8?q=80&w=600&auto=format&fit=crop",
          "image",
          1
        ],
        [
          "Blowout",
          "Wash and blowout. Smooth, polished, and finished to perfection.",
          "https://images.unsplash.com/photo-1562322140-8baeececf3df?q=80&w=600&auto=format&fit=crop",
          "image",
          2
        ],
        [
          "Waves & Styling",
          "Your vision, brought to life with a style that suits you.",
          "https://images.unsplash.com/photo-1608248597279-f99d160bfcbc?q=80&w=600&auto=format&fit=crop",
          "image",
          3
        ],
        [
          "Hair color",
          "The perfect shade starts with expert color matching. Every formula is customized for seamless, beautiful results.",
          "https://images.unsplash.com/photo-1556228720-195a672e8a03?q=80&w=600&auto=format&fit=crop",
          "image",
          4
        ],
        [
          "Highlights & Balayage",
          "Dimension, brightness, and a naturally radiant finish.",
          "https://images.unsplash.com/photo-1590156546746-c589a11c84f3?q=80&w=600&auto=format&fit=crop",
          "image",
          5
        ],
        [
          "Keratin Treatment",
          "A lasting solution for frizz, volume, and everyday styling.",
          "https://images.unsplash.com/photo-1583847268964-b28dc8f51f92?q=80&w=600&auto=format&fit=crop",
          "image",
          6
        ],
        [
          "Hair Treatments",
          "(includes consultation and hair botox) Repair. Nourish. Revive. Every treatment is chosen to give your hair exactly what it needs.",
          "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?q=80&w=600&auto=format&fit=crop",
          "image",
          7
        ],
        [
          "Hair extensions",
          "Natural-looking length and volume, seamlessly blended.",
          "https://images.unsplash.com/photo-1601049676099-e7ed07d825b0?q=80&w=600&auto=format&fit=crop",
          "image",
          8
        ],
        [
          "Hair soldering",
          "The art of invisible hair enhancement. Undetectable blending. Exceptional results",
          "https://images.unsplash.com/photo-1617897903246-719242758050?q=80&w=600&auto=format&fit=crop",
          "image",
          9
        ],
        [
          "Updos & Chignons",
          "Elegant styles designed to last all day and night.",
          "https://images.unsplash.com/photo-1535585209827-a15fcdbc4c2d?q=80&w=600&auto=format&fit=crop",
          "image",
          10
        ],
        [
          "Bridal & Editorial Styling",
          "Every detail styled to perfection for your unforgettable moment.",
          "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?q=80&w=600&auto=format&fit=crop",
          "image",
          11
        ]
      ];

      let insertIndex = 0;
      function insertNext() {
        if (insertIndex >= defaultServices.length) {
          console.log('Seeded services catalog successfully.');
          return;
        }
        db.run(
          `INSERT INTO services (name, description, media_path, media_type, order_index)
           VALUES (?, ?, ?, ?, ?)`,
          defaultServices[insertIndex],
          (err) => {
            if (err) console.error('Seeding service error:', err.message);
            insertIndex++;
            insertNext();
          }
        );
      }
      insertNext();
    }
  });
}

module.exports = db;
