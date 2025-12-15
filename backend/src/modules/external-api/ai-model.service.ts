import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class AiModelService {
  private readonly aiModelUrl: string;

  constructor(private configService: ConfigService) {
    this.aiModelUrl = this.configService.get<string>('AI_MODEL_URL');
  }

  async generateItinerary(data: any): Promise<any> {
    try {
      // Call Python AI service
      const response = await axios.post(`${this.aiModelUrl}/api/generate-itinerary`, data);
      return response.data;
    } catch (error) {
      console.error('AI Model Service Error:', error.message);
      // Return mock data for development
      return this.getMockItinerary(data);
    }
  }

  async preprocessResponses(responses: any[]): Promise<any> {
    try {
      const response = await axios.post(`${this.aiModelUrl}/api/preprocess`, {
        responses,
      });
      return response.data;
    } catch (error) {
      console.error('AI Model Service Error:', error.message);
      return responses; // Return raw data as fallback
    }
  }

  private getMockItinerary(data: any): any {
    // Mock itinerary for development
    const { trip } = data;
    const days = Math.ceil(
      (new Date(trip.endDate).getTime() - new Date(trip.startDate).getTime()) /
        (1000 * 60 * 60 * 24),
    );

    const dailyPlan = Array.from({ length: days }, (_, i) => ({
      day: i + 1,
      date: new Date(
        new Date(trip.startDate).getTime() + i * 24 * 60 * 60 * 1000,
      ).toISOString().split('T')[0],
      activities: [
        {
          id: `act-${i}-1`,
          time: '09:00',
          type: 'activity',
          title: 'Morning Sightseeing',
          location: trip.destinations[i % trip.destinations.length],
          description: 'Explore local attractions',
          duration: 180,
          cost: 50,
        },
        {
          id: `act-${i}-2`,
          time: '13:00',
          type: 'meal',
          title: 'Lunch',
          location: trip.destinations[i % trip.destinations.length],
          duration: 60,
          cost: 25,
        },
        {
          id: `act-${i}-3`,
          time: '15:00',
          type: 'activity',
          title: 'Afternoon Activity',
          location: trip.destinations[i % trip.destinations.length],
          duration: 120,
          cost: 40,
        },
      ],
    }));

    return { dailyPlan };
  }
}
