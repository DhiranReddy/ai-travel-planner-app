import { IsArray, IsOptional, IsString, IsNumber, IsEnum } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ItineraryStatus } from './itinerary.entity';

export class GenerateItineraryDto {
  @ApiProperty({ example: 'budget-friendly' })
  @IsOptional()
  @IsString()
  optimizationCriteria?: string; // 'budget-friendly', 'time-efficient', 'child-friendly', 'adventure'

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  additionalInstructions?: string;
}

export class UpdateItineraryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  dailyPlan?: any[];

  @ApiPropertyOptional()
  @IsOptional()
  budgetBreakdown?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(ItineraryStatus)
  status?: ItineraryStatus;
}

export class RegenerateItineraryDto {
  @ApiProperty({ example: 'Make it cheaper' })
  @IsString()
  feedback: string;

  @ApiPropertyOptional({ example: 'budget-friendly' })
  @IsOptional()
  @IsString()
  optimizationCriteria?: string;
}
