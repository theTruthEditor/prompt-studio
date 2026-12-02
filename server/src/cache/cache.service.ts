import { Injectable } from '@nestjs/common';
import IORedis from 'ioredis';

/**
 * 缓存管家（Task 4 · 性能模块）
 * 一个轻量 Redis 客户端封装：读缓存 / 写缓存 / 用户数据版本号。
 * 和 BullMQ 的连接是两回事——队列用 connection 蹲货架，这里是纯 KV 读写
 */
@Injectable()
export class CacheService {
  private readonly redis = new IORedis({
    host: process.env.REDIS_HOST ?? 'localhost',
    port: 6379,
  });

  /** 读缓存：没命中回 null（调用方自己去查库） */
  async getJson<T>(key: string): Promise<T | null> {
    const raw = await this.redis.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  }

  /** 写缓存：EX = 过期秒数（TTL），到点 Redis 自己回收 */
  async setJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    await this.redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  }

  private verKey(userId: number): string {
    return `prompts:list:ver:${userId}`;
  }

  /** 读用户的「数据版本号」：没有就是 0（从没写过的老用户） */
  async getUserVersion(userId: number): Promise<number> {
    const raw = await this.redis.get(this.verKey(userId));
    return raw ? Number(raw) : 0;
  }

  /**
   * 版本号 +1——失效策略的心脏（Task 4 面试 talking point）：
   * 任何写操作调一下这个，缓存键里带的版本号立刻对不上号，
   * 旧缓存全部「查无此键」→ 天然失效，O(1) 一步到位。
   * 对比方案：SCAN 模式匹配删键（要遍历，代码重）/ 只靠 TTL（有陈旧窗口）。
   * 旧键不会被手动删，等 60s TTL 自然过期回收——垃圾自清
   */
  async bumpUserVersion(userId: number): Promise<void> {
    await this.redis.incr(this.verKey(userId));
  }
}
