import { Module } from '@nestjs/common';
import { CACHE_DISTRIBUIDA } from '../../application/ports/cache-distribuida';
import { RedisService } from './redis.service';

@Module({
  providers: [RedisService, { provide: CACHE_DISTRIBUIDA, useExisting: RedisService }],
  exports: [RedisService, CACHE_DISTRIBUIDA],
})
export class RedisModule {}
