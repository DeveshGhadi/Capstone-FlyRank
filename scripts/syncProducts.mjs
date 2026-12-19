import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));

function loadLocalEnvironment() {
  for (const filename of [".env.local", ".env"]) {
    const envPath = path.resolve(scriptDirectory, "..", filename);
    if (!fs.existsSync(envPath)) continue;

    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!match || process.env[match[1]]) continue;

      process.env[match[1]] = match[2]
        .replace(/^(['"])(.*)\1$/, "$2")
        .replace(/\s+#.*$/, "");
    }
  }
}

loadLocalEnvironment();

function parseArguments(args) {
  const getNamedArg = (name) => {
    const prefixed = args.find((a) => a.startsWith(`--${name}=`));
    if (prefixed) {
      return prefixed.slice(`--${name}=`.length);
    }
    const idx = args.findIndex((a) => a === `--${name}`);
    if (idx >= 0 && idx + 1 < args.length && !args[idx + 1].startsWith("--")) {
      return args[idx + 1];
    }
    return null;
  };

  const rawLimit = getNamedArg("limit");
  const limit = rawLimit !== null ? Number(rawLimit) : null;
  if (rawLimit !== null && (!Number.isInteger(limit) || limit < 1)) {
    throw new Error("--limit must be a positive integer.");
  }

  const source = getNamedArg("source");
  const query = getNamedArg("query");
  const dryRun = args.includes("--dry-run");
  const includeDemo = args.includes("--include-demo");

  return {
    limit,
    source,
    query,
    dryRun,
    includeDemo,
  };
}

const { limit, source: cliSource, query: cliQuery, dryRun, includeDemo } = parseArguments(process.argv.slice(2));

const [
  { default: clientPromise },
  { getProductsCollection, ensureProductIndexes, ProductSchema, validateProduct },
  { getProviderAdapter },
  { mapExternalToProduct },
  { SYNC_CAPS, getSyncQueries },
  { getAllowedImageHosts, inspectCatalogImageHosts },
] = await Promise.all([
  import("../src/lib/db/mongodb.js"),
  import("../src/models/Product.js"),
  import("../src/lib/products/adapters/registry.js"),
  import("../src/lib/products/externalProductContract.js"),
  import("../src/lib/products/syncConfig.js"),
  import("../src/lib/products/imageAllowlist.js"),
]);

async function runSync() {
  const effectiveSource = (cliSource || process.env.PRODUCT_SOURCE || "mock").toLowerCase();
  const maxPerRun = limit
    ? Math.min(limit, SYNC_CAPS.MAX_PRODUCTS_PER_RUN)
    : SYNC_CAPS.MAX_PRODUCTS_PER_RUN;
  const maxPerQuery = SYNC_CAPS.MAX_PRODUCTS_PER_QUERY;
  const allowedHosts = getAllowedImageHosts({ source: effectiveSource });

  console.log("=================================================");
  console.log("  AuraFit External Catalog Ingestion / Sync");
  console.log("=================================================");
  console.log(`Source Provider     : ${effectiveSource}`);
  console.log(`Mode                : ${dryRun ? "DRY-RUN (Zero database writes)" : "LIVE"}`);
  console.log(`Max Ingest Per Run  : ${maxPerRun} (Hard safety cap)`);
  console.log(`Max Ingest Per Query: ${maxPerQuery}`);
  console.log(`Demo Items Allowed  : ${includeDemo || process.env.NODE_ENV !== "production" ? "Yes" : "No (production mode)"}`);
  if (cliQuery) {
    console.log(`Target Query Filter : "${cliQuery}"`);
  }

  const collection = await getProductsCollection();

  // Ingestion check: list every distinct image host in catalog and flag unauthorized ones
  const existingProducts = await collection.find({}, { projection: { image: 1, name: 1, source: 1 } }).toArray();
  const hostAudit = inspectCatalogImageHosts(existingProducts, allowedHosts);
  console.log("-------------------------------------------------");
  console.log(`Allowed CDN Hosts   : [${allowedHosts.join(", ")}] (No wildcards)`);
  console.log(`Catalog Image Hosts : [${hostAudit.distinctHosts.join(", ")}]`);
  if (hostAudit.unauthorizedHosts.length > 0) {
    console.warn(`WARNING: Flagged unauthorized image host(s) in catalog: [${hostAudit.unauthorizedHosts.join(", ")}]`);
  } else {
    console.log(`Host Security Audit : All catalog image hosts conform to verified CDN allowlist.`);
  }
  console.log("-------------------------------------------------");

  const adapter = getProviderAdapter(effectiveSource);
  if (!adapter.isEnabled()) {
    throw new Error(`Provider '${effectiveSource}' is disabled or missing credentials/configuration.`);
  }

  const queries = cliQuery ? [cliQuery] : getSyncQueries();
  const isCompleteSync = !limit && !cliQuery;

  if (!dryRun) {
    await ensureProductIndexes();
  }

  let totalFetched = 0;
  let totalInvalidDropped = 0;
  let createdCount = 0;
  let updatedCount = 0;
  let unchangedCount = 0;
  let embeddingsMarkedStale = 0;
  let errorsCount = 0;

  const seenExternalIds = new Set();
  const processedProducts = [];

  for (const q of queries) {
    if (processedProducts.length >= maxPerRun) {
      break;
    }

    try {
      const remainingQuota = maxPerRun - processedProducts.length;
      const queryLimit = Math.min(maxPerQuery, remainingQuota);

      const result = await adapter.searchProducts({ query: q, limit: queryLimit });
      totalFetched += result.items.length + (result.droppedCount || 0);
      totalInvalidDropped += result.droppedCount || 0;

      for (const item of result.items) {
        if (processedProducts.length >= maxPerRun) {
          break;
        }

        // Filter demo items in production unless explicitly allowed
        const isDemo = Boolean(item.isDemo);
        if (isDemo && process.env.NODE_ENV === "production" && !includeDemo) {
          totalInvalidDropped++;
          continue;
        }

        if (seenExternalIds.has(item.externalId)) {
          continue;
        }

        seenExternalIds.add(item.externalId);
        processedProducts.push(item);
      }
    } catch (err) {
      errorsCount++;
      console.error(`Error querying provider for "${q}":`, err.message);
    }
  }

  console.log(`Discovered ${processedProducts.length} unique eligible external products across queries.`);

  for (const [idx, contractItem] of processedProducts.entries()) {
    const itemPrefix = `[${idx + 1}/${processedProducts.length}] ${contractItem.name} (${contractItem.externalId})`;

    try {
      // Map and validate into Product model format
      const mappedDoc = mapExternalToProduct(contractItem);
      const validatedDoc = validateProduct(ProductSchema.parse(mappedDoc));

      const existingDoc = await collection.findOne({
        source: validatedDoc.source,
        externalId: validatedDoc.externalId,
      });

      if (!existingDoc) {
        // New item
        if (dryRun) {
          console.log(`${itemPrefix}: [DRY RUN] would create new product.`);
        } else {
          await collection.insertOne({
            ...validatedDoc,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
          console.log(`${itemPrefix}: created in database.`);
        }
        createdCount++;
      } else {
        // Existing item: idempotent update
        const imageChanged = existingDoc.image !== validatedDoc.image;
        const isUnchanged =
          !imageChanged &&
          existingDoc.price === validatedDoc.price &&
          existingDoc.availability === validatedDoc.availability &&
          existingDoc.purchaseUrl === validatedDoc.purchaseUrl &&
          existingDoc.name === validatedDoc.name;

        const updateSet = {
          price: validatedDoc.price,
          currency: validatedDoc.currency,
          availability: validatedDoc.availability,
          image: validatedDoc.image,
          purchaseUrl: validatedDoc.purchaseUrl,
          productUrl: validatedDoc.productUrl,
          name: validatedDoc.name,
          brand: validatedDoc.brand,
          category: validatedDoc.category,
          clothingType: validatedDoc.clothingType,
          colors: validatedDoc.colors,
          patterns: validatedDoc.patterns,
          styleTags: validatedDoc.styleTags,
          lastSyncedAt: new Date(),
          updatedAt: new Date(),
        };

        if (imageChanged) {
          // If image URL changed, mark embedding stale
          if (existingDoc.imageEmbedding) {
            updateSet.imageEmbedding = null;
            updateSet.embeddingSourceUrl = validatedDoc.image;
            updateSet.embeddingSourceHash = null;
            updateSet.embeddingIndexedAt = null;
            embeddingsMarkedStale++;
            console.log(`${itemPrefix}: image changed, marked embedding stale.`);
          }
        }

        if (isUnchanged) {
          if (!dryRun) {
            await collection.updateOne(
              { _id: existingDoc._id },
              { $set: { lastSyncedAt: new Date() } }
            );
          }
          console.log(`${itemPrefix}: unchanged, touched lastSyncedAt.`);
          unchangedCount++;
        } else {
          if (!dryRun) {
            await collection.updateOne(
              { _id: existingDoc._id },
              { $set: updateSet }
            );
          }
          console.log(`${itemPrefix}: updated fields.`);
          updatedCount++;
        }
      }
    } catch (err) {
      errorsCount++;
      console.error(`${itemPrefix}: validation or write error -`, err.message);
    }
  }

  // Handle missing items in a complete sync
  if (isCompleteSync && !dryRun) {
    const staleResult = await collection.updateMany(
      {
        source: effectiveSource,
        externalId: { $nin: Array.from(seenExternalIds) },
      },
      {
        $set: {
          availability: "unknown",
          lastSyncedAt: new Date(),
        },
      }
    );
    if (staleResult.modifiedCount > 0) {
      console.log(`Marked ${staleResult.modifiedCount} unseen items as availability: "unknown".`);
    }
  }

  // Query unindexed product embeddings count for quota guidance
  const unindexedCount = await collection.countDocuments({
    $or: [
      { imageEmbedding: { $exists: false } },
      { imageEmbedding: null },
      { imageEmbedding: { $size: 0 } },
    ],
  });

  console.log("-------------------------------------------------");
  console.log("  Sync Execution Summary");
  console.log("-------------------------------------------------");
  console.log(`Total Fetched from Provider : ${totalFetched}`);
  console.log(`Invalid / Dropped Items     : ${totalInvalidDropped}`);
  console.log(`Created (New Products)      : ${createdCount}`);
  console.log(`Updated Products            : ${updatedCount}`);
  console.log(`Unchanged Products          : ${unchangedCount}`);
  console.log(`Embeddings Marked Stale     : ${embeddingsMarkedStale}`);
  console.log(`Errors                      : ${errorsCount}`);
  console.log("-------------------------------------------------");
  console.log(`Safety Cap                  : ${maxPerRun} products per run`);
  console.log(`Free-tier Embedding Quota   : ~${SYNC_CAPS.DAILY_EMBEDDING_QUOTA_ESTIMATE} requests/day`);
  console.log(`Unindexed Products in DB    : ${unindexedCount} item(s) pending embedding indexer`);
  console.log("=================================================");
}

try {
  await runSync();
} catch (error) {
  console.error(`Catalog sync failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  try {
    const client = await clientPromise;
    await client.close();
  } catch {
    // Ignore close errors if initial MongoDB connection failed
  }
}
