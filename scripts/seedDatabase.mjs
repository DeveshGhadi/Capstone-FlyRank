import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));

function loadLocalEnvironment() {
  for (const filename of ['.env.local', '.env']) {
    const envPath = path.resolve(scriptDirectory, '..', filename);
    if (!fs.existsSync(envPath)) continue;

    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!match || process.env[match[1]]) continue;

      process.env[match[1]] = match[2]
        .replace(/^(['"])(.*)\1$/, '$2')
        .replace(/\s+#.*$/, '');
    }
  }
}

loadLocalEnvironment();

// This script intentionally resets development/demo data. Never run it in production.
if (process.env.NODE_ENV === 'production') {
  throw new Error('Refusing to run the development/demo product seed with NODE_ENV=production.');
}

const { default: clientPromise } = await import('../src/lib/db/mongodb.js');
const { Product, ProductSchema, getProductsCollection, validateProduct } = await import('../src/models/Product.js');
const products = JSON.parse(
  fs.readFileSync(path.resolve(scriptDirectory, '..', 'src/data/products.json'), 'utf8')
);

async function seed() {
  if (!Array.isArray(products) || products.length === 0) {
    throw new Error('The Phase 2 product dataset is empty or invalid.');
  }

  const validatedProducts = products.map((product) => {
    const withSource = { ...product, source: "seed", currency: "INR" };
    const parsedProduct = ProductSchema.parse(withSource);
    return validateProduct(parsedProduct);
  });

  const collection = await getProductsCollection();
  const existingSeedCount = await collection.countDocuments({
    $or: [{ source: "seed" }, { source: { $exists: false } }, { source: null }],
  });

  console.log('AuraFit development/demo product seed starting.');
  console.log(`Replacing ${existingSeedCount} existing seed product records with ${validatedProducts.length} Phase 2 seed records.`);

  await collection.deleteMany({
    $or: [{ source: "seed" }, { source: { $exists: false } }, { source: null }],
  });
  await collection.insertMany(validatedProducts);

  const seedCount = await collection.countDocuments({
    $or: [{ source: "seed" }, { source: { $exists: false } }, { source: null }],
  });
  if (seedCount !== validatedProducts.length) {
    throw new Error(`Seed verification failed: expected ${validatedProducts.length} seed products, found ${seedCount}.`);
  }

  console.log(`Seed complete. Verified ${seedCount} seed products in the catalog (external products preserved).`);
}

try {
  await seed();
} catch (error) {
  console.error(`Product seed failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  const client = await clientPromise;
  await client.close();
}
