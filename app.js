const AFFILIATE_CONFIG = Object.freeze({
  storeId: 'winterhouse',
  tag: 'winterhouse-21',
  allowedHosts: ['www.amazon.in', 'amazon.in', 'amzn.in', 'www.amazon.com', 'amazon.com']
});
const PAGE_SIZE = 16;

const PEXELS_FALLBACK = {
  'Christmas Trees': [6273487, 6249737, 29693547],
  'Tree Ornaments': [41666639, 10552537, 10640765, 14567731, 10684885, 1672337],
  'Tree Toppers & Skirts': [14567731, 6273487, 6218705],
  'Lights': [1400136, 6284015, 30508342, 1764091],
  'Wreaths & Garlands': [6218705, 6174679, 6315163],
  'Indoor Decorations': [6102510, 6176850, 35364429],
  'Stockings & Gift Wrap': [6305608, 5272213, 35216606],
  'Table & Kitchen': [6279165, 6607376, 5708885, 14631727],
  'Party Supplies': [35216606, 6176850, 6212471],
  'Candles & Fragrance': [6106028, 6174679, 6279165],
  'DIY & Crafts': [19364674, 5272213, 6176850]
};

const INFO_PAGES = {
  about: {
    eyebrow: 'ABOUT WINTER HOUSE',
    title: 'Thoughtful things, given well.',
    body: `<p>Winter House is an independent Christmas gift discovery boutique built around a simple idea: the best gifts feel personal, unhurried, and genuinely chosen for the person receiving them.</p>
      <p>Rather than overwhelming you with endless marketplace pages, we organize gifts by personality and mood—from quiet self-care rituals to nostalgic keepsakes and cozy home finds.</p>`
  },
  disclosure: {
    eyebrow: 'AFFILIATE DISCLOSURE',
    title: 'How Winter House is supported.',
    body: `<p>Winter House participates in the Amazon Associates Program (Store ID: <code>${AFFILIATE_CONFIG.storeId}</code>), an affiliate advertising program designed to provide a means for sites to earn advertising fees by linking to Amazon.in.</p>
      <p><strong>As an Amazon Associate, Winter House earns from qualifying purchases.</strong> Clicking an Amazon link and making a purchase comes at no additional cost to you.</p>
      <p>We never fabricate prices, availability, or customer ratings. When a live price is not verified in our catalog, we direct you straight to Amazon India so you can check the current listing before buying.</p>`
  },
  privacy: {
    eyebrow: 'PRIVACY POLICY',
    title: 'Your privacy at Winter House.',
    body: `<p>Your shopping bag is stored locally in your browser via <code>localStorage</code> and is never transmitted to a remote server.</p>
      <p>If you click an external Amazon India link, Amazon’s own privacy notice and cookie policy apply on their website.</p>
      <p>We do not sell or share personal browsing data with third parties.</p>`
  },
  terms: {
    eyebrow: 'TERMS & CONDITIONS',
    title: 'Using this gift guide.',
    body: `<p>Winter House is a curated gift discovery guide. Product prices, stock availability, shipping timelines, and warranties for linked items are governed by the respective retailer (such as Amazon India) at the time of purchase.</p>
      <p>The on-site shopping bag is a wishlist and demo preview tool and does not process payments directly.</p>`
  },
  contact: {
    eyebrow: 'CONTACT',
    title: 'Get in touch with Winter House.',
    body: `<p>Have a gift suggestion, spotted a broken link, or have a question about our affiliate disclosure?</p>
      <p>You can reach us directly through the project’s repository or storefront channel where Winter House is hosted.</p>`
  }
};

const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
const grid = document.querySelector('#product-grid');
grid.addEventListener('error', e => {
  if (e.target instanceof HTMLImageElement) {
    e.target.onerror = null;
    e.target.src = '/images/gift.svg';
  }
}, true);

const searchInput = document.querySelector('#product-search');
const sortSelect = document.querySelector('#sort-products');
const filterRow = document.querySelector('#filter-row');
const resultsSummary = document.querySelector('#results-summary');
const clearFiltersBtn = document.querySelector('#clear-filters');
const loadMoreWrap = document.querySelector('#load-more-wrap');
const loadMoreBtn = document.querySelector('#load-more-btn');

let products = [];
const productCache = new Map();
let localCatalogPromise = null;
let activeCategory = 'All gifts';
let activeAudience = '';
let visibleCount = PAGE_SIZE;
let cart = {};
try { cart = JSON.parse(localStorage.getItem('winter-house-cart') || '{}') || {}; } catch { cart = {}; }
let toastTimer;
let loadRequestId = 0;

function toast(message) {
  const el = document.querySelector('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

function persistCart() {
  localStorage.setItem('winter-house-cart', JSON.stringify(cart));
  renderCart();
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function amazonHref(product) {
  try {
    const url = new URL(product?.amazonUrl || '');
    if (url.protocol !== 'https:' || !AFFILIATE_CONFIG.allowedHosts.includes(url.hostname)) return null;
    if ((url.hostname.includes('amazon.in') || url.hostname.includes('amazon.com')) && !url.searchParams.has('tag')) {
      url.searchParams.set('tag', AFFILIATE_CONFIG.tag);
    }
    return url.href;
  } catch {
    return null;
  }
}

function displayPrice(product) {
  return product.price == null ? 'Check price on Amazon' : money(product.price);
}

function cardSummary(product) {
  if (product.description) return product.description;
  return `Curated ${product.category.toLowerCase()} gift idea on Amazon India.`;
}

async function fetchJsonStrict(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  const contentType = res.headers.get('content-type') || '';
  if (!res.ok || !contentType.includes('application/json')) {
    throw new Error(`Unexpected response from ${url}`);
  }
  return res.json();
}

async function fetchLocalCatalog() {
  if (!localCatalogPromise) {
    localCatalogPromise = (async () => {
      const [starterRes, winterhouseRes, amazonRes] = await Promise.allSettled([
        fetchJsonStrict('/data/products.json'),
        fetchJsonStrict('/data/winterhouse-gifts.json'),
        fetchJsonStrict('/data/amazon-products.json')
      ]);
      const starter = starterRes.status === 'fulfilled' && Array.isArray(starterRes.value) ? starterRes.value : [];
      const winterhouse = winterhouseRes.status === 'fulfilled' && Array.isArray(winterhouseRes.value) ? winterhouseRes.value : [];
      const imported = amazonRes.status === 'fulfilled' && Array.isArray(amazonRes.value) ? amazonRes.value : [];
      const categoryIndexes = new Map();
      const mappedImported = imported.map(item => {
        const index = categoryIndexes.get(item.category) || 0;
        categoryIndexes.set(item.category, index + 1);
        const ids = PEXELS_FALLBACK[item.category] || [6212471];
        const photoId = ids[index % ids.length];
        return {
          ...item,
          image: item.image || `https://images.pexels.com/photos/${photoId}/pexels-photo-${photoId}.jpeg?auto=compress&cs=tinysrgb&w=900`,
          price: item.price ?? null,
          oldPrice: item.oldPrice ?? null,
          tag: item.tag || 'AMAZON INDIA'
        };
      });
      const combined = [...starter, ...winterhouse, ...mappedImported];
      if (!combined.length) throw new Error('No catalog data available');
      return combined;
    })();
  }
  return localCatalogPromise;
}

function updateFilterUi() {
  const hasFilters = activeCategory !== 'All gifts' || Boolean(activeAudience) || searchInput.value.trim().length > 0 || sortSelect.value !== 'featured';
  clearFiltersBtn?.classList.toggle('hidden', !hasFilters);
  document.querySelectorAll('.collection-pill').forEach(btn => {
    const isActive = (btn.dataset.collection && btn.dataset.collection === activeCategory) || (btn.dataset.audience && btn.dataset.audience === activeAudience);
    btn.classList.toggle('active', Boolean(isActive));
  });
}

function setCategory(category, shouldScroll = true) {
  activeCategory = category;
  activeAudience = '';
  visibleCount = PAGE_SIZE;
  document.querySelectorAll('.filter-chip').forEach(b => b.classList.toggle('active', b.dataset.category === category));
  if (shouldScroll) document.querySelector('#shop').scrollIntoView({ behavior: 'smooth' });
  loadProducts();
}

function setAudience(audience) {
  activeAudience = activeAudience === audience ? '' : audience;
  activeCategory = 'All gifts';
  visibleCount = PAGE_SIZE;
  document.querySelectorAll('.filter-chip').forEach(b => b.classList.toggle('active', b.dataset.category === 'All gifts'));
  loadProducts();
}

function resetAllFilters() {
  searchInput.value = '';
  sortSelect.value = 'featured';
  activeAudience = '';
  setCategory('All gifts', false);
}

async function loadCategories() {
  let categories = [];
  try {
    categories = await fetchJsonStrict('/api/categories');
  } catch {
    try {
      const catalog = await fetchLocalCatalog();
      const counts = new Map();
      for (const item of catalog) counts.set(item.category, (counts.get(item.category) || 0) + 1);
      categories = [...counts.entries()].map(([name, count]) => ({ name, count }));
    } catch {
      console.warn('Could not load gift categories.');
      return;
    }
  }
  const allCount = categories.reduce((sum, item) => sum + item.count, 0);
  filterRow.replaceChildren();
  const addChip = (label, value, count) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'filter-chip';
    button.dataset.category = value;
    button.textContent = label;
    if (count != null) {
      const tally = document.createElement('span');
      tally.textContent = count;
      button.append(tally);
    }
    if (value === activeCategory) button.classList.add('active');
    filterRow.append(button);
  };
  addChip('All the good things', 'All gifts', allCount);
  categories.forEach(item => addChip(item.name, item.name, item.count));
}

async function loadProducts() {
  const requestId = ++loadRequestId;
  updateFilterUi();
  grid.innerHTML = '<div class="loading-state">Gathering the good things…</div>';
  const query = searchInput.value.trim();
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (activeCategory !== 'All gifts') params.set('category', activeCategory);
  if (activeAudience) params.set('audience', activeAudience);

  try {
    let data;
    try {
      data = await fetchJsonStrict(`/api/products?${params}`);
    } catch {
      const catalog = await fetchLocalCatalog();
      const needle = query.toLowerCase();
      data = catalog.filter(item => {
        const matchesCat = activeCategory === 'All gifts' || item.category === activeCategory;
        const matchesAud = !activeAudience || item.audience === activeAudience;
        const matchesQuery = !needle || `${item.name} ${item.description || ''} ${item.category} ${item.audience || ''}`.toLowerCase().includes(needle);
        return matchesCat && matchesAud && matchesQuery;
      });
    }
    if (requestId !== loadRequestId) return;
    products = [...data];
    products.forEach(p => productCache.set(p.id, p));
    if (sortSelect.value === 'low') products.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    if (sortSelect.value === 'high') products.sort((a, b) => (b.price ?? -Infinity) - (a.price ?? -Infinity));
    renderProducts();
  } catch (error) {
    if (requestId !== loadRequestId) return;
    if (resultsSummary) resultsSummary.textContent = 'Could not load the gift shelf.';
    grid.innerHTML = '<div class="empty-state">The gift shelf is taking a moment. Please refresh to try again.</div>';
  }
}

function renderProducts() {
  const query = searchInput.value.trim();
  const visible = products.slice(0, visibleCount);
  if (resultsSummary) {
    const scope = activeAudience || (activeCategory === 'All gifts' ? 'all categories' : activeCategory);
    resultsSummary.textContent = query
      ? `Showing ${visible.length} of ${products.length} ${products.length === 1 ? 'gift' : 'gifts'} for “${query}” in ${scope}`
      : `Showing ${visible.length} of ${products.length} curated ${products.length === 1 ? 'gift' : 'gifts'} in ${scope}`;
  }

  if (!products.length) {
    loadMoreWrap?.classList.add('hidden');
    grid.innerHTML = `<div class="empty-state"><p>No gifts matched your search just yet.</p><button type="button" class="primary-button" id="empty-reset">Show all gifts <span>→</span></button></div>`;
    document.querySelector('#empty-reset')?.addEventListener('click', resetAllFilters);
    return;
  }

  const remaining = products.length - visible.length;
  if (loadMoreWrap && loadMoreBtn) {
    loadMoreWrap.classList.toggle('hidden', remaining <= 0);
    loadMoreBtn.textContent = `Show more gifts (${remaining} more)`;
  }

  grid.innerHTML = visible.map(p => {
    const name = escapeHtml(p.name);
    const category = escapeHtml(p.category);
    const tag = escapeHtml(p.tag || 'GIFT GUIDE');
    const summary = escapeHtml(cardSummary(p));
    const href = amazonHref(p);
    const purchase = p.price == null
      ? (href ? `<a class="amazon-link" href="${escapeHtml(href)}" target="_blank" rel="sponsored noopener noreferrer">Check price on Amazon ↗</a>` : '<span class="product-price">Check price</span>')
      : `<span class="product-price">${money(p.price)} ${p.oldPrice != null ? `<del>${money(p.oldPrice)}</del>` : ''}</span>`;
    const action = p.price == null
      ? (href ? `<a class="quick-add" href="${escapeHtml(href)}" target="_blank" rel="sponsored noopener noreferrer" aria-label="View ${name} on Amazon India">↗</a>` : '')
      : `<button type="button" class="quick-add" aria-label="Add ${name} to bag" data-add="${p.id}">+</button>`;
    return `<article class="product-card" data-id="${p.id}">
      <div class="product-image">
        <img src="${escapeHtml(p.image || '/images/gift.svg')}" alt="${name}" loading="lazy"/>
        <span class="product-tag">${tag}</span>
        ${action}
      </div>
      <div class="product-info">
        <p class="product-category">${category}</p>
        <h3 class="product-name">${name}</h3>
        <p class="product-summary">${summary}</p>
        <div class="product-bottom">${purchase}${p.rating ? `<span class="rating"><span>★</span> ${escapeHtml(p.rating)}</span>` : ''}</div>
      </div>
    </article>`;
  }).join('');

  grid.querySelectorAll('.product-card').forEach(card => card.addEventListener('click', e => {
    if (e.target.closest('[data-add],a')) return;
    openProduct(Number(card.dataset.id));
  }));
  grid.querySelectorAll('[data-add]').forEach(btn => btn.addEventListener('click', e => {
    e.stopPropagation();
    addToCart(Number(btn.dataset.add));
  }));
}

async function openProduct(id) {
  let p = productCache.get(id);
  if (!p) {
    try {
      p = await fetchJsonStrict(`/api/products/${id}`);
    } catch {
      const catalog = await fetchLocalCatalog().catch(() => []);
      p = catalog.find(item => item.id === id);
    }
    if (!p) {
      toast('Could not load gift details.');
      return;
    }
    productCache.set(id, p);
  }

  const href = amazonHref(p);
  const details = escapeHtml(p.description || `${p.name} — a thoughtful Christmas gift idea.`);
  const action = p.price == null
    ? (href ? `<a class="primary-button amazon-visit" href="${escapeHtml(href)}" target="_blank" rel="sponsored noopener noreferrer">See current Amazon listings <span>↗</span></a>` : '<p>Amazon listing unavailable.</p>')
    : `<button type="button" class="primary-button modal-add" data-add="${p.id}">Add a little joy to the bag <span>＋</span></button>${href ? `<p class="modal-affiliate-row"><a class="amazon-link" href="${escapeHtml(href)}" target="_blank" rel="sponsored noopener noreferrer">Shop on Amazon India ↗</a></p>` : ''}`;
  const reviews = p.rating ? `<p class="rating"><span>★</span> ${escapeHtml(p.rating)}${p.reviews ? ` · ${escapeHtml(p.reviews)} lovely reviews` : ''}</p>` : '';
  const price = p.price == null
    ? '<p class="modal-price">Price varies — check Amazon India for the current listing.</p>'
    : `<p class="modal-price">${money(p.price)} ${p.oldPrice != null ? `<del>${money(p.oldPrice)}</del>` : ''}</p>`;

  document.querySelector('#modal-content').innerHTML = `<div class="modal-detail">
    <img src="${escapeHtml(p.image || '/images/gift.svg')}" alt="${escapeHtml(p.name)}"/>
    <div>
      <p class="eyebrow">${escapeHtml(p.tag || 'GIFT GUIDE')}</p>
      <p class="product-category">${escapeHtml(p.category)}</p>
      <h2>${escapeHtml(p.name)}</h2>
      <p>${details}</p>
      ${reviews}
      ${price}
      ${action}
    </div>
  </div>`;
  document.querySelector('#modal-backdrop').classList.add('open');
  document.body.classList.add('no-scroll');
  document.querySelector('.modal-add')?.addEventListener('click', () => { addToCart(id); closeModal(); });
}

function openInfoModal(key) {
  const page = INFO_PAGES[key];
  if (!page) return;
  document.querySelector('#modal-content').innerHTML = `<div class="info-modal-body">
    <p class="eyebrow">${escapeHtml(page.eyebrow)}</p>
    <h2>${escapeHtml(page.title)}</h2>
    ${page.body}
  </div>`;
  document.querySelector('#modal-backdrop').classList.add('open');
  document.body.classList.add('no-scroll');
}

function closeModal() {
  document.querySelector('#modal-backdrop').classList.remove('open');
  document.body.classList.remove('no-scroll');
}

function addToCart(id) {
  cart[id] = (cart[id] || 0) + 1;
  persistCart();
  toast('A little joy added to your bag ✳');
}

function changeQuantity(id, delta) {
  cart[id] = (cart[id] || 0) + delta;
  if (cart[id] <= 0) delete cart[id];
  persistCart();
}

function renderCart() {
  const ids = Object.keys(cart);
  const items = ids.map(id => productCache.get(Number(id)) || products.find(p => p.id === Number(id))).filter(Boolean);
  const count = items.reduce((n, p) => n + (Number(cart[p.id]) || 0), 0);
  document.querySelector('#cart-count').textContent = count;
  document.querySelector('#drawer-count').textContent = count ? `(${count})` : '';
  const empty = !items.length;
  document.querySelector('#cart-empty').classList.toggle('visible', empty);
  document.querySelector('#drawer-footer').classList.toggle('hidden', empty);
  document.querySelector('#cart-items').innerHTML = items.map(p => `<div class="cart-line">
    <img src="${escapeHtml(p.image || '/images/gift.svg')}" alt="${escapeHtml(p.name)}"/>
    <div>
      <h3>${escapeHtml(p.name)}</h3>
      <p>${displayPrice(p)}</p>
      <div class="quantity-control">
        <button type="button" aria-label="Decrease quantity" data-quantity="${p.id}" data-delta="-1">−</button>
        <span>${cart[p.id]}</span>
        <button type="button" aria-label="Increase quantity" data-quantity="${p.id}" data-delta="1">+</button>
      </div>
    </div>
    <div>
      <span class="line-price">${p.price == null ? '—' : money(p.price * cart[p.id])}</span><br/>
      <button type="button" class="remove-item" data-remove="${p.id}">Remove</button>
    </div>
  </div>`).join('');
  const subtotal = items.reduce((sum, p) => sum + (Number(p.price) || 0) * cart[p.id], 0);
  document.querySelector('#cart-subtotal').textContent = money(subtotal);
  document.querySelectorAll('[data-quantity]').forEach(btn => btn.onclick = () => changeQuantity(Number(btn.dataset.quantity), Number(btn.dataset.delta)));
  document.querySelectorAll('[data-remove]').forEach(btn => btn.onclick = () => { delete cart[btn.dataset.remove]; persistCart(); });
}

function openCart() {
  document.querySelector('#cart-drawer').classList.add('open');
  document.querySelector('#cart-drawer').setAttribute('aria-hidden', 'false');
  document.querySelector('#scrim').classList.add('open');
  document.body.classList.add('no-scroll');
}

function closeCart() {
  document.querySelector('#cart-drawer').classList.remove('open');
  document.querySelector('#cart-drawer').setAttribute('aria-hidden', 'true');
  document.querySelector('#scrim').classList.remove('open');
  document.body.classList.remove('no-scroll');
}

filterRow.addEventListener('click', e => {
  const btn = e.target.closest('[data-category]');
  if (btn) setCategory(btn.dataset.category);
});
document.querySelectorAll('.category-tile').forEach(btn => btn.addEventListener('click', () => setCategory(btn.dataset.category)));
document.querySelectorAll('.collection-pill').forEach(btn => btn.addEventListener('click', () => {
  if (btn.dataset.audience) setAudience(btn.dataset.audience);
  else if (btn.dataset.collection) setCategory(btn.dataset.collection, false);
}));
loadMoreBtn?.addEventListener('click', () => {
  visibleCount += PAGE_SIZE;
  renderProducts();
});
document.querySelectorAll('[data-nav-category]').forEach(link => link.addEventListener('click', () => setCategory(link.dataset.navCategory)));
document.querySelectorAll('[data-info]').forEach(btn => btn.addEventListener('click', () => openInfoModal(btn.dataset.info)));
clearFiltersBtn?.addEventListener('click', resetAllFilters);

let searchTimer;
searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadProducts, 180);
});
sortSelect.addEventListener('change', loadProducts);

document.querySelector('.cart-button').addEventListener('click', openCart);
document.querySelector('.close-cart').addEventListener('click', closeCart);
document.querySelector('#scrim').addEventListener('click', closeCart);
document.querySelector('.continue-shopping').addEventListener('click', closeCart);
document.querySelector('#modal-backdrop').addEventListener('click', e => { if (e.target.id === 'modal-backdrop') closeModal(); });
document.querySelector('.modal-close').addEventListener('click', closeModal);
document.querySelector('#checkout-button').addEventListener('click', () => toast('Your bag is saved locally. Use “Shop on Amazon India” on items to complete checkout.'));

document.querySelector('#newsletter-form').addEventListener('submit', async e => {
  e.preventDefault();
  const input = document.querySelector('#newsletter-email');
  const messageEl = document.querySelector('#newsletter-message');
  const email = input.value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    messageEl.textContent = 'Please enter a valid email address.';
    messageEl.className = 'is-error';
    input.focus();
    return;
  }
  const endpoint = window.WINTER_HOUSE_CONFIG?.newsletterEndpoint;
  if (!endpoint) {
    messageEl.textContent = 'Newsletter signups are currently in preview mode — no external mailing list is connected yet.';
    messageEl.className = 'is-notice';
    return;
  }
  try {
    const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
    if (!res.ok) throw new Error('Subscription failed');
    messageEl.textContent = 'You’re on the list. Thank you for joining Winter House ✳';
    messageEl.className = 'is-success';
    e.target.reset();
  } catch {
    messageEl.textContent = 'Could not subscribe right now. Please try again later.';
    messageEl.className = 'is-error';
  }
});

document.querySelector('.search-toggle').addEventListener('click', () => {
  document.querySelector('#shop').scrollIntoView({ behavior: 'smooth' });
  setTimeout(() => searchInput.focus(), 350);
});
document.querySelector('.mobile-menu').addEventListener('click', () => document.querySelector('.main-nav').classList.toggle('open'));
document.querySelectorAll('.main-nav a').forEach(link => link.addEventListener('click', () => document.querySelector('.main-nav').classList.remove('open')));
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeCart(); closeModal(); } });

loadCategories();
loadProducts().then(renderCart);

// A light, decorative Three.js ornament scene. The photographic hero remains as a graceful fallback.
try {
  const THREE = await import('three');
  const host = document.querySelector('#three-stage');
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, host.clientWidth / host.clientHeight, 0.1, 100);
  camera.position.set(0, 1.25, 8);
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(host.clientWidth, host.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);
  scene.add(new THREE.AmbientLight(0xffecd2, 2.2));
  const key = new THREE.PointLight(0xffbd67, 36, 20);
  key.position.set(-2, 3, 3);
  scene.add(key);
  const ornaments = new THREE.Group();
  scene.add(ornaments);
  const colors = [0xc35245, 0xd8b76e, 0x6c8163, 0xf3dfbd];
  for (let i = 0; i < 22; i++) {
    const radius = 0.045 + (i % 3) * 0.014;
    const geo = new THREE.SphereGeometry(radius, 12, 10);
    const mat = new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.25, metalness: 0.35, emissive: colors[i % colors.length], emissiveIntensity: 0.1 });
    const ball = new THREE.Mesh(geo, mat);
    const angle = i * 2.4;
    const r = 1.05 + (i % 5) * 0.13;
    ball.position.set(Math.cos(angle) * r, Math.sin(angle * 1.5) * 0.9, Math.sin(angle) * 0.5);
    ornaments.add(ball);
  }
  const stars = new THREE.Group();
  scene.add(stars);
  for (let i = 0; i < 34; i++) {
    const geo = new THREE.SphereGeometry(0.018 + (i % 3) * 0.007, 8, 8);
    const mat = new THREE.MeshBasicMaterial({ color: i % 4 ? 0xffe4a8 : 0xfffaf0, transparent: true, opacity: 0.75 });
    const dot = new THREE.Mesh(geo, mat);
    dot.position.set((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 4.7, (Math.random() - 0.5) * 2);
    stars.add(dot);
  }
  let frame;
  const render = () => {
    frame = requestAnimationFrame(render);
    ornaments.rotation.y += 0.0014;
    stars.rotation.y -= 0.00035;
    renderer.render(scene, camera);
  };
  render();
  new ResizeObserver(() => {
    const w = host.clientWidth, h = host.clientHeight;
    if (w && h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
  }).observe(host);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) cancelAnimationFrame(frame);
} catch (err) {
  console.info('Three.js decorative layer unavailable; using the static hero image.');
}
