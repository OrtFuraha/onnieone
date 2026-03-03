const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');
const db = new sqlite3.Database('./data/news.db');

db.serialize(() => {
    // Users table
    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE,
        password TEXT,
        role TEXT DEFAULT 'editor',
        full_name TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Categories table
    db.run(`CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        slug TEXT UNIQUE,
        icon TEXT,
        description TEXT
    )`);

    // Regions table
    db.run(`CREATE TABLE IF NOT EXISTS regions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        slug TEXT UNIQUE,
        flag TEXT,
        description TEXT
    )`);

    // News table
    db.run(`CREATE TABLE IF NOT EXISTS news (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT,
        content TEXT,
        summary TEXT,
        category_id INTEGER,
        region_id INTEGER,
        image TEXT,
        source_name TEXT,
        source_url TEXT,
        author TEXT,
        author_id INTEGER,
        views INTEGER DEFAULT 0,
        is_trending INTEGER DEFAULT 0,
        credit_text TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (category_id) REFERENCES categories(id),
        FOREIGN KEY (region_id) REFERENCES regions(id),
        FOREIGN KEY (author_id) REFERENCES users(id)
    )`);

    // Comments table
    db.run(`CREATE TABLE IF NOT EXISTS comments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        news_id INTEGER,
        name TEXT,
        email TEXT,
        comment TEXT,
        is_approved INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (news_id) REFERENCES news(id)
    )`);

    // Media table
    db.run(`CREATE TABLE IF NOT EXISTS media (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        filename TEXT,
        original_name TEXT,
        path TEXT,
        type TEXT,
        size INTEGER,
        uploaded_by INTEGER,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (uploaded_by) REFERENCES users(id)
    )`);

    // Insert default categories
    const categories = [
        ['Sports', 'sports', 'fa-futbol', 'Latest sports news from Africa and beyond'],
        ['Entertainment', 'entertainment', 'fa-film', 'Movies, music, celebrity news'],
        ['Politics', 'politics', 'fa-landmark', 'Political news and analysis'],
        ['Comedy', 'comedy', 'fa-face-smile', 'Humor, jokes and funny stories'],
        ['Business', 'business', 'fa-chart-line', 'Finance, economy and business news']
    ];

    categories.forEach(cat => {
        db.run(`INSERT OR IGNORE INTO categories (name, slug, icon, description) VALUES (?, ?, ?, ?)`,
            cat[0], cat[1], cat[2], cat[3]);
    });

    // Insert default regions
    const regions = [
        ['Rwanda', 'rwanda', '🇷🇼', 'News from the heart of Africa'],
        ['East Africa', 'east', '🌍', 'News from East African Community'],
        ['West Africa', 'west', '🌍', 'News from West African nations'],
        ['North Africa', 'north', '🌍', 'News from North Africa'],
        ['South Africa', 'south', '🇿🇦', 'News from Southern Africa'],
        ['America', 'america', '🇺🇸', 'News from the Americas'],
        ['Europe', 'europe', '🇪🇺', 'News from Europe'],
        ['International', 'international', '🌐', 'Global news and world affairs']
    ];

    regions.forEach(reg => {
        db.run(`INSERT OR IGNORE INTO regions (name, slug, flag, description) VALUES (?, ?, ?, ?)`,
            reg[0], reg[1], reg[2], reg[3]);
    });

    // Create admin user
    const salt = bcrypt.genSaltSync(10);
    const hash = bcrypt.hashSync('admin123', salt);
    db.run(`INSERT OR IGNORE INTO users (username, password, role, full_name) VALUES (?, ?, ?, ?)`,
        ['admin', hash, 'admin', 'System Administrator']);

    console.log('✅ Database initialized');
});

db.close();
