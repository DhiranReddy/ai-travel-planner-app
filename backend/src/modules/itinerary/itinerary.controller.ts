import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { ItineraryService } from './itinerary.service';
import { GenerateItineraryDto, UpdateItineraryDto, RegenerateItineraryDto } from './itinerary.dto';
import { Itinerary } from './itinerary.entity';

@ApiTags('itineraries')
@Controller('itineraries')
export class ItineraryController {
  constructor(private readonly itineraryService: ItineraryService) {}

  @Post('trips/:tripId/generate')
  @ApiOperation({ summary: 'Generate an itinerary for a trip using AI' })
  @ApiResponse({ status: 201, description: 'Itinerary generated successfully' })
  async generate(
    @Param('tripId') tripId: string,
    @Body() generateDto: GenerateItineraryDto,
  ): Promise<Itinerary> {
    return this.itineraryService.generate(tripId, generateDto);
  }

  @Post(':id/regenerate')
  @ApiOperation({ summary: 'Regenerate itinerary with feedback' })
  @ApiResponse({ status: 201, description: 'Itinerary regenerated successfully' })
  async regenerate(
    @Param('id') id: string,
    @Body() regenerateDto: RegenerateItineraryDto,
  ): Promise<Itinerary> {
    return this.itineraryService.regenerate(id, regenerateDto);
  }

  @Get('trips/:tripId')
  @ApiOperation({ summary: 'Get all itineraries for a trip' })
  @ApiResponse({ status: 200, description: 'Returns all itineraries' })
  async findByTrip(@Param('tripId') tripId: string): Promise<Itinerary[]> {
    return this.itineraryService.findByTrip(tripId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get an itinerary by ID' })
  @ApiResponse({ status: 200, description: 'Returns the itinerary' })
  async findOne(@Param('id') id: string): Promise<Itinerary> {
    return this.itineraryService.findOne(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update an itinerary' })
  @ApiResponse({ status: 200, description: 'Itinerary updated successfully' })
  async update(
    @Param('id') id: string,
    @Body() updateDto: UpdateItineraryDto,
  ): Promise<Itinerary> {
    return this.itineraryService.update(id, updateDto);
  }

  @Post(':id/accept')
  @ApiOperation({ summary: 'Accept an itinerary' })
  @ApiResponse({ status: 200, description: 'Itinerary accepted' })
  async accept(@Param('id') id: string): Promise<Itinerary> {
    return this.itineraryService.accept(id);
  }

  @Post(':id/reject')
  @ApiOperation({ summary: 'Reject an itinerary' })
  @ApiResponse({ status: 200, description: 'Itinerary rejected' })
  async reject(@Param('id') id: string): Promise<Itinerary> {
    return this.itineraryService.reject(id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an itinerary' })
  @ApiResponse({ status: 204, description: 'Itinerary deleted successfully' })
  async delete(@Param('id') id: string): Promise<void> {
    return this.itineraryService.delete(id);
  }
}
