import { Module } from '@nestjs/common';
import { AiModelService } from './ai-model.service';
import { MapsService } from './maps.service';
import { TravelApiService } from './travel-api.service';

@Module({
  providers: [AiModelService, MapsService, TravelApiService],
  exports: [AiModelService, MapsService, TravelApiService],
})
export class ExternalApiModule {}
