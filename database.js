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
  const productsQuery = isTiDB 
    ? `CREATE TABLE IF NOT EXISTS products (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        tagline VARCHAR(255),
        description TEXT,
        price DECIMAL(10,2) NOT NULL,
        image VARCHAR(255) NOT NULL,
        secondary_image VARCHAR(255),
        category VARCHAR(100),
        inventory INT DEFAULT 50,
        featured INT DEFAULT 0
      )`
    : `CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        tagline TEXT,
        description TEXT,
        price REAL NOT NULL,
        image TEXT NOT NULL,
        secondary_image TEXT,
        category TEXT,
        inventory INTEGER DEFAULT 50,
        featured INTEGER DEFAULT 0
      )`;

  db.run(productsQuery, [], (err) => {
    if (err) console.error('Error creating products table:', err.message);
    else createOrdersTable();
  });
}

function createOrdersTable() {
  const ordersQuery = isTiDB
    ? `CREATE TABLE IF NOT EXISTS orders (
        id INT AUTO_INCREMENT PRIMARY KEY,
        customer_name VARCHAR(255) NOT NULL,
        customer_email VARCHAR(255) NOT NULL,
        customer_phone VARCHAR(50),
        total_price DECIMAL(10,2) NOT NULL,
        status VARCHAR(50) DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`
    : `CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer_name TEXT NOT NULL,
        customer_email TEXT NOT NULL,
        customer_phone TEXT,
        total_price REAL NOT NULL,
        status TEXT DEFAULT 'pending',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`;

  db.run(ordersQuery, [], (err) => {
    if (err) console.error('Error creating orders table:', err.message);
    else createOrderItemsTable();
  });
}

function createOrderItemsTable() {
  const orderItemsQuery = isTiDB
    ? `CREATE TABLE IF NOT EXISTS order_items (
        id INT AUTO_INCREMENT PRIMARY KEY,
        order_id INT NOT NULL,
        product_id INT NOT NULL,
        quantity INT NOT NULL,
        price DECIMAL(10,2) NOT NULL
      )`
    : `CREATE TABLE IF NOT EXISTS order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER NOT NULL,
        product_id INTEGER NOT NULL,
        quantity INTEGER NOT NULL,
        price REAL NOT NULL,
        FOREIGN KEY (order_id) REFERENCES orders (id),
        FOREIGN KEY (product_id) REFERENCES products (id)
      )`;

  db.run(orderItemsQuery, [], (err) => {
    if (err) console.error('Error creating order_items table:', err.message);
    else createSiteContentTable();
  });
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
    else {
      seedProducts();
      seedSiteContent();
      seedGalleryMedia();
    }
  });
}

function seedProducts() {
  db.get("SELECT COUNT(*) as count FROM products", [], (err, row) => {
    if (err) {
      console.error('Error checking products count:', err.message);
      return;
    }
    const count = row ? (row.count !== undefined ? row.count : row['COUNT(*)']) : 0;
    
    if (count === 0) {
      const initialProducts = [
        [
          "Quiet Precision Elixir",
          "Atelier styling oil for soft, glassy finish",
          "An ultra-lightweight styling oil formulated with cold-pressed Moroccan argan oil and organic lavender extracts. Refines hair texture, eliminates frizz, and adds a natural, glassy shine without heavy residue.",
          45.00,
          "assets/products/elixir-1.jpg",
          "assets/products/elixir-2.jpg",
          "Styling",
          40,
          1
        ],
        [
          "Editorial Defining Pomade",
          "Rich styling wax for structured hold",
          "A professional-grade defining pomade for structure, volume, and clean separations. Infused with natural beeswax and cedarwood oil, it provides a pliable medium hold with a low-shine, modern matte finish.",
          38.00,
          "assets/products/pomade-1.jpg",
          "assets/products/pomade-2.jpg",
          "Styling",
          35,
          1
        ],
        [
          "Atelier Hydrating Masque",
          "Deep conditioning botanical treatment",
          "An intensive conditioning treatment with raw African shea butter, marine extracts, and amino acids. Repairs heat damage, replenishes vital moisture, and leaves hair incredibly soft and manageable.",
          60.00,
          "assets/products/masque-1.jpg",
          "assets/products/masque-2.jpg",
          "Care",
          25,
          1
        ],
        [
          "Smoothing Keratin Mist",
          "Thermal protection and frizz defense",
          "A lightweight, heat-activated leave-in spray that infuses hydrolyzed keratin into the hair shaft. Protects against styling heat up to 230°C/450°F and blocks environmental humidity for a long-lasting, smooth blowout.",
          32.00,
          "assets/products/mist-1.jpg",
          "assets/products/mist-2.jpg",
          "Care",
          50,
          0
        ],
        [
          "The Chignon Gold Pins",
          "Handcrafted editorial styling set",
          "A set of three handcrafted, 18k gold-plated structural pins. Designed specifically for elegant bridal chignons and classic up-dos, providing secure hold and a minimalist, luxury metallic accent.",
          25.00,
          "assets/products/pins-1.jpg",
          "assets/products/pins-2.jpg",
          "Accessories",
          15,
          1
        ],
        [
          "Signature Silk Scrunchie",
          "Hypoallergenic 22-Momme mulberry silk",
          "Crafted from premium 22-Momme organic mulberry silk. Prevents friction, hair breakage, and creases, allowing you to tie back hair while preserving its natural volume and texture.",
          18.00,
          "assets/products/scrunchie-1.jpg",
          "assets/products/scrunchie-2.jpg",
          "Accessories",
          60,
          0
        ]
      ];

      let insertIndex = 0;
      function insertNext() {
        if (insertIndex >= initialProducts.length) {
          console.log('Seeded luxury products database successfully.');
          return;
        }
        db.run(
          `INSERT INTO products (name, tagline, description, price, image, secondary_image, category, inventory, featured)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          initialProducts[insertIndex],
          (err) => {
            if (err) console.error('Seeding error:', err.message);
            insertIndex++;
            insertNext();
          }
        );
      }
      insertNext();
    }
  });
}

function seedSiteContent() {
  db.get("SELECT COUNT(*) as count FROM site_content", [], (err, row) => {
    if (err) {
      console.error('Error checking site_content count:', err.message);
      return;
    }
    const count = row ? (row.count !== undefined ? row.count : row['COUNT(*)']) : 0;

    if (count === 0) {
      const defaultContent = [
        ["logo_text", "ATELIER GABY"],
        ["hero_title", "Atelier care,\nquietly\nrefined."],
        ["hero_desc", "A premium collection of botanical styling oils, architectural pins, and organic formulas designed by Gaby Abou Khalil. Crafted to bring salon-grade discipline and natural glass shine to your daily ritual."],
        ["hero_btn1", "Explore Products"],
        ["hero_btn2", "The Story"],
        ["hero_image_url", "https://images.unsplash.com/photo-1608248597481-496100c8c836?q=80&w=800&auto=format&fit=crop"],
        ["about_title", "Three decades of\nquiet precision."],
        ["about_desc", "We believe styling should never force hair into submission. Our formulas are small-batch treatments made to nourish hair while providing natural, flexible hold for an elegant, modern finish that lasts beyond the chair."],
        ["footer_desc", "Curated cosmetic formulations and tools designed by Gaby Abou Khalil, Beirut partner salon."],
        ["footer_address", "Sayde Church Street, Sin El Fil"],
        ["footer_phone", "WhatsApp: +961 70 225 515"],
        ["footer_email", "Email: gabyabouk73@gmail.com"]
      ];

      let insertIndex = 0;
      function insertNext() {
        if (insertIndex >= defaultContent.length) {
          console.log('Seeded storefront content strings database.');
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
    }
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

module.exports = db;
