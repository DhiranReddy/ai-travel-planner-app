import { IsString, IsDateString, IsArray, IsOptional, IsEmail, ValidateNested, IsNumber } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

class TripConstraintsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  maxBudget?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  travelStyle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  pace?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  accessibility?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  dietaryRestrictions?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  other?: string;
}

export class CreateTripDto {
  @ApiProperty({ example: 'Europe Summer Trip' })
  @IsString()
  name: string;

  @ApiProperty({ example: '2024-07-01' })
  @IsDateString()
  startDate: string;

  @ApiProperty({ example: '2024-07-15' })
  @IsDateString()
  endDate: string;

  @ApiProperty({ example: 'New York, USA' })
  @IsString()
  origin: string;

  @ApiProperty({ example: ['Paris, France', 'Rome, Italy', 'Barcelona, Spain'] })
  @IsArray()
  @IsString({ each: true })
  destinations: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => TripConstraintsDto)
  constraints?: TripConstraintsDto;

  @ApiProperty({ example: 'owner@example.com' })
  @IsEmail()
  ownerEmail: string;
}

export class UpdateTripDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  origin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  destinations?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateNested()
  @Type(() => TripConstraintsDto)
  constraints?: TripConstraintsDto;
}
