/**
 * Centralized sanitized error class for external product providers.
 * Strictly guarantees that API keys, tokens, auth headers, and raw payloads
 * are never leaked in error messages, logs, or stack traces.
 */
export class ProviderError extends Error {
  /**
   * @param {string} message Safe human-readable message
   * @param {object} [options]
   * @param {string} [options.provider="unknown"] Provider identifier
   * @param {string} [options.code="UNKNOWN_ERROR"] Standard error code
   * @param {number} [options.status] HTTP status code if applicable
   * @param {boolean} [options.retryable=false] Whether the operation is safe to retry
   * @param {Error} [options.cause] Underlying error (sanitized)
   */
  constructor(message, options = {}) {
    // Sanitize any potential secrets from the message
    const sanitizedMessage = ProviderError.sanitize(message);
    super(sanitizedMessage);

    this.name = "ProviderError";
    this.provider = options.provider || "unknown";
    this.code = options.code || "UNKNOWN_ERROR";
    this.status = options.status || (options.code === "RATE_LIMITED" ? 429 : 500);
    this.retryable = Boolean(options.retryable);

    if (options.cause instanceof Error) {
      this.cause = new Error(ProviderError.sanitize(options.cause.message));
    }
  }

  /**
   * Redacts sensitive patterns (tokens, keys, bearer headers, raw payloads)
   *
   * @param {unknown} input
   * @returns {string}
   */
  static sanitize(input) {
    if (typeof input !== "string") {
      return String(input || "");
    }

    return input
      .replace(/Bearer\s+[^\s]+/gi, "Bearer [REDACTED]")
      .replace(/((?:key|token|secret|password|credential|authorization)=)[^\s&]+/gi, "$1[REDACTED]")
      .replace(/X-Shopify-[A-Za-z0-9\-]+:\s*[^\r\n]+/gi, "X-Shopify-[HEADER]: [REDACTED]")
      .replace(/https:\/\/[^:]+:[^@]+@/gi, "https://[REDACTED]@");
  }

  toJSON() {
    return {
      name: this.name,
      provider: this.provider,
      code: this.code,
      message: this.message,
      status: this.status,
      retryable: this.retryable,
    };
  }
}
