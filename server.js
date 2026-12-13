'use strict';

/**
 * ع السريع — موقع توصيل طلبات
 * سيرفر Node.js بدون أي مكتبات خارجية (zero dependencies)
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const UPLOAD_DIR = path.resolve(ROOT, process.env.UPLOAD_DIR || path.join(PUBLIC_DIR, 'uploads'));
const PORT = Number(process.env.PORT) || 3000;
const INITIAL_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const MASTER_PASSWORD = process.env.ADMIN_PASSWORD || '';

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// مفتاح الجلسات
// ---------------------------------------------------------------------------
const SECRET_FILE = path.join(DATA_DIR, 'secret.key');
if (!fs.existsSync(SECRET_FILE)) {
  fs.writeFileSync(SECRET_FILE, crypto.randomBytes(32).toString('hex'));
}
const SECRET = process.env.SESSION_SECRET || fs.readFileSync(SECRET_FILE, 'utf8').trim();

// ---------------------------------------------------------------------------
// قاعدة البيانات (ملف JSON بسيط + كتابة ذرّية)
// ---------------------------------------------------------------------------
let db;

function uid(prefix) {
  return prefix + crypto.randomBytes(8).toString('hex');
}

function scryptHash(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString('hex');
}

function makeAdmin(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: scryptHash(pw, salt), isDefault: true };
}

function item(name, price, description) {
  return { id: uid('it_'), name, description: description || '', price, image: '', available: true };
}

function cat(name, items) {
  return { id: uid('ct_'), name, items };
}

function restaurant(data) {
  return {
    id: uid('rs_'),
    name: data.name,
    cuisine: data.cuisine,
    description: data.description || '',
    image: data.image || '',
    rating: data.rating || 4.5,
    ratingCount: data.ratingCount || 0,
    deliveryMinutes: data.deliveryMinutes || 30,
    deliveryFee: data.deliveryFee || 0,
    minOrder: data.minOrder || 0,
    isOpen: data.isOpen !== false,
    featured: !!data.featured,
    tags: data.tags || [],
    categories: data.categories || []
  };
}

function seedDB() {
  return {
    settings: {
      siteName: 'ع السريع',
      tagline: 'أكلك المفضل على باب البيت',
      phone: '01000000000',
      promoText: 'توصيل مجاني للطلبات فوق 200 ج.م — اطلب وارتاح!',
      currency: 'ج.م',
      freeDeliveryOver: 200,
      isOpen: true,
      areas: ['المعادي', 'مدينة نصر', 'مصر الجديدة', 'الزمالك', 'المهندسين', 'الدقي', 'شبرا', 'الهرم', '6 أكتوبر', 'التجمع الخامس', 'الشيخ زايد']
    },
    admin: makeAdmin(INITIAL_PASSWORD),
    restaurants: [
      restaurant({
        name: 'كشري التحرير',
        cuisine: 'كشري',
        description: 'أشهر كشري في البلد، محضّر يوميًا بمكونات طازة وصوص حار على كيفك.',
        image: '/img/koshary.jpg',
        rating: 4.7,
        ratingCount: 1280,
        deliveryMinutes: 25,
        deliveryFee: 10,
        minOrder: 30,
        featured: true,
        tags: ['الأكثر طلبًا', 'توصيل سريع'],
        categories: [
          cat('الأطباق الرئيسية', [
            item('كشري وسط', 35, 'أرز وعدس ومكرونة وحمص وبصل مقرمش مع الصوص'),
            item('كشري كبير', 45, 'نفس المكونات بحجم أكبر يملّي البطن'),
            item('كشري سوبر', 60, 'كشري كبير + بصل زيادة + صوص حار'),
            item('كشري باللحمة', 85, 'كشري وسط مع قطع لحم بلدي')
          ]),
          cat('الإضافات', [
            item('حمص', 10), item('عدس', 10), item('مكرونة', 10),
            item('بصل مقرمش', 5), item('صوص حار', 5), item('صوص داكل', 10)
          ]),
          cat('المشروبات', [
            item('عصير ليمون', 15, 'ليمون طازج بالسكر'), item('مياه', 5), item('بيبسي', 12)
          ])
        ]
      }),
      restaurant({
        name: 'شاورما الشام',
        cuisine: 'شاورما',
        description: 'شاورما سورية أصلية على الفحم، عيش طازة وتومية بتضرب في الدماغ.',
        image: '/img/shawarma.jpg',
        rating: 4.6,
        ratingCount: 860,
        deliveryMinutes: 20,
        deliveryFee: 15,
        minOrder: 40,
        featured: false,
        tags: ['توصيل سريع'],
        categories: [
          cat('ساندوتشات', [
            item('شاورما فراخ', 45, 'صدور دجاج متبلة مع تومية ومخلل'),
            item('شاورما لحم', 60, 'لحم بلدي مشوي على الفحم'),
            item('شاورما ميكس', 55, 'فراخ ولحم مع بعض'),
            item('شاورما سوري', 65, 'شاورما فراخ بعيش صاج سوري')
          ]),
          cat('وجبات', [
            item('وجبة شاورما فراخ', 75, 'ساندوتش + بطاطس + مشروب'),
            item('وجبة شاورما لحم', 95, 'ساندوتش + بطاطس + مشروب')
          ]),
          cat('إضافات', [
            item('بطاطس', 25, 'بطاطس محمرة مقرمشة'), item('مخلل', 5), item('تومية', 5)
          ]),
          cat('المشروبات', [
            item('كوكاكولا', 12), item('عصير مانجا', 20), item('مياه', 5)
          ])
        ]
      }),
      restaurant({
        name: 'بيتزا روما',
        cuisine: 'بيتزا',
        description: 'عجينة إيطالية تتخمر 24 ساعة وجبنة موتزاريلا حقيقية على الحجر.',
        image: '/img/pizza.jpg',
        rating: 4.5,
        ratingCount: 640,
        deliveryMinutes: 30,
        deliveryFee: 20,
        minOrder: 50,
        featured: false,
        tags: [],
        categories: [
          cat('بيتزا', [
            item('مارجريتا', 90, 'صوص طماطم وموتزاريلا وريحان'),
            item('مارجريتا كبيرة', 120, 'حجم عائلي'),
            item('بيتزا فراخ', 130, 'فراخ مشوية وصوص رانش'),
            item('بيتزا رانش', 140, 'فراخ ورانش وجبنة شيدر'),
            item('بيتزا ميكس', 150, 'لحمة مفرومة وفراخ وسجق'),
            item('بيتزا خضار', 110, 'فلفل وزيتون ومشروم وطماطم')
          ]),
          cat('باستا', [
            item('باستا بشاميل', 95, 'مكرونة بصوص بشاميل كريمي'), item('باستا أرابياتا', 85, 'صوص طماطم حار')
          ]),
          cat('مقبلات', [
            item('موتزاريلا ستيكس', 55), item('بطاطس ودجز', 35)
          ]),
          cat('المشروبات', [item('كوكاكولا', 15), item('مياه', 5)])
        ]
      }),
      restaurant({
        name: 'برجر هاوس',
        cuisine: 'برجر',
        description: 'لحمة بلدي 100% على الجريل، برجر يسيح في بقك من أول قضمة.',
        image: '/img/burger.jpg',
        rating: 4.8,
        ratingCount: 2100,
        deliveryMinutes: 25,
        deliveryFee: 15,
        minOrder: 45,
        featured: true,
        tags: ['الأعلى تقييمًا'],
        categories: [
          cat('برجر', [
            item('كلاسيك برجر', 70, 'لحمة 120 جم وخس وطماطم وصوص خاص'),
            item('دوبل تشيز', 95, 'دبل لحمة ودبل شيدر'),
            item('برجر مشروم', 90, 'صوص مشروم كريمي وجبنة سويسري'),
            item('كرسبي تشيكن', 85, 'دجاج مقرمش وصوص سبايسي')
          ]),
          cat('كومبو', [
            item('كومبو كلاسيك', 110, 'برجر + بطاطس + بيبسي'),
            item('كومبو دوبل', 140, 'دوبل تشيز + بطاطس + بيبسي')
          ]),
          cat('إضافات', [
            item('بطاطس', 25), item('حلقات بصل', 30), item('صوص إضافي', 10)
          ]),
          cat('المشروبات', [item('بيبسي', 15), item('ميلك شيك شوكولاتة', 35)])
        ]
      }),
      restaurant({
        name: 'مشويات الباشا',
        cuisine: 'مشويات',
        description: 'كفتة وريش وشيش طاووق على الفحم، بطعم البيت الشرقي الأصيل.',
        image: '/img/grill.jpg',
        rating: 4.4,
        ratingCount: 430,
        deliveryMinutes: 40,
        deliveryFee: 25,
        minOrder: 100,
        featured: false,
        tags: ['مناسبات'],
        categories: [
          cat('المشويات', [
            item('كفتة', 120, 'كفتة لحم بلدي مشوية'), item('شيش طاووق', 130, 'صدور فراخ متبلة'),
            item('ريش ضاني', 200, 'ريش على الفحم'), item('مشكل مشاوي', 250, 'كفتة وشيش وريش')
          ]),
          cat('أطباق جانبية', [
            item('أرز', 20), item('سلطة خضراء', 15), item('طحينة', 10), item('عيش بلدي', 5)
          ]),
          cat('المشروبات', [item('عصير برتقال', 20), item('مياه', 5)])
        ]
      })
    ],
    orders: [],
    counters: { order: 1000 },
    createdAt: new Date().toISOString()
  };
}

function loadDB() {
  if (fs.existsSync(DB_FILE)) {
    try {
      db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      db.settings = db.settings || {};
      db.restaurants = db.restaurants || [];
      db.orders = db.orders || [];
      db.counters = db.counters || { order: 1000 };
      if (!db.admin) db.admin = makeAdmin(INITIAL_PASSWORD);
      return;
    } catch (err) {
      console.error('⚠️  ملف البيانات تالف، هنبدأ نسخة جديدة:', err.message);
    }
  }
  db = seedDB();
  saveDB();
}

function saveDB() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

// ---------------------------------------------------------------------------
// أدوات مساعدة
// ---------------------------------------------------------------------------
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const JSON_LIMIT = 6 * 1024 * 1024;

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > JSON_LIMIT) {
        reject(new HttpError(413, 'حجم البيانات كبير جدًا'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new HttpError(400, 'بيانات غير صالحة'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v, def = 0, min = 0, max = 1e9) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, n));
};
const bool = (v, def = false) => (typeof v === 'boolean' ? v : def);

function safeImage(v) {
  const s = str(v, 500);
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith('/img/') || s.startsWith('/uploads/')) return s;
  return '';
}

const STATUSES = ['new', 'preparing', 'delivering', 'done', 'cancelled'];

function publicSettings() {
  const s = db.settings;
  return {
    siteName: s.siteName,
    tagline: s.tagline,
    phone: s.phone,
    promoText: s.promoText,
    currency: s.currency,
    freeDeliveryOver: s.freeDeliveryOver,
    isOpen: s.isOpen,
    areas: s.areas
  };
}

function publicOrder(order) {
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    restaurantId: order.restaurantId,
    restaurantName: order.restaurantName,
    customer: order.customer,
    payment: order.payment,
    items: order.items,
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    total: order.total,
    statusHistory: order.statusHistory
  };
}

// ---------------------------------------------------------------------------
// المصادقة
// ---------------------------------------------------------------------------
function sign(exp) {
  return crypto.createHmac('sha256', SECRET).update('admin|' + exp).digest('base64url');
}

function makeToken() {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  return exp + '.' + sign(exp);
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return false;
  const [exp, sig] = token.split('.');
  if (!exp || !sig) return false;
  const expected = sign(exp);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  return Date.now() < Number(exp);
}

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  raw.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > -1) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  });
  return out;
}

function isAdmin(req) {
  const cookies = parseCookies(req);
  if (verifyToken(cookies.as_session)) return true;
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return verifyToken(auth.slice(7));
  return false;
}

function passwordOk(pw) {
  if (!pw) return false;
  // لو في باسورد رئيسي متحدد من متغيرات البيئة، اقبله دائمًا (للاسترجاع)
  if (MASTER_PASSWORD && pw === MASTER_PASSWORD) return true;
  if (!db.admin || !db.admin.salt || !db.admin.hash) return false;
  const { salt, hash } = db.admin;
  const attempt = scryptHash(pw, salt);
  const a = Buffer.from(attempt, 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const loginAttempts = new Map();
function loginAllowed(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.reset) {
    loginAttempts.set(ip, { count: 0, reset: now + 10 * 60 * 1000 });
    return true;
  }
  return entry.count < 10;
}
function loginFailed(ip) {
  const entry = loginAttempts.get(ip) || { count: 0, reset: Date.now() + 10 * 60 * 1000 };
  entry.count++;
  loginAttempts.set(ip, entry);
}

// ---------------------------------------------------------------------------
// الملفات الثابتة
// ---------------------------------------------------------------------------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

function serveFile(res, filePath, status = 200) {
  const ext = path.extname(filePath).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  let cache = 'no-cache';
  if (filePath.includes(`${path.sep}img${path.sep}`) || filePath.includes(`${path.sep}uploads${path.sep}`)) {
    cache = 'public, max-age=604800';
  }
  res.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': cache,
    'X-Content-Type-Options': 'nosniff'
  });
  fs.createReadStream(filePath)
    .on('error', () => { res.destroy(); })
    .pipe(res);
}

// روابط مطلقة للـ sitemap مع تنظيف الهيدرز
function siteBaseUrl(req) {
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
  const host = rawHost.replace(/[^a-zA-Z0-9.\-:\[\]]/g, '');
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' ? 'https' : 'http';
  return `${proto}://${host || 'localhost'}`;
}

function serveRobots(res, req) {
  const base = siteBaseUrl(req);
  res.writeHead(200, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'public, max-age=3600'
  });
  res.end(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${base}/sitemap.xml\n`);
}

function serveSitemap(res, req) {
  const base = siteBaseUrl(req);
  const urls = [`${base}/`, ...db.restaurants.map((r) => `${base}/r/${encodeURIComponent(r.id)}`)];
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((u) => `  <url><loc>${u.replace(/&/g, '&amp;')}</loc></url>`).join('\n') +
    '\n</urlset>\n';
  res.writeHead(200, {
    'Content-Type': 'application/xml; charset=utf-8',
    'Cache-Control': 'public, max-age=3600'
  });
  res.end(xml);
}

function tryStatic(res, pathname) {  let rel = decodeURIComponent(pathname).replace(/^\/+/, '');
  if (!rel) rel = 'index.html';
  const filePath = path.resolve(PUBLIC_DIR, rel);
  if (!filePath.startsWith(PUBLIC_DIR + path.sep) && filePath !== PUBLIC_DIR) return false;
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return false;
  } catch {
    return false;
  }
  serveFile(res, filePath);
  return true;
}

function serveUpload(res, pathname) {
  let rel;
  try {
    rel = decodeURIComponent(pathname.slice('/uploads/'.length));
  } catch {
    return sendJson(res, 400, { error: 'مسار غير صالح' });
  }
  const filePath = path.resolve(UPLOAD_DIR, rel);
  if (!filePath.startsWith(UPLOAD_DIR + path.sep)) {
    return sendJson(res, 404, { error: 'غير موجود' });
  }
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return sendJson(res, 404, { error: 'غير موجود' });
  } catch {
    return sendJson(res, 404, { error: 'غير موجود' });
  }
  serveFile(res, filePath);
}

// ---------------------------------------------------------------------------
// عمليات المطاعم والأصناف
// ---------------------------------------------------------------------------
function findRestaurant(id) {
  return db.restaurants.find((r) => r.id === id);
}

function findItem(restaurant, itemId) {
  for (const category of restaurant.categories) {
    const idx = category.items.findIndex((i) => i.id === itemId);
    if (idx > -1) return { category, item: category.items[idx], index: idx };
  }
  return null;
}

function normalizeRestaurant(input, existing) {
  const name = str(input.name, 80);
  if (!name) throw new HttpError(400, 'اسم المطعم مطلوب');
  const cuisine = str(input.cuisine, 40) || 'مطعم';
  const tags = Array.isArray(input.tags)
    ? input.tags.map((t) => str(t, 24)).filter(Boolean).slice(0, 4)
    : String(input.tags || '').split(',').map((t) => str(t, 24)).filter(Boolean).slice(0, 4);
  return {
    id: existing ? existing.id : uid('rs_'),
    name,
    cuisine,
    description: str(input.description, 400),
    image: safeImage(input.image),
    rating: Math.round(num(input.rating, 4.5, 0, 5) * 10) / 10,
    ratingCount: Math.round(num(input.ratingCount, 0, 0, 1e7)),
    deliveryMinutes: Math.round(num(input.deliveryMinutes, 30, 5, 240)),
    deliveryFee: Math.round(num(input.deliveryFee, 0, 0, 10000)),
    minOrder: Math.round(num(input.minOrder, 0, 0, 100000)),
    isOpen: bool(input.isOpen, true),
    featured: bool(input.featured, false),
    tags,
    categories: existing ? existing.categories : []
  };
}

function normalizeItem(input) {
  const name = str(input.name, 80);
  if (!name) throw new HttpError(400, 'اسم الصنف مطلوب');
  const price = Math.round(num(input.price, -1, 0, 1000000));
  if (price < 0) throw new HttpError(400, 'سعر الصنف غير صالح');
  return {
    name,
    description: str(input.description, 300),
    price,
    image: safeImage(input.image),
    available: bool(input.available, true)
  };
}

// ---------------------------------------------------------------------------
// مسارات الـ API
// ---------------------------------------------------------------------------
async function handleApi(req, res, url) {
  const method = req.method;
  const pathname = url.pathname;
  const parts = pathname.split('/').filter(Boolean); // ['api', ...]
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || 'unknown';

  // --- تسجيل الدخول ---
  if (method === 'POST' && pathname === '/api/admin/login') {
    if (!loginAllowed(ip)) throw new HttpError(429, 'محاولات كثيرة، جرّب بعد 10 دقايق');
    const body = await readBody(req);
    if (!passwordOk(body.password)) {
      loginFailed(ip);
      throw new HttpError(401, 'الباسورد غلط');
    }
    loginAttempts.delete(ip);
    const secure = String(req.headers['x-forwarded-proto'] || '').includes('https');
    res.setHeader(
      'Set-Cookie',
      `as_session=${encodeURIComponent(makeToken())}; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800${secure ? '; Secure' : ''}`
    );
    return sendJson(res, 200, { ok: true, isDefaultPassword: !!db.admin.isDefault });
  }

  if (method === 'POST' && pathname === '/api/admin/logout') {
    res.setHeader('Set-Cookie', 'as_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
    return sendJson(res, 200, { ok: true });
  }

  if (method === 'GET' && pathname === '/api/admin/me') {
    return sendJson(res, 200, { authed: isAdmin(req), isDefaultPassword: !!(isAdmin(req) && db.admin.isDefault) });
  }

  // --- فحص حالة السيرفر (للاستضافات) ---
  if (method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, uptime: Math.round(process.uptime()) });
  }

  // --- بيانات الموقع العامة ---
  if (method === 'GET' && pathname === '/api/bootstrap') {    const restaurants = [...db.restaurants]
      .sort((a, b) => (b.featured === true) - (a.featured === true) || b.rating - a.rating)
      .map((r) => ({ ...r, categories: r.categories.map((c) => ({ ...c, items: c.items.filter((i) => i.available) })) }));
    return sendJson(res, 200, { settings: publicSettings(), restaurants });
  }

  // --- إنشاء طلب ---
  if (method === 'POST' && pathname === '/api/orders') {
    if (!db.settings.isOpen) throw new HttpError(400, 'المطعم مقفول حاليًا، جرّب بعدين');
    const body = await readBody(req);
    const restaurant = findRestaurant(body.restaurantId);
    if (!restaurant) throw new HttpError(404, 'المطعم غير موجود');
    if (!restaurant.isOpen) throw new HttpError(400, 'المطعم مقفول حاليًا');

    const items = [];
    for (const line of Array.isArray(body.items) ? body.items : []) {
      const found = findItem(restaurant, line.id);
      if (!found || !found.item.available) continue;
      const qty = Math.max(1, Math.min(20, Math.round(num(line.qty, 1, 1, 20))));
      items.push({ id: found.item.id, name: found.item.name, price: found.item.price, qty });
    }
    if (!items.length) throw new HttpError(400, 'السلة فاضية');

    const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
    if (subtotal < restaurant.minOrder) {
      throw new HttpError(400, `أقل قيمة للطلب من ${restaurant.name} هي ${restaurant.minOrder} ${db.settings.currency}`);
    }
    const freeOver = num(db.settings.freeDeliveryOver, 0, 0);
    const deliveryFee = freeOver > 0 && subtotal >= freeOver ? 0 : restaurant.deliveryFee;
    const total = subtotal + deliveryFee;

    const c = body.customer || {};
    const customer = {
      name: str(c.name, 60),
      phone: str(c.phone, 20),
      area: str(c.area, 60),
      address: str(c.address, 300),
      notes: str(c.notes, 300)
    };
    if (customer.name.length < 2) throw new HttpError(400, 'اكتب اسمك بالكامل');
    if (!/^[0-9+\s-]{8,15}$/.test(customer.phone)) throw new HttpError(400, 'رقم الموبايل غير صحيح');
    if (!customer.area) throw new HttpError(400, 'اختار المنطقة');
    if (customer.address.length < 5) throw new HttpError(400, 'اكتب العنوان بالتفصيل');

    const payment = body.payment === 'card' ? 'card' : 'cash';
    db.counters.order = num(db.counters.order, 1000, 1000) + 1;
    const now = new Date().toISOString();
    const order = {
      id: uid('ord_') + crypto.randomBytes(3).toString('hex'),
      number: 'ORD-' + db.counters.order,
      createdAt: now,
      updatedAt: now,
      status: 'new',
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      restaurantImage: restaurant.image,
      customer,
      payment,
      items,
      subtotal,
      deliveryFee,
      total,
      currency: db.settings.currency,
      statusHistory: [{ status: 'new', at: now }]
    };
    db.orders.unshift(order);
    saveDB();
    return sendJson(res, 201, { order: publicOrder(order) });
  }

  // --- تتبع طلب ---
  if (method === 'GET' && parts.length === 3 && parts[0] === 'api' && parts[1] === 'orders') {
    const order = db.orders.find((o) => o.id === parts[2]);
    if (!order) throw new HttpError(404, 'الطلب غير موجود');
    return sendJson(res, 200, { order: publicOrder(order) });
  }

  // --- باقي المسارات تحتاج تسجيل دخول ---
  if (!pathname.startsWith('/api/admin/')) {
    throw new HttpError(404, 'غير موجود');
  }
  if (!isAdmin(req)) throw new HttpError(401, 'لازم تسجل دخول الأول');

  if (method === 'GET' && pathname === '/api/admin/data') {
    return sendJson(res, 200, {
      settings: db.settings,
      restaurants: db.restaurants,
      orders: db.orders,
      isDefaultPassword: !!db.admin.isDefault
    });
  }

  if (method === 'PUT' && pathname === '/api/admin/settings') {
    const body = await readBody(req);
    const s = db.settings;
    if (body.siteName !== undefined) s.siteName = str(body.siteName, 60) || 'ع السريع';
    if (body.tagline !== undefined) s.tagline = str(body.tagline, 120);
    if (body.phone !== undefined) s.phone = str(body.phone, 30);
    if (body.promoText !== undefined) s.promoText = str(body.promoText, 200);
    if (body.currency !== undefined) s.currency = str(body.currency, 10) || 'ج.م';
    if (body.freeDeliveryOver !== undefined) s.freeDeliveryOver = Math.round(num(body.freeDeliveryOver, 0, 0, 100000));
    if (body.isOpen !== undefined) s.isOpen = bool(body.isOpen, true);
    if (body.areas !== undefined) {
      const areas = (Array.isArray(body.areas) ? body.areas : String(body.areas).split(/[,\n،]/))
        .map((a) => str(a, 40)).filter(Boolean).slice(0, 40);
      if (areas.length) s.areas = areas;
    }
    saveDB();
    return sendJson(res, 200, { settings: s });
  }

  if (method === 'POST' && pathname === '/api/admin/password') {
    const body = await readBody(req);
    if (!passwordOk(body.current)) throw new HttpError(400, 'الباسورد الحالي غلط');
    const next = str(body.next, 100);
    if (next.length < 6) throw new HttpError(400, 'الباسورد الجديد لازم 6 حروف على الأقل');
    db.admin = { ...makeAdmin(next), isDefault: false };
    saveDB();
    return sendJson(res, 200, { ok: true });
  }

  // رفع صورة (data URL)
  if (method === 'POST' && pathname === '/api/admin/upload') {
    const body = await readBody(req);
    const match = /^data:(image\/(jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(body.dataUrl || ''));
    if (!match) throw new HttpError(400, 'صيغة الصورة غير مدعومة');
    const buffer = Buffer.from(match[3], 'base64');
    if (buffer.length > 3 * 1024 * 1024) throw new HttpError(400, 'الصورة أكبر من 3 ميجا');
    const ext = match[2] === 'jpeg' ? 'jpg' : match[2];
    const filename = `img_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
    fs.writeFileSync(path.join(UPLOAD_DIR, filename), buffer);
    return sendJson(res, 200, { url: '/uploads/' + filename });
  }

  // نسخة احتياطية
  if (method === 'GET' && pathname === '/api/admin/backup') {
    const body = JSON.stringify(db, null, 2);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="3al-saree3-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      'Cache-Control': 'no-store'
    });
    return res.end(body);
  }

  if (method === 'POST' && pathname === '/api/admin/restore') {
    const body = await readBody(req);
    if (!body || !body.settings || !Array.isArray(body.restaurants) || !Array.isArray(body.orders)) {
      throw new HttpError(400, 'ملف النسخة الاحتياطية غير صالح');
    }
    const admin = db.admin;
    db = body;
    db.admin = admin;
    db.counters = db.counters || { order: 1000 };
    db.orders = db.orders || [];
    db.restaurants = db.restaurants || [];
    saveDB();
    return sendJson(res, 200, { ok: true });
  }

  // --- إدارة المطاعم ---
  if (pathname === '/api/admin/restaurants' && method === 'POST') {
    const body = await readBody(req);
    const restaurant = normalizeRestaurant(body, null);
    db.restaurants.unshift(restaurant);
    saveDB();
    return sendJson(res, 201, { restaurant });
  }

  if (parts.length >= 4 && parts[2] === 'restaurants') {
    const restaurant = findRestaurant(parts[3]);
    if (!restaurant) throw new HttpError(404, 'المطعم غير موجود');

    if (method === 'PUT' && parts.length === 4) {
      const body = await readBody(req);
      const updated = normalizeRestaurant(body, restaurant);
      Object.assign(restaurant, updated);
      saveDB();
      return sendJson(res, 200, { restaurant });
    }

    if (method === 'DELETE' && parts.length === 4) {
      db.restaurants = db.restaurants.filter((r) => r.id !== restaurant.id);
      saveDB();
      return sendJson(res, 200, { ok: true });
    }

    // أقسام المنيو
    if (method === 'POST' && parts.length === 5 && parts[4] === 'categories') {
      const body = await readBody(req);
      const name = str(body.name, 60);
      if (!name) throw new HttpError(400, 'اسم القسم مطلوب');
      if (restaurant.categories.some((c) => c.name === name)) throw new HttpError(400, 'القسم موجود بالفعل');
      const category = { id: uid('ct_'), name, items: [] };
      restaurant.categories.push(category);
      saveDB();
      return sendJson(res, 201, { category });
    }

    if (method === 'DELETE' && parts.length === 6 && parts[4] === 'categories') {
      restaurant.categories = restaurant.categories.filter((c) => c.id !== parts[5]);
      saveDB();
      return sendJson(res, 200, { ok: true });
    }

    // الأصناف
    if (method === 'POST' && parts.length === 5 && parts[4] === 'items') {
      const body = await readBody(req);
      const data = normalizeItem(body);
      const catName = str(body.category, 60);
      let category = restaurant.categories.find((c) => c.name === catName);
      if (!category) {
        category = { id: uid('ct_'), name: catName || 'أصناف أخرى', items: [] };
        restaurant.categories.push(category);
      }
      const newItem = { id: uid('it_'), ...data };
      category.items.push(newItem);
      saveDB();
      return sendJson(res, 201, { item: newItem, category });
    }

    if (parts.length === 6 && parts[4] === 'items') {
      const found = findItem(restaurant, parts[5]);
      if (!found) throw new HttpError(404, 'الصنف غير موجود');

      if (method === 'PUT') {
        const body = await readBody(req);
        const data = normalizeItem({ ...found.item, ...body });
        const catName = str(body.category, 60);
        if (catName && catName !== found.category.name) {
          found.category.items.splice(found.index, 1);
          let category = restaurant.categories.find((c) => c.name === catName);
          if (!category) {
            category = { id: uid('ct_'), name: catName, items: [] };
            restaurant.categories.push(category);
          }
          category.items.push({ ...found.item, ...data });
        } else {
          Object.assign(found.item, data);
        }
        saveDB();
        return sendJson(res, 200, { ok: true });
      }

      if (method === 'DELETE') {
        found.category.items.splice(found.index, 1);
        if (found.category.items.length === 0 && restaurant.categories.length > 1) {
          restaurant.categories = restaurant.categories.filter((c) => c.id !== found.category.id);
        }
        saveDB();
        return sendJson(res, 200, { ok: true });
      }
    }
  }

  // --- إدارة الطلبات ---
  if (method === 'PATCH' && parts.length === 4 && parts[1] === 'admin' && parts[2] === 'orders') {
    const order = db.orders.find((o) => o.id === parts[3]);
    if (!order) throw new HttpError(404, 'الطلب غير موجود');
    const body = await readBody(req);
    if (!STATUSES.includes(body.status)) throw new HttpError(400, 'حالة غير معروفة');
    order.status = body.status;
    order.updatedAt = new Date().toISOString();
    order.statusHistory = order.statusHistory || [];
    order.statusHistory.push({ status: body.status, at: order.updatedAt });
    saveDB();
    return sendJson(res, 200, { order });
  }

  if (method === 'DELETE' && parts.length === 4 && parts[1] === 'admin' && parts[2] === 'orders') {
    db.orders = db.orders.filter((o) => o.id !== parts[3]);
    saveDB();
    return sendJson(res, 200, { ok: true });
  }

  throw new HttpError(404, 'غير موجود');
}

// ---------------------------------------------------------------------------
// السيرفر
// ---------------------------------------------------------------------------
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'self'"
  );

  if (req.method === 'OPTIONS') {
    res.writeHead(204, { Allow: 'GET, POST, PUT, PATCH, DELETE, OPTIONS' });
    return res.end();
  }

  if (req.method === 'GET' && url.pathname === '/robots.txt') return serveRobots(res, req);
  if (req.method === 'GET' && url.pathname === '/sitemap.xml') return serveSitemap(res, req);

  if (url.pathname.startsWith('/api/')) {
    handleApi(req, res, url)
      .catch((err) => {
        if (res.headersSent) return;
        if (err instanceof HttpError) return sendJson(res, err.status, { error: err.message });
        console.error('خطأ غير متوقع:', err);
        sendJson(res, 500, { error: 'حصل خطأ في السيرفر، جرّب تاني' });
      });
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, 405, { error: 'طريقة غير مدعومة' });
  }

  if (url.pathname.startsWith('/uploads/')) {
    return serveUpload(res, url.pathname);
  }

  if (tryStatic(res, url.pathname)) return;

  const acceptsHtml = String(req.headers.accept || '').includes('text/html');
  const hasExt = path.extname(url.pathname) !== '';
  if (acceptsHtml || !hasExt) {
    return serveFile(res, path.join(PUBLIC_DIR, 'index.html'));
  }
  sendJson(res, 404, { error: 'غير موجود' });
});

loadDB();

let serverLogged = false;

function startServer(port, remainingTries) {
  server.once('error', (err) => {
    if (err.code !== 'EADDRINUSE') throw err;
    if (remainingTries > 0) {
      console.warn(`  ⚠️  المنفذ ${port} مشغول، بجرّب ${port + 1}...`);
      server.removeAllListeners('listening');
      startServer(port + 1, remainingTries - 1);
      return;
    }
    console.error(`  ❌ المنفذ ${port} مشغول ومعرفتش ألاقي منفذ فاضي.`);
    console.error('     جرّب تشغّل بمنفذ تاني:  set PORT=3300  ثم  npm start');
    process.exit(1);
  });

  server.listen(port, () => {
    if (serverLogged) return;
    serverLogged = true;
    const actual = server.address().port;
    console.log('');
    console.log('  ⚡  ع السريع شغّال على: http://localhost:' + actual);
    console.log('  🔐  لوحة التحكم:      http://localhost:' + actual + '/admin');
    if (!process.env.ADMIN_PASSWORD) {
      console.log('  🔑  الباسورد الافتراضي: admin123 (غيّره من إعدادات لوحة التحكم)');
    }
    console.log('');
  });
}

// لو المنفذ الافتراضي مشغول (مثلًا مشروع تاني شغّال عليه) بنجرّب اللي بعده
startServer(PORT, process.env.PORT ? 0 : 10);

process.on('SIGTERM', () => server.close(() => process.exit(0)));
process.on('SIGINT', () => server.close(() => process.exit(0)));
