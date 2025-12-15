import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TripModule } from './modules/trip/trip.module';
import { ParticipantModule } from './modules/participant/participant.module';
import { QuestionnaireModule } from './modules/questionnaire/questionnaire.module';
import { ItineraryModule } from './modules/itinerary/itinerary.module';
import { AuthModule } from './modules/auth/auth.module';
import { ExternalApiModule } from './modules/external-api/external-api.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get('DB_HOST'),
        port: configService.get('DB_PORT'),
        username: configService.get('DB_USERNAME'),
        password: configService.get('DB_PASSWORD'),
        database: configService.get('DB_DATABASE'),
        entities: [__dirname + '/**/*.entity{.ts,.js}'],
        synchronize: process.env.NODE_ENV === 'development', // Only for development
        logging: process.env.NODE_ENV === 'development',
      }),
      inject: [ConfigService],
    }),
    AuthModule,
    TripModule,
    ParticipantModule,
    QuestionnaireModule,
    ItineraryModule,
    ExternalApiModule,
  ],
})
export class AppModule {}
