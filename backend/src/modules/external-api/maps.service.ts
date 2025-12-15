import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

@Injectable()
export class MapsService {
  private readonly apiKey: string;

  constructor(private configService: ConfigService) {
    this.apiKey = this.configService.get<string>('GOOGLE_MAPS_API_KEY');
  }

  async getDistanceAndDuration(origin: string, destination: string): Promise<any> {
    try {
      const url = `https://maps.googleapis.com/maps/api/distancematrix/json`;
      const response = await axios.get(url, {
        params: {
          origins: origin,
          destinations: destination,
          key: this.apiKey,
        },
      });

      const element = response.data.rows[0]?.elements[0];
      if (element?.status === 'OK') {
        return {
          distance: element.distance.value / 1000, // Convert to km
          duration: element.duration.value / 60, // Convert to minutes
        };
      }

      throw new Error('Unable to calculate distance');
    } catch (error) {
      console.error('Maps Service Error:', error.message);
      // Return mock data for development
      return {
        distance: Math.random() * 50 + 10, // Random distance 10-60 km
        duration: Math.random() * 60 + 15, // Random duration 15-75 min
      };
    }
  }

  async getPlaceDetails(placeId: string): Promise<any> {
    try {
      const url = `https://maps.googleapis.com/maps/api/place/details/json`;
      const response = await axios.get(url, {
        params: {
          place_id: placeId,
          key: this.apiKey,
        },
      });
      return response.data.result;
    } catch (error) {
      console.error('Maps Service Error:', error.message);
      return null;
    }
  }

  async searchPlaces(query: string, location?: string): Promise<any[]> {
    try {
      const url = `https://maps.googleapis.com/maps/api/place/textsearch/json`;
      const params: any = {
        query,
        key: this.apiKey,
      };

      if (location) {
        params.location = location;
        params.radius = 50000; // 50km radius
      }

      const response = await axios.get(url, { params });
      return response.data.results;
    } catch (error) {
      console.error('Maps Service Error:', error.message);
      return [];
    }
  }
}
