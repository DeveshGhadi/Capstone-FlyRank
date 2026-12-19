import { ProviderError } from "./errors.js";

/**
 * In-process leaky-bucket / sliding rate limiter to honor provider request ceilings.
 */
export class RateLimiter {
  /**
   * @param {object} [options]
   * @param {number} [options.requestsPerInterval=2] Number of allowed requests per interval window
   * @param {number} [options.intervalMs=1000] Interval window in milliseconds
   */
  constructor(options = {}) {
    this.requestsPerInterval = Math.max(1, options.requestsPerInterval || 2);
    this.intervalMs = Math.max(100, options.intervalMs || 1000);
    this.timestamps = [];
  }

  /**
   * Waits until a token is available within the sliding interval window.
   *
   * @returns {Promise<void>}
   */
  async acquire() {
    while (true) {
      const now = Date.now();
      // Remove timestamps older than the window
      this.timestamps = this.timestamps.filter((ts) => now - ts < this.intervalMs);

      if (this.timestamps.length < this.requestsPerInterval) {
        this.timestamps.push(now);
        return;
      }

      // Calculate how long until the oldest timestamp expires
      const oldest = this.timestamps[0];
      const waitTime = Math.max(50, this.intervalMs - (now - oldest) + 10);
      await new Promise((resolve) => setTimeout(resolve, waitTime));
    }
  }
}

/**
 * Executes an HTTP fetch with bounded retry, exponential backoff, rate limiting, and timeout.
 * Never leaks secrets or raw payloads into errors.
 *
 * @param {string} url
 * @param {object} [options]
 * @param {string} [options.provider="unknown"]
 * @param {number} [options.timeoutMs=10000]
 * @param {number} [options.maxRetries=2]
 * @param {RateLimiter} [options.rateLimiter]
 * @param {RequestInit} [options.fetchOptions]
 * @returns {Promise<Response>}
 */
export async function fetchWithRetry(url, options = {}) {
  const {
    provider = "unknown",
    timeoutMs = 10000,
    maxRetries = 2,
    rateLimiter,
    fetchOptions = {},
  } = options;

  let attempt = 0;
  let count429 = 0;

  while (attempt <= maxRetries) {
    if (rateLimiter) {
      await rateLimiter.acquire();
    }

    try {
      const controller = new AbortController();
      let signal = controller.signal;

      if (fetchOptions.signal) {
        // Link caller's signal if provided
        fetchOptions.signal.addEventListener("abort", () => controller.abort(fetchOptions.signal.reason), { once: true });
      }

      const timeoutId = setTimeout(() => {
        controller.abort(new Error(`Request timeout after ${timeoutMs}ms`));
      }, timeoutMs);

      let response;
      try {
        response = await fetch(url, {
          ...fetchOptions,
          signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }

      // Handle 429 with hard stop
      if (response.status === 429) {
        count429++;
        if (count429 > 1 || attempt >= maxRetries) {
          throw new ProviderError(`Provider '${provider}' rate limit exceeded (HTTP 429). Hard stop reached.`, {
            provider,
            code: "RATE_LIMITED",
            status: 429,
            retryable: false,
          });
        }

        const retryAfterHeader = response.headers.get("retry-after");
        let retryAfterMs = 1000 * Math.pow(2, attempt);
        if (retryAfterHeader) {
          const parsed = Number(retryAfterHeader);
          if (Number.isFinite(parsed) && parsed > 0) {
            // If provider asks for more than 5s, do not stall caller; abort immediately
            if (parsed > 5) {
              throw new ProviderError(`Provider '${provider}' requested excessive retry-after (${parsed}s).`, {
                provider,
                code: "RATE_LIMITED",
                status: 429,
                retryable: false,
              });
            }
            retryAfterMs = parsed * 1000;
          }
        }

        await new Promise((resolve) => setTimeout(resolve, retryAfterMs));
        attempt++;
        continue;
      }

      // Transient 5xx errors: bounded retry
      if (response.status >= 500 && response.status <= 599) {
        if (attempt >= maxRetries) {
          throw new ProviderError(`Provider '${provider}' service unavailable (HTTP ${response.status}).`, {
            provider,
            code: "UPSTREAM_ERROR",
            status: response.status,
            retryable: false,
          });
        }

        const backoffMs = Math.min(2000, 300 * Math.pow(2, attempt) + Math.random() * 100);
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
        attempt++;
        continue;
      }

      // Non-retryable 4xx client errors (400, 401, 403, 404, etc.)
      if (!response.ok) {
        throw new ProviderError(`Provider '${provider}' request rejected (HTTP ${response.status}).`, {
          provider,
          code: response.status === 401 || response.status === 403 ? "AUTHENTICATION_FAILED" : "BAD_REQUEST",
          status: response.status,
          retryable: false,
        });
      }

      return response;
    } catch (err) {
      if (err instanceof ProviderError) {
        throw err;
      }

      const isTimeout = err?.name === "AbortError" || err?.message?.includes("timeout");
      if (isTimeout) {
        throw new ProviderError(`Provider '${provider}' request timed out after ${timeoutMs}ms.`, {
          provider,
          code: "TIMEOUT",
          status: 408,
          retryable: false,
          cause: err,
        });
      }

      // Check if network error is retryable
      const isNetworkTransient =
        err?.name === "TypeError" ||
        err?.code === "ECONNRESET" ||
        err?.code === "ETIMEDOUT" ||
        err?.code === "UND_ERR_CONNECT_TIMEOUT";

      if (isNetworkTransient && attempt < maxRetries) {
        const backoffMs = Math.min(2000, 300 * Math.pow(2, attempt) + Math.random() * 100);
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
        attempt++;
        continue;
      }

      throw new ProviderError(`Network error communicating with provider '${provider}'.`, {
        provider,
        code: "NETWORK_ERROR",
        status: 503,
        retryable: false,
        cause: err,
      });
    }
  }

  throw new ProviderError(`Provider '${provider}' maximum retries exhausted.`, {
    provider,
    code: "MAX_RETRIES_EXCEEDED",
    status: 500,
    retryable: false,
  });
}
