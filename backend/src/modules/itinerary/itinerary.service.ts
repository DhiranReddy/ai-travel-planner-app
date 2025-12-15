import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Itinerary, ItineraryStatus } from './itinerary.entity';
import { GenerateItineraryDto, UpdateItineraryDto, RegenerateItineraryDto } from './itinerary.dto';
import { TripService } from '../trip/trip.service';
import { QuestionnaireService } from '../questionnaire/questionnaire.service';
import { AiModelService } from '../external-api/ai-model.service';
import { MapsService } from '../external-api/maps.service';
import { TripStatus } from '../trip/trip.entity';

@Injectable()
export class ItineraryService {
  constructor(
    @InjectRepository(Itinerary)
    private itineraryRepository: Repository<Itinerary>,
    private tripService: TripService,
    private questionnaireService: QuestionnaireService,
    private aiModelService: AiModelService,
    private mapsService: MapsService,
  ) {}

  async generate(tripId: string, generateDto: GenerateItineraryDto): Promise<Itinerary> {
    // 1. Get trip details
    const trip = await this.tripService.findOne(tripId);

    // 2. Get aggregated questionnaire responses
    const aggregatedData = await this.questionnaireService.getAggregatedResponses(tripId);

    // 3. Update trip status
    await this.tripService.updateStatus(tripId, TripStatus.GENERATING_ITINERARY);

    // 4. Call AI model to generate itinerary
    const aiResponse = await this.aiModelService.generateItinerary({
      trip,
      responses: aggregatedData,
      optimizationCriteria: generateDto.optimizationCriteria,
      additionalInstructions: generateDto.additionalInstructions,
    });

    // 5. Enrich with distances and travel times
    const enrichedPlan = await this.enrichWithTravelData(aiResponse.dailyPlan);

    // 6. Calculate budget breakdown
    const budgetBreakdown = this.calculateBudget(enrichedPlan);

    // 7. Get version number
    const existingItineraries = await this.findByTrip(tripId);
    const version = existingItineraries.length + 1;

    // 8. Save itinerary
    const itinerary = this.itineraryRepository.create({
      tripId,
      version,
      status: ItineraryStatus.PROPOSED,
      dailyPlan: enrichedPlan,
      budgetBreakdown,
      metadata: {
        generatedBy: 'AI',
        generatedAt: new Date(),
        prompt: generateDto.additionalInstructions,
      },
    });

    const saved = await this.itineraryRepository.save(itinerary);

    // 9. Update trip status
    await this.tripService.updateStatus(tripId, TripStatus.COMPLETED);

    return saved;
  }

  async regenerate(
    itineraryId: string,
    regenerateDto: RegenerateItineraryDto,
  ): Promise<Itinerary> {
    const currentItinerary = await this.findOne(itineraryId);
    
    // Generate new itinerary with feedback
    return this.generate(currentItinerary.tripId, {
      optimizationCriteria: regenerateDto.optimizationCriteria,
      additionalInstructions: `Previous feedback: ${regenerateDto.feedback}`,
    });
  }

  private async enrichWithTravelData(dailyPlan: any[]): Promise<any[]> {
    const enriched = [];
    
    for (const day of dailyPlan) {
      const activities = [];
      let previousLocation = null;

      for (const activity of day.activities) {
        if (previousLocation && activity.location) {
          // Get distance and travel time
          const travelInfo = await this.mapsService.getDistanceAndDuration(
            previousLocation,
            activity.location,
          );
          activity.distanceFromPrevious = travelInfo.distance;
          activity.duration = travelInfo.duration;
        }
        activities.push(activity);
        previousLocation = activity.location;
      }

      enriched.push({
        ...day,
        activities,
        totalDistance: activities.reduce((sum, a) => sum + (a.distanceFromPrevious || 0), 0),
        totalDuration: activities.reduce((sum, a) => sum + (a.duration || 0), 0),
      });
    }

    return enriched;
  }

  private calculateBudget(dailyPlan: any[]): any {
    const breakdown = {
      accommodation: 0,
      transportation: 0,
      activities: 0,
      meals: 0,
      miscellaneous: 0,
      total: 0,
      currency: 'USD',
    };

    dailyPlan.forEach(day => {
      day.activities.forEach(activity => {
        if (activity.cost) {
          switch (activity.type) {
            case 'accommodation':
              breakdown.accommodation += activity.cost;
              break;
            case 'travel':
              breakdown.transportation += activity.cost;
              break;
            case 'activity':
              breakdown.activities += activity.cost;
              break;
            case 'meal':
              breakdown.meals += activity.cost;
              break;
            default:
              breakdown.miscellaneous += activity.cost;
          }
        }
      });
    });

    breakdown.total = Object.values(breakdown)
      .filter(v => typeof v === 'number')
      .reduce((sum, val) => sum + val, 0);

    return breakdown;
  }

  async findByTrip(tripId: string): Promise<Itinerary[]> {
    return this.itineraryRepository.find({
      where: { tripId },
      order: { version: 'DESC' },
    });
  }

  async findOne(id: string): Promise<Itinerary> {
    const itinerary = await this.itineraryRepository.findOne({
      where: { id },
      relations: ['trip'],
    });
    if (!itinerary) {
      throw new NotFoundException(`Itinerary with ID ${id} not found`);
    }
    return itinerary;
  }

  async update(id: string, updateDto: UpdateItineraryDto): Promise<Itinerary> {
    const itinerary = await this.findOne(id);
    Object.assign(itinerary, updateDto);
    return this.itineraryRepository.save(itinerary);
  }

  async accept(id: string): Promise<Itinerary> {
    return this.update(id, { status: ItineraryStatus.ACCEPTED });
  }

  async reject(id: string): Promise<Itinerary> {
    return this.update(id, { status: ItineraryStatus.REJECTED });
  }

  async delete(id: string): Promise<void> {
    const result = await this.itineraryRepository.delete(id);
    if (result.affected === 0) {
      throw new NotFoundException(`Itinerary with ID ${id} not found`);
    }
  }
}
