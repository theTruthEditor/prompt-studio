import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { PromptsModule } from './prompts/prompts.module';
import { QueueModule } from './queue/queue.module';
import { AiModule } from './ai/ai.module';
import { CacheModule } from './cache/cache.module';

@Module({
  imports: [
    AuthModule,
    PrismaModule,
    CacheModule, // 缓存管家（Task 4）：@Global，总部挂一次全集团可用
    PromptsModule,
    QueueModule,
    AiModule,
  ], // PrismaModule 在总部挂一次，全集团生效（@Global）
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
