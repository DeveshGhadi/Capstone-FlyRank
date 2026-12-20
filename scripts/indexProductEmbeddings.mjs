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
    throw new Error("--limit must be followed by a positive integer.");
  }

  const rawCap = getNamedArg("cap");
  const cap = rawCap !== null ? Number(rawCap) : null;
  if (rawCap !== null && (!Number.isInteger(cap) || cap < 1)) {
    throw new Error("--cap must be a positive integer.");
  }

  const source = getNamedArg("source");
  const externalOnly = args.includes("--external-only");
  const seedOnly = args.includes("--seed-only");
  const dryRun = args.includes("--dry-run");
  const force = args.includes("--force");

  return {
    limit,
    cap,
    source,
    externalOnly,
    seedOnly,
    dryRun,
    force,
  };
}

loadLocalEnvironment();

if (!process.env.MONGODB_URI) {
  throw new Error("MONGODB_URI is not configured.");
}
if (!process.env.OPENROUTER_API_KEY) {
  throw new Error("OPENROUTER_API_KEY is not configured.");
}
if (!process.env.OPENROUTER_EMBEDDING_MODEL) {
  throw new Error("OPENROUTER_EMBEDDING_MODEL is not configured.");
}
if (!process.env.OPENROUTER_EMBEDDING_DIMENSIONS) {
  throw new Error("OPENROUTER_EMBEDDING_DIMENSIONS is not configured.");
}

const embeddingDelayMs = Number(process.env.OPENROUTER_EMBEDDING_DELAY_MS || 3500);
if (!Number.isInteger(embeddingDelayMs) || embeddingDelayMs < 3000) {
  throw new Error("OPENROUTER_EMBEDDING_DELAY_MS must be an integer of at least 3000.");
}

const DEFAULT_RUN_CAP = Number(process.env.MAX_EMBEDDING_INDEX_PER_RUN) || 40;

const { limit, cap: cliCap, source: cliSource, externalOnly, seedOnly, dryRun, force } = parseArguments(process.argv.slice(2));
const runCap = cliCap || DEFAULT_RUN_CAP;

const [
  { Product },
  { default: clientPromise },
  embeddingModule,
  allowlistModule,
  { ProviderError },
] = await Promise.all([
  import("../src/models/Product.js"),
  import("../src/lib/db/mongodb.js"),
  import("../src/lib/ai/productImageEmbedding.js"),
  import("../src/lib/products/imageAllowlist.js"),
  import("../src/lib/products/errors.js"),
]);

const {
  PRODUCT_IMAGE_EMBEDDING_DIMENSIONS,
  PRODUCT_IMAGE_EMBEDDING_MODEL,
  PRODUCT_IMAGE_EMBEDDING_VERSION,
  createProductImageEmbedding,
  getProductImageFailureStatus,
  hasCurrentProductImageEmbedding,
  isRetryableProductImageFailure,
  fetchOpenRouterQuota,
} = embeddingModule;

const {
  getAllowedImageHosts,
  isAllowedImageHost,
  inspectCatalogImageHosts,
  isSourceAllowedForEmbedding,
} = allowlistModule;

async function indexProducts() {
  const allowedHosts = getAllowedImageHosts({ source: cliSource });

  // 1. Audit all distinct image hosts found across the entire catalog
  const allCatalogProducts = await Product.find({}, { sort: { name: 1 } });
  const hostInspection = inspectCatalogImageHosts(allCatalogProducts, allowedHosts);

  console.log("=================================================");
  console.log("  AuraFit Product Image Embedding Indexer");
  console.log("=================================================");
  console.log(`Embedding Model     : ${PRODUCT_IMAGE_EMBEDDING_MODEL} (${PRODUCT_IMAGE_EMBEDDING_DIMENSIONS}d, v${PRODUCT_IMAGE_EMBEDDING_VERSION})`);
  console.log(`Allowed CDN Hosts   : [${allowedHosts.join(", ")}] (No wildcards)`);
  console.log(`Distinct Image Hosts: [${hostInspection.distinctHosts.join(", ")}]`);
  if (hostInspection.unauthorizedHosts.length > 0) {
    console.warn(`WARNING: Unauthorized image host(s) in catalog: [${hostInspection.unauthorizedHosts.join(", ")}]`);
    console.warn(`         ${hostInspection.flaggedCount} product(s) will be gracefully skipped without API calls.`);
  } else {
    console.log(`Security Audit      : All catalog image hosts are verified on the allowlist.`);
  }

  // 2. Report initial quota from OpenRouter API
  const initialQuota = dryRun ? null : await fetchOpenRouterQuota();
  if (initialQuota?.dailyRequests) {
    console.log(`OpenRouter Daily Req: ${initialQuota.dailyRequests.remaining} remaining of ${initialQuota.dailyRequests.limit} (used: ${initialQuota.dailyRequests.used})`);
  } else if (initialQuota) {
    console.log(`OpenRouter Account  : Free tier=${initialQuota.isFreeTier}, usage=$${initialQuota.usage}`);
  }
  console.log("-------------------------------------------------");

  // 3. Resolve target query scope
  const query = {};
  if (cliSource) {
    query.source = cliSource.toLowerCase();
  } else if (externalOnly) {
    query.source = { $nin: ["seed", null] };
  } else if (seedOnly) {
    query.$or = [{ source: "seed" }, { source: { $exists: false } }, { source: null }];
  }

  const inScopeProducts = (cliSource || externalOnly || seedOnly)
    ? await Product.find(query, { sort: { name: 1 } })
    : allCatalogProducts;

  // 4. Categorize products in scope
  const validIndexed = [];
  const permanentlyBroken = [];
  const needingEmbedding = [];

  for (const product of inScopeProducts) {
    if (hasCurrentProductImageEmbedding(product)) {
      validIndexed.push(product);
    } else if (!force && product.imageStatus && product.imageStatus !== "valid" && !isRetryableProductImageFailure(product)) {
      permanentlyBroken.push(product);
    } else {
      needingEmbedding.push(product);
    }
  }

  console.log(`Scope Products      : ${inScopeProducts.length} product(s) matching scope.`);
  console.log(`Already Indexed     : ${validIndexed.length} product(s) have valid current embeddings.`);
  if (permanentlyBroken.length > 0) {
    console.log(`Flagged / Broken    : ${permanentlyBroken.length} product(s) previously flagged. Use --force to retry.`);
  }
  console.log(`Needing Embeddings  : ${needingEmbedding.length} product(s) eligible.`);
  console.log(`Conservative Run Cap: ${runCap} product(s) per run.`);

  if (needingEmbedding.length > runCap) {
    console.warn(`\n[BUDGET WARNING] ${needingEmbedding.length} product(s) need embeddings, exceeding conservative cap (${runCap}).`);
    console.warn(`Indexing will be strictly capped at ${runCap} in this run.\n`);
  }

  // Budget enforcement: never exceed runCap
  const effectiveLimit = Math.min(limit ? Math.min(limit, runCap) : runCap, runCap);
  const selectedProducts = needingEmbedding.slice(0, effectiveLimit);

  // 5. Dry run branch
  if (dryRun) {
    console.log(`\n[DRY-RUN] Listing products needing embeddings (zero API calls, zero database writes):`);
    const selectedIds = new Set(selectedProducts.map((p) => p._id.toString()));

    for (const [index, product] of inScopeProducts.entries()) {
      const prefix = `[${index + 1}/${inScopeProducts.length}] [${product.source || "seed"}] ${product.name}`;
      if (hasCurrentProductImageEmbedding(product) && !force) {
        console.log(`${prefix}: skipped, already valid.`);
      } else if (permanentlyBroken.some((p) => p._id.toString() === product._id.toString()) && !force) {
        console.log(`${prefix}: skipped, permanently broken/unsupported (imageStatus: ${product.imageStatus}).`);
      } else if (selectedIds.has(product._id.toString())) {
        console.log(`${prefix}: would index.`);
      } else {
        console.log(`${prefix}: deferred beyond run limit/cap.`);
      }
    }

    console.log(`\nDry run complete: eligible=${needingEmbedding.length}, selected=${selectedProducts.length}, skipped=${validIndexed.length + permanentlyBroken.length}, deferred=${needingEmbedding.length - selectedProducts.length}; zero API calls or database writes.`);
    return;
  }

  // 6. Live indexing execution
  const totals = {
    succeeded: 0,
    skipped: validIndexed.length + permanentlyBroken.length,
    failed: 0,
    remaining: needingEmbedding.length,
  };

  console.log(`\nIndexing ${selectedProducts.length} of ${needingEmbedding.length} eligible products with ${PRODUCT_IMAGE_EMBEDDING_MODEL}, throttle delay=${embeddingDelayMs}ms.`);

  for (const [index, product] of selectedProducts.entries()) {
    const prefix = `[${index + 1}/${selectedProducts.length}] [${product.source || "seed"}] ${product.name}`;
    let stopAfterProviderError = false;

    // Check 1: Missing image URL
    if (!product.image || typeof product.image !== "string" || !product.image.trim()) {
      console.log(`${prefix}: skipped (missing image). Retaining attribute match.`);
      await Product.saveImageStatus(product._id, {
        imageStatus: "missing_image",
        imageFailureReason: "Product has no image URL.",
      });
      totals.skipped += 1;
      totals.remaining = needingEmbedding.length - index - 1;
      continue;
    }

    // Check 2: Terms restriction on third-party embedding
    if (!isSourceAllowedForEmbedding(product.source)) {
      console.log(`${prefix}: skipped (source '${product.source}' terms not verified for third-party AI embedding). Retaining attribute match.`);
      await Product.saveImageStatus(product._id, {
        imageStatus: "terms_restricted",
        imageFailureReason: `Source '${product.source}' terms not verified for third-party AI embedding; relying on attribute-only matching.`,
      });
      totals.skipped += 1;
      totals.remaining = needingEmbedding.length - index - 1;
      continue;
    }

    // Check 3: Allowed CDN host enforcement
    if (!isAllowedImageHost(product.image, allowedHosts)) {
      let host = "unknown";
      try { host = new URL(product.image).hostname; } catch { }
      console.log(`${prefix}: skipped (host '${host}' not on image allowlist). Retaining attribute match.`);
      await Product.saveImageStatus(product._id, {
        imageStatus: "unsupported_host",
        imageFailureReason: `Image host '${host}' is not on the allowed CDN host list.`,
      });
      totals.skipped += 1;
      totals.remaining = needingEmbedding.length - index - 1;
      continue;
    }

    // Check 4: Create embedding via OpenRouter
    try {
      const { embedding, sourceHash } = await createProductImageEmbedding(product.image);
      const saved = await Product.saveImageEmbedding(product._id, {
        imageEmbedding: embedding,
        embeddingModel: PRODUCT_IMAGE_EMBEDDING_MODEL,
        embeddingVersion: PRODUCT_IMAGE_EMBEDDING_VERSION,
        embeddingDimensions: PRODUCT_IMAGE_EMBEDDING_DIMENSIONS,
        embeddingSourceUrl: product.image,
        embeddingSourceHash: sourceHash,
        embeddingIndexedAt: new Date(),
        imageStatus: "valid",
        imageFailureReason: null,
      });

      if (saved.matchedCount !== 1) {
        throw new Error("Product record no longer exists in MongoDB.");
      }

      const persistedProducts = await Product.find(
        { _id: product._id },
        {
          projection: {
            image: 1,
            imageEmbedding: 1,
            embeddingModel: 1,
            embeddingVersion: 1,
            embeddingDimensions: 1,
            embeddingSourceUrl: 1,
            embeddingSourceHash: 1,
            embeddingIndexedAt: 1,
          },
        },
      );

      if (!hasCurrentProductImageEmbedding(persistedProducts[0] || {})) {
        throw new Error("Embedding persistence verification failed.");
      }

      totals.succeeded += 1;
      console.log(`${prefix}: indexed and verified (${embedding.length} dimensions).`);
    } catch (error) {
      totals.failed += 1;
      const rateLimited = error instanceof Error && error.status === 429;
      stopAfterProviderError = error instanceof Error && error.stage === "provider";
      const safeMessage = ProviderError.sanitize(error instanceof Error ? error.message : "Unknown error");
      const imageStatus = getProductImageFailureStatus(error);

      await Product.saveImageStatus(product._id, {
        imageStatus,
        imageFailureReason: safeMessage,
      });

      if (rateLimited) {
        const resumeHint = typeof error.retryAfter === "string"
          ? ` Retry-After: ${error.retryAfter}.`
          : " Wait for the OpenRouter free-tier rate-limit window to reset before resuming.";
        console.error(`${prefix}: ${safeMessage} Stopping immediately.${resumeHint}`);
      } else {
        console.error(`${prefix}: failed (${safeMessage}). Marked ${imageStatus}; remains matchable by attributes.`);
      }
    }

    totals.remaining = needingEmbedding.length - index - 1;
    if (stopAfterProviderError) break;

    if (index < selectedProducts.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, embeddingDelayMs));
    }
  }

  console.log(`\nEmbedding index complete: succeeded=${totals.succeeded}, skipped=${totals.skipped}, failed=${totals.failed}, remaining=${totals.remaining}.`);

  // 7. Report post-run quota
  const finalQuota = await fetchOpenRouterQuota();
  if (finalQuota?.dailyRequests) {
    const beforeUsed = initialQuota?.dailyRequests?.used ?? "unknown";
    const afterUsed = finalQuota.dailyRequests.used;
    const remaining = finalQuota.dailyRequests.remaining;
    console.log(`\n[QUOTA REPORT] Free-tier daily requests remaining: ${remaining} of ${finalQuota.dailyRequests.limit} (used: ${afterUsed}, delta: ${afterUsed - beforeUsed} in this run).`);
  }

  if (totals.failed > 0) process.exitCode = 1;
}

let client;
try {
  client = await clientPromise;
  await indexProducts();
} catch (error) {
  console.error(`Product embedding indexing failed: ${error instanceof Error ? error.message : "Unknown error"}.`);
  process.exitCode = 1;
} finally {
  if (client) {
    await client.close();
  }
}