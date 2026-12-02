import { Global, Module } from '@nestjs/common';
import { CacheService } from './cache.service';

// @Global = PrismaModule 同款套路：总部挂一次，全集团注入免装配
// （阶段 1 教过的「客服由总部统一招聘分配」）
@Global()
@Module({
  providers: [CacheService],
  exports: [CacheService],
})
export class CacheModule {}
