import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ItineraryController } from './itinerary.controller';
import { ItineraryService } from './itinerary.service';
import { Itinerary } from './itinerary.entity';
import { TripModule } from '../trip/trip.module';
import { QuestionnaireModule } from '../questionnaire/questionnaire.module';
import { ExternalApiModule } from '../external-api/external-api.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Itinerary]),
    TripModule,
    QuestionnaireModule,
    ExternalApiModule,
  ],
  controllers: [ItineraryController],
  providers: [ItineraryService],
  exports: [ItineraryService],
})
export class ItineraryModule {}
