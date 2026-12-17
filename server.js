const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const { MongoClient } = require('mongodb');

const root = __dirname;
const seedFile = path.join(root, 'data', 'products.json');
const mime = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml' };

function loadLocalEnv() {
  const envFile = path.join(root, '.env');
  if (!fs.existsSync(envFile)) return;
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || match[1] in process.env) continue;
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(Buffer.isBuffer(body) || typeof body === 'string' ? body : JSON.stringify(body));
}

function escapeRegex(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function xmlEscape(value) { return String(value || '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;' })[char]); }

function productIllustration(product) {
  const artwork = {
    'Christmas Trees':['🎄','#dce7d6','#344b3a'], 'Tree Ornaments':['🔴','#f1ded4','#984b40'],
    'Tree Toppers & Skirts':['⭐','#f1e6c9','#a17f42'], 'Lights':['💡','#eee3c3','#b28b39'],
    'Wreaths & Garlands':['🌿','#dce8d9','#3f654a'], 'Indoor Decorations':['🏠','#e6dfd2','#82634b'],
    'Stockings & Gift Wrap':['🎁','#f0dcd4','#a4463f'], 'Table & Kitchen':['🍽️','#e4e9e4','#667a70'],
    'Party Supplies':['🎈','#eaddeb','#806183'], 'Candles & Fragrance':['🕯️','#ede4d4','#ad784f'],
    'DIY & Crafts':['✂️','#dfe5eb','#5e7184']
  };
  const [icon, pale, accent] = artwork[product.category] || ['🎁','#e8e0d2','#9c5145'];
  const title = xmlEscape(product.name);
  const category = xmlEscape(product.category.toUpperCase());
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 760"><defs><linearGradient id="paper" x2="0" y2="1"><stop stop-color="${pale}"/><stop offset="1" stop-color="#f8f4ec"/></linearGradient><radialGradient id="halo"><stop stop-color="#fff" stop-opacity=".78"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><filter id="shadow" x="-.4" y="-.4" width="1.8" height="1.8"><feDropShadow dx="0" dy="18" stdDeviation="18" flood-color="${accent}" flood-opacity=".22"/></filter></defs><path fill="url(#paper)" d="M0 0h640v760H0z"/><circle cx="320" cy="302" r="230" fill="url(#halo)"/><circle cx="320" cy="300" r="153" fill="none" stroke="${accent}" stroke-opacity=".13"/><circle cx="320" cy="300" r="128" fill="none" stroke="${accent}" stroke-opacity=".16" stroke-dasharray="2 12"/><g filter="url(#shadow)"><circle cx="320" cy="298" r="104" fill="#fff" fill-opacity=".72"/><text x="320" y="348" text-anchor="middle" font-size="128">${icon}</text></g><path d="M74 536h492" stroke="${accent}" stroke-opacity=".28"/><text x="320" y="578" text-anchor="middle" font-family="Georgia,serif" font-size="22" fill="#344238">${title}</text><text x="320" y="619" text-anchor="middle" font-family="Arial,sans-serif" font-size="12" letter-spacing="3" fill="${accent}">${category}</text><text x="320" y="691" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" letter-spacing="2" fill="#8b8c80">WINTER HOUSE · AMAZON INDIA FIND</text></svg>`;
}

async function main() {
  loadLocalEnv();
  const uri = process.env.MONGODB_URI;
  const client = uri ? new MongoClient(uri, { serverSelectionTimeoutMS: 10000 }) : null;
  let products;
  let databaseMode = 'MongoDB Atlas';
  try {
    if (!client) throw new Error('MONGODB_URI is not set');
    await client.connect();
    products = client.db(process.env.MONGODB_DB || 'winter_house').collection('products');
    await products.createIndex({ id: 1 }, { unique: true });
    if (await products.estimatedDocumentCount() === 0) {
      const seedProducts = JSON.parse(fs.readFileSync(seedFile, 'utf8'));
      await products.insertMany(seedProducts);
      console.log(`Seeded ${seedProducts.length} products into MongoDB.`);
    }
  } catch (error) {
    databaseMode = 'local catalog (Atlas unavailable)';
    await client?.close().catch(() => {});
    const starter = JSON.parse(fs.readFileSync(seedFile, 'utf8'));
    const imported = JSON.parse(fs.readFileSync(path.join(root, 'data', 'amazon-products.json'), 'utf8'));
    const winterhouseFile = path.join(root, 'data', 'winterhouse-gifts.json');
    const winterhouseGifts = fs.existsSync(winterhouseFile) ? JSON.parse(fs.readFileSync(winterhouseFile, 'utf8')) : [];
    const artworkIds = { 'Christmas Trees':[6273487,6249737,29693547], 'Tree Ornaments':[41666639,10552537,10640765,14567731,10684885,1672337], 'Tree Toppers & Skirts':[14567731,6273487,6218705], Lights:[1400136,6284015,30508342,1764091], 'Wreaths & Garlands':[6218705,6174679,6315163], 'Indoor Decorations':[6102510,6176850,35364429], 'Stockings & Gift Wrap':[6305608,5272213,35216606], 'Table & Kitchen':[6279165,6607376,5708885,14631727], 'Party Supplies':[35216606,6176850,6212471], 'Candles & Fragrance':[6106028,6174679,6279165], 'DIY & Crafts':[19364674,5272213,6176850] };
    const categoryIndexes = new Map();
    products = [...starter, ...winterhouseGifts, ...imported.map(item => {
      const index = categoryIndexes.get(item.category) || 0;
      categoryIndexes.set(item.category, index + 1);
      const ids = artworkIds[item.category] || [6212471];
      const photoId = ids[index % ids.length];
      return { ...item, image:`https://images.pexels.com/photos/${photoId}/pexels-photo-${photoId}.jpeg?auto=compress&cs=tinysrgb&w=900`, price:null, oldPrice:null, tag:'AMAZON INDIA' };
    })];
    console.warn(`MongoDB unavailable; serving ${products.length} catalog items locally.`);
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    try {
      if (url.pathname === '/api/health' && req.method === 'GET') {
        return send(res, 200, { status: 'ok', database: databaseMode });
      }
      const imageMatch = url.pathname.match(/^\/api\/images\/(\d+)\.svg$/);
      if (imageMatch && req.method === 'GET') {
        const product = Array.isArray(products) ? products.find(item => item.id === Number(imageMatch[1])) : await products.findOne({ id: Number(imageMatch[1]) }, { projection: { _id: 0, id: 1, name: 1, category: 1 } });
        return product ? send(res, 200, productIllustration(product), 'image/svg+xml; charset=utf-8') : send(res, 404, 'Not found', 'text/plain; charset=utf-8');
      }
      if (url.pathname === '/api/categories' && req.method === 'GET') {
        const categories = Array.isArray(products)
          ? [...products.reduce((map, item) => map.set(item.category, (map.get(item.category) || 0) + 1), new Map())].map(([name, count]) => ({ name, count }))
          : await products.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }, { $sort: { _id: 1 } }]).toArray();
        return send(res, 200, Array.isArray(products) ? categories : categories.map(item => ({ name: item._id, count: item.count })));
      }
      if (url.pathname === '/api/products' && req.method === 'GET') {
        const q = (url.searchParams.get('q') || '').trim();
        const category = url.searchParams.get('category') || 'All gifts';
        const audience = (url.searchParams.get('audience') || '').trim();
        const filter = {};
        if (category !== 'All gifts') filter.category = category;
        if (audience) filter.audience = audience;
        if (q) {
          const search = new RegExp(escapeRegex(q.slice(0, 100)), 'i');
          filter.$or = [{ name: search }, { description: search }, { category: search }, { audience: search }];
        }
        const items = Array.isArray(products)
          ? products.filter(item => (category === 'All gifts' || item.category === category) && (!audience || item.audience === audience) && (!q || new RegExp(escapeRegex(q.slice(0, 100)), 'i').test(`${item.name} ${item.description || ''} ${item.category} ${item.audience || ''}`)))
          : await products.find(filter, { projection: { _id: 0 } }).sort({ id: 1 }).toArray();
        return send(res, 200, items);
      }
      if (url.pathname.startsWith('/api/products/') && req.method === 'GET') {
        const id = Number(url.pathname.split('/').pop());
        if (!Number.isInteger(id)) return send(res, 400, { error: 'Invalid gift id.' });
        const product = Array.isArray(products) ? products.find(item => item.id === id) : await products.findOne({ id }, { projection: { _id: 0 } });
        return product ? send(res, 200, product) : send(res, 404, { error: 'Gift not found.' });
      }
      if (url.pathname.startsWith('/api/')) return send(res, 404, { error: 'API route not found.' });

      let requested;
      try {
        requested = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
      } catch {
        return send(res, 400, 'Bad request', 'text/plain; charset=utf-8');
      }
      const file = path.resolve(root, `.${requested}`);
      if (!file.startsWith(root + path.sep)) return send(res, 403, 'Forbidden', 'text/plain; charset=utf-8');
      fs.readFile(file, (err, content) => err ? send(res, 404, 'Not found', 'text/plain; charset=utf-8') : send(res, 200, content, mime[path.extname(file)] || 'application/octet-stream'));
    } catch (error) {
      console.error('Request failed:', error.message);
      if (!res.headersSent) send(res, 500, { error: 'The request could not be completed.' });
    }
  });

  const port = Number(process.env.PORT || 3000);
  server.listen(port, '127.0.0.1', () => console.log(`Winter House is ready at http://localhost:${port}`));
  const close = async () => {
    server.close(async () => { await client?.close().catch(() => {}); process.exit(0); });
  };
  process.once('SIGINT', close);
  process.once('SIGTERM', close);
}

main().catch(error => {
  console.error(`Could not start Winter House: ${error.message}`);
  console.error('Check the Atlas IP access list, database user, and MONGODB_URI in .env.');
  process.exit(1);
});
