const express = require('express');
const session = require('express-session');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');
const multer = require('multer');
const fs = require('fs');

const app = express();
const PORT = 1000;

// Database connection
const db = new sqlite3.Database('./data/news.db');

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
    secret: 'onnieone-news-secret-2026',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));

// Static files
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'public/uploads')));

// View engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Multer configuration for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const dir = path.join(__dirname, 'public/uploads');
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
    },
    filename: (req, file, cb) => {
        const unique = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, unique + path.extname(file.originalname));
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const allowed = /jpeg|jpg|png|gif|webp/;
        const ext = allowed.test(path.extname(file.originalname).toLowerCase());
        const mime = allowed.test(file.mimetype);
        if (ext && mime) cb(null, true);
        else cb(new Error('Only images are allowed'));
    }
});

// Authentication middleware
const isAuthenticated = (req, res, next) => {
    if (req.session.user) return next();
    res.redirect('/admin/login');
};

// ==================== PUBLIC ROUTES ====================

// Homepage
app.get('/', (req, res) => {
    // Get all data for homepage
    const queries = {
        categories: 'SELECT * FROM categories WHERE is_active = 1 ORDER BY order_position',
        articles: `SELECT a.*, c.name_en as category_name FROM articles a 
                   LEFT JOIN categories c ON a.category_id = c.id 
                   WHERE a.status = 'published' ORDER BY a.published_at DESC LIMIT 10`,
        breakingNews: `SELECT b.*, a.title_en, a.image_url, a.published_at 
                       FROM breaking_news b 
                       LEFT JOIN articles a ON b.article_id = a.id 
                       WHERE b.is_active = 1 ORDER BY b.slide_order`,
        featuredArticle: `SELECT a.* FROM articles a 
                          WHERE a.is_featured = 1 AND a.status = 'published' 
                          ORDER BY a.published_at DESC LIMIT 1`,
        ads: 'SELECT * FROM advertisements WHERE is_active = 1',
        auctions: 'SELECT * FROM auction_news WHERE is_active = 1 ORDER BY created_at DESC LIMIT 5',
        announcements: 'SELECT * FROM announcements WHERE is_active = 1 ORDER BY priority DESC LIMIT 5',
        history: 'SELECT * FROM today_history WHERE is_active = 1 ORDER BY year DESC LIMIT 5',
        updates: 'SELECT * FROM real_time_updates WHERE is_active = 1 ORDER BY priority DESC LIMIT 10',
        settings: 'SELECT * FROM site_settings'
    };

    const results = {};
    let completed = 0;
    const total = Object.keys(queries).length;

    Object.keys(queries).forEach(key => {
        db.all(queries[key], (err, data) => {
            results[key] = data || [];
            completed++;

            if (completed === total) {
                const settingsObj = {};
                results.settings.forEach(s => settingsObj[s.setting_key] = s.setting_value);

                res.render('index-final', {
                    categories: results.categories,
                    articles: results.articles,
                    breakingNews: results.breakingNews,
                    featuredArticle: results.featuredArticle[0],
                    ads: results.ads,
                    auctions: results.auctions,
                    announcements: results.announcements,
                    history: results.history,
                    updates: results.updates,
                    settings: settingsObj,
                    bigNews: results.articles[0],
                    user: req.session.user
                });
            }
        });
    });
});

// Article page
app.get('/article/:id', (req, res) => {
    const id = req.params.id;

    db.run('UPDATE articles SET views = views + 1 WHERE id = ?', [id]);

    db.get(`SELECT a.*, c.name_en as category_name 
            FROM articles a 
            LEFT JOIN categories c ON a.category_id = c.id 
            WHERE a.id = ?`, [id], (err, article) => {

        if (!article) return res.status(404).send('Article not found');

        db.all(`SELECT * FROM articles 
                WHERE category_id = ? AND id != ? AND status = 'published'
                ORDER BY published_at DESC LIMIT 4`, [article.category_id, id], (err, related) => {

            res.render('article', {
                article: article,
                related: related || []
            });
        });
    });
});

// Category page
app.get('/category/:slug', (req, res) => {
    const slug = req.params.slug;

    db.get('SELECT * FROM categories WHERE slug = ?', [slug], (err, category) => {
        if (!category) return res.redirect('/');

        db.all(`SELECT a.*, c.name_en as category_name 
                FROM articles a 
                LEFT JOIN categories c ON a.category_id = c.id 
                WHERE c.slug = ? AND a.status = 'published'
                ORDER BY a.published_at DESC`, [slug], (err, articles) => {

            res.render('category', {
                category: category,
                articles: articles || []
            });
        });
    });
});

// Search
app.get('/search', (req, res) => {
    const query = req.query.q;
    if (!query) return res.redirect('/');

    db.all(`SELECT a.*, c.name_en as category_name 
            FROM articles a 
            LEFT JOIN categories c ON a.category_id = c.id 
            WHERE a.title_en LIKE ? OR a.content_en LIKE ?
            AND a.status = 'published'
            ORDER BY a.published_at DESC`, 
        [`%${query}%`, `%${query}%`], 
        (err, results) => {

        res.render('search', {
            query: query,
            results: results || []
        });
    });
});

// ==================== ADMIN AUTH ====================

// Admin login page
app.get('/admin/login', (req, res) => {
    if (req.session.user) return res.redirect('/admin/dashboard');
    
    // Read the HTML file
    let html = fs.readFileSync(path.join(__dirname, 'views', 'admin', 'login.html'), 'utf8');
    
    // Check for error parameter
    if (req.query.error) {
        html = html.replace('<% if (locals.error) { %>', '<div class="error-message"><i class="fas fa-exclamation-circle"></i> Invalid username or password</div>');
        html = html.replace('<%= error %>', '');
        html = html.replace('<% } %>', '');
    } else {
        html = html.replace('<% if (locals.error) { %>', '');
        html = html.replace('<%= error %>', '');
        html = html.replace('<% } %>', '');
    }
    
    res.send(html);
});

// Admin login post
app.post('/admin/login', (req, res) => {
    const { username, password } = req.body;

    db.get('SELECT * FROM users WHERE username = ?', [username], async (err, user) => {
        if (!user) {
            return res.redirect('/admin/login?error=1');
        }

        const match = await bcrypt.compare(password, user.password);
        if (!match) {
            return res.redirect('/admin/login?error=1');
        }

        req.session.user = {
            id: user.id,
            username: user.username,
            full_name: user.full_name,
            role: user.role
        };

        res.redirect('/admin/dashboard');
    });
});

// Admin logout
app.get('/admin/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/admin/login');
});

// ==================== ADMIN DASHBOARD ====================

app.get('/admin/dashboard', isAuthenticated, (req, res) => {
    db.get('SELECT COUNT(*) as total FROM articles', (err, totalArticles) => {
        db.get('SELECT SUM(views) as total FROM articles', (err, totalViews) => {
            db.get('SELECT COUNT(*) as total FROM categories', (err, totalCategories) => {
                db.get('SELECT COUNT(*) as total FROM advertisements', (err, totalAds) => {

                    db.all(`SELECT a.*, c.name_en as category_name 
                            FROM articles a 
                            LEFT JOIN categories c ON a.category_id = c.id 
                            ORDER BY a.created_at DESC LIMIT 5`, (err, recentArticles) => {

                        const stats = {
                            totalArticles: totalArticles?.total || 0,
                            totalViews: totalViews?.total || 0,
                            totalCategories: totalCategories?.total || 0,
                            totalAds: totalAds?.total || 0
                        };

                        res.render('admin/dashboard-simple', {
                            user: req.session.user,
                            stats: stats,
                            recentArticles: recentArticles || []
                        });
                    });
                });
            });
        });
    });
});

// ==================== ADMIN ARTICLES ====================

// List articles
app.get('/admin/news', isAuthenticated, (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = 20;
    const offset = (page - 1) * limit;
    const search = req.query.search || '';

    let query = `SELECT a.*, c.name_en as category_name 
                FROM articles a 
                LEFT JOIN categories c ON a.category_id = c.id`;
    let countQuery = 'SELECT COUNT(*) as total FROM articles';
    let params = [];
    let countParams = [];

    if (search) {
        query += ` WHERE a.title_en LIKE ? OR a.content_en LIKE ?`;
        countQuery += ` WHERE title_en LIKE ? OR content_en LIKE ?`;
        params = [`%${search}%`, `%${search}%`, limit, offset];
        countParams = [`%${search}%`, `%${search}%`];
    } else {
        params = [limit, offset];
    }

    query += ` ORDER BY a.created_at DESC LIMIT ? OFFSET ?`;

    db.all(query, params, (err, news) => {
        db.get(countQuery, countParams, (err, count) => {
            const totalPages = Math.ceil((count?.total || 0) / limit);

            res.send(`
                <h1>Admin News Page - Under Construction</h1>
                <p>Total articles: ${count?.total || 0}</p>
                <a href="/admin/dashboard">Back to Dashboard</a>
            `);
        });
    });
});

// Start server
app.listen(PORT, () => {
    console.log('============================================================');
    console.log('   📰 ONNIEONE NEWS - COMPLETE WEBSITE');
    console.log('============================================================');
    console.log('   📍 Website: http://localhost:' + PORT);
    console.log('   🔐 Admin Login: http://localhost:' + PORT + '/admin/login');
    console.log('============================================================');
    console.log('   ✅ All categories: News, Politics, Economy, Sports,');
    console.log('      Entertainment, Videos, Diaspora, Technology, Tourism, Fashion');
    console.log('   ✅ Breaking News Slider (2 seconds)');
    console.log('   ✅ 4-Column Layout with all features');
    console.log('============================================================');
});

module.exports = app;
