import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import dotenv from 'dotenv';

dotenv.config();

let authLimiter = null;

try {
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    authLimiter = new Ratelimit({
      redis: Redis.fromEnv(),
      limiter: Ratelimit.slidingWindow(15, '15 m'),
      prefix: 'mindvault:auth',
    });
  }
} catch (error) {
  console.warn('Auth rate limiter disabled:', error.message);
}

const authRateLimiter = async (req, res, next) => {
  if (!authLimiter) return next();

  try {
    const identifier = req.ip || req.headers['x-forwarded-for'] || 'unknown';
    const { success } = await authLimiter.limit(`auth:${identifier}`);
    if (!success) {
      return res.status(429).json({
        message: 'Too many authentication attempts. Please wait 15 minutes and try again.',
      });
    }
    return next();
  } catch (error) {
    console.warn('Auth rate limiter check skipped:', error.message);
    return next();
  }
};

export default authRateLimiter;
