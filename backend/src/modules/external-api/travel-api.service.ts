import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class TravelApiService {
  private readonly apiKey: string;

  constructor(private configService: ConfigService) {
    this.apiKey = this.configService.get<string>('MAKEMYTRIP_API_KEY');
  }

  async searchFlights(params: {
    origin: string;
    destination: string;
    departureDate: string;
    returnDate?: string;
    passengers: number;
  }): Promise<any> {
    try {
      // TODO: Integrate with actual flight API (MakeMyTrip, Skyscanner, etc.)
      // For now, return mock data
      return this.getMockFlights(params);
    } catch (error) {
      console.error('Travel API Service Error:', error.message);
      return this.getMockFlights(params);
    }
  }

  async searchHotels(params: {
    location: string;
    checkIn: string;
    checkOut: string;
    guests: number;
  }): Promise<any> {
    try {
      // TODO: Integrate with actual hotel API
      return this.getMockHotels(params);
    } catch (error) {
      console.error('Travel API Service Error:', error.message);
      return this.getMockHotels(params);
    }
  }

  async estimateCost(params: {
    origin: string;
    destinations: string[];
    startDate: string;
    endDate: string;
    travelers: number;
  }): Promise<any> {
    const flightCost = 500 * params.travelers; // Mock flight cost per person
    const hotelCostPerNight = 100 * params.travelers;
    const days = Math.ceil(
      (new Date(params.endDate).getTime() - new Date(params.startDate).getTime()) /
        (1000 * 60 * 60 * 24),
    );
    const hotelCost = hotelCostPerNight * days;
    const dailyExpenses = 75 * params.travelers * days; // Food and activities

    return {
      flights: flightCost,
      accommodation: hotelCost,
      dailyExpenses,
      total: flightCost + hotelCost + dailyExpenses,
      currency: 'USD',
    };
  }

  private getMockFlights(params: any): any {
    return {
      flights: [
        {
          id: 'flight-1',
          airline: 'Mock Airlines',
          price: 450,
          departureTime: '10:00',
          arrivalTime: '14:00',
          duration: 240,
        },
        {
          id: 'flight-2',
          airline: 'Budget Air',
          price: 320,
          departureTime: '15:00',
          arrivalTime: '19:30',
          duration: 270,
        },
      ],
    };
  }

  private getMockHotels(params: any): any {
    return {
      hotels: [
        {
          id: 'hotel-1',
          name: 'City Center Hotel',
          rating: 4.5,
          pricePerNight: 120,
          amenities: ['WiFi', 'Breakfast', 'Pool'],
        },
        {
          id: 'hotel-2',
          name: 'Budget Inn',
          rating: 3.5,
          pricePerNight: 75,
          amenities: ['WiFi', 'Parking'],
        },
      ],
    };
  }
}
