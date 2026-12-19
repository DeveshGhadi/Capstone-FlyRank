import { z } from 'zod';
import clientPromise from '../lib/db/mongodb.js';
import { ObjectId } from 'mongodb';

// Define the Zod schema for validation
export const ProductSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(512),
  category: z.string().trim().min(1, 'Category is required').max(128),
  brand: z.string().trim().max(256).optional(),
  price: z.number().finite().nonnegative('Price must be a non-negative number'),
  currency: z.literal('INR').default('INR').optional(),
  image: z.string().url('Image must be a valid URL').max(2048),
  colors: z.array(z.string()).default([]),
  patterns: z.array(z.string()).default([]),
  clothingType: z.string().trim().max(128).optional(),
  styleTags: z.array(z.string()).default([]),
  productUrl: z.string().url('Product URL must be a valid external URL').max(2048),
  purchaseUrl: z.string().url('Purchase URL must be a valid external URL').max(2048).optional(),
  source: z.enum(['seed', 'demo-feed', 'feed', 'shopify', 'mock', 'amazon-in']).default('seed').optional(),
  externalId: z.string().trim().min(1).max(256).optional(),
  store: z.string().trim().min(1).max(256).optional(),
  availability: z.enum(['in_stock', 'out_of_stock', 'unknown']).default('in_stock').optional(),
  isDemo: z.boolean().default(false).optional(),
  lastSyncedAt: z.date().optional(),
  imageEmbedding: z.array(z.number().finite()).min(1).optional(),
  embeddingModel: z.string().min(1).optional(),
  embeddingVersion: z.string().min(1).optional(),
  embeddingDimensions: z.number().int().positive().optional(),
  embeddingSourceUrl: z.string().url().optional(),
  embeddingSourceHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  embeddingIndexedAt: z.date().optional(),
  imageStatus: z.enum(['valid', 'broken', 'unsupported_host', 'missing_image', 'terms_restricted', 'retryable_error', 'provider_error']).optional(),
  imageFailureReason: z.string().max(512).nullable().optional(),
  createdAt: z.date().optional(),
  updatedAt: z.date().optional(),
}).superRefine((data, ctx) => {
  // Enforce strict seed requirements without weakening existing seed product validation
  const isSeed = !data.source || data.source === 'seed';
  if (isSeed) {
    if (!data.brand || data.brand.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Brand is required for seed products',
        path: ['brand'],
      });
    }
    if (!data.clothingType || data.clothingType.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Clothing type is required for seed products',
        path: ['clothingType'],
      });
    }
  }
});

export const ProductImageEmbeddingSchema = z.object({
  imageEmbedding: z.array(z.number().finite()).min(1),
  embeddingModel: z.string().min(1),
  embeddingVersion: z.string().min(1),
  embeddingDimensions: z.number().int().positive(),
  embeddingSourceUrl: z.string().url(),
  embeddingSourceHash: z.string().regex(/^[a-f0-9]{64}$/),
  embeddingIndexedAt: z.date(),
  imageStatus: z.enum(['valid', 'broken', 'unsupported_host', 'missing_image', 'terms_restricted', 'retryable_error', 'provider_error']).default('valid').optional(),
  imageFailureReason: z.string().max(512).nullable().optional(),
}).refine(
  (embeddingData) => embeddingData.imageEmbedding.length === embeddingData.embeddingDimensions,
  { message: "Embedding vector length must match embeddingDimensions.", path: ["embeddingDimensions"] },
);

/**
 * Validates product data and injects timestamps.
 * Throws a ZodError if validation fails.
 */
export function validateProduct(data) {
  const parsedData = ProductSchema.parse(data);
  const now = new Date();

  if (!parsedData.createdAt) {
    parsedData.createdAt = now;
  }
  parsedData.updatedAt = now;

  return parsedData;
}

/**
 * Ensures unique compound index on (source, externalId) for documents with external IDs,
 * using a partial filter expression to prevent collisions with existing seed records.
 */
export async function ensureProductIndexes() {
  const client = await clientPromise;
  const db = client.db();
  const collection = db.collection('products');

  try {
    await collection.createIndex(
      { source: 1, externalId: 1 },
      {
        unique: true,
        name: 'source_1_externalId_1_unique_partial',
        partialFilterExpression: {
          source: { $exists: true, $type: 'string' },
          externalId: { $exists: true, $type: 'string' },
        },
      },
    );
  } catch (error) {
    // If index exists or db is read-only, log non-fatal error
    console.warn('[Product.ensureProductIndexes] Notice:', error.message);
  }

  return collection;
}

/**
 * Returns the MongoDB collection for products.
 */
export async function getProductsCollection() {
  const client = await clientPromise;
  const db = client.db();
  return db.collection('products');
}

/**
 * Data Model wrapper for Product
 */
export const Product = {
  /**
   * Ensures database indexes are registered
   */
  async ensureIndexes() {
    return ensureProductIndexes();
  },

  /**
   * Insert a new product with validation
   */
  async create(data) {
    const validatedData = validateProduct(data);
    const collection = await getProductsCollection();
    const result = await collection.insertOne(validatedData);
    return { ...validatedData, _id: result.insertedId };
  },

  /**
   * Find a product by its string or ObjectId ID
   */
  async findById(id) {
    const collection = await getProductsCollection();
    return collection.findOne({ _id: new ObjectId(id) });
  },

  /**
   * Find products matching a query
   */
  async find(query = {}, options = {}) {
    const collection = await getProductsCollection();
    return collection.find(query, options).toArray();
  },

  /**
   * Store a validated image embedding on an existing product record.
   */
  async saveImageEmbedding(id, embeddingData) {
    const parsedEmbedding = ProductImageEmbeddingSchema.parse(embeddingData);
    const collection = await getProductsCollection();
    return collection.updateOne(
      { _id: id },
      {
        $set: {
          ...parsedEmbedding,
          imageStatus: "valid",
          imageFailureReason: null,
          updatedAt: new Date(),
        },
      }
    );
  },

  /**
   * Records lightweight image status and failure reason for broken/unsupported images,
   * avoiding repeated attempts while keeping the product matchable by attributes.
   */
  async saveImageStatus(id, { imageStatus, imageFailureReason }) {
    const collection = await getProductsCollection();
    return collection.updateOne(
      { _id: id },
      {
        $set: {
          imageStatus,
          imageFailureReason: imageFailureReason || null,
          updatedAt: new Date(),
        },
      }
    );
  }
};
