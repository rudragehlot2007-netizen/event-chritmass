const fs = require('node:fs');
const path = require('node:path');
const { MongoClient } = require('mongodb');

const root = path.resolve(__dirname, '..');
const envPath = path.join(root, '.env');
const pexelsPhotos = {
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

function photoFor(product, index) {
  const photos = pexelsPhotos[product.category] || [6212471];
  const photoId = photos[index % photos.length];
  return { image: `https://images.pexels.com/photos/${photoId}/pexels-photo-${photoId}.jpeg?auto=compress&cs=tinysrgb&w=900` };
}

if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match && !(match[1] in process.env)) process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

async function main() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is missing from .env.');
  const source = JSON.parse(fs.readFileSync(path.join(root, 'data', 'amazon-products.json'), 'utf8'));
  const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
    const collection = client.db(process.env.MONGODB_DB || 'winter_house').collection('products');
    await collection.createIndex({ id: 1 }, { unique: true });
    const categoryIndexes = new Map();
    const operations = source.map(product => {
      const categoryIndex = categoryIndexes.get(product.category) || 0;
      categoryIndexes.set(product.category, categoryIndex + 1);
      const photo = photoFor(product, categoryIndex);
      const document = {
        ...product,
        description: `Amazon India search for ${product.name}. Follow the link to view current listings and pricing.`,
        tag: 'AMAZON INDIA',
        price: null,
        oldPrice: null,
        ...photo,
        source: 'christmas_100_amazon_products.xlsx'
      };
      return { updateOne: { filter: { id: product.id }, update: { $set: document }, upsert: true } };
    });
    const result = await collection.bulkWrite(operations, { ordered: true });
    console.log(`Imported ${source.length} Amazon India gift records (${result.upsertedCount} new, ${result.modifiedCount} updated).`);
  } finally {
    await client.close();
  }
}

main().catch(error => {
  console.error(`Product import failed: ${error.message}`);
  process.exitCode = 1;
});
