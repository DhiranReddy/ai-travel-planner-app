import { IsString, IsArray, IsOptional, IsBoolean, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { QuestionDefinition } from './questionnaire.entity';

export class CreateQuestionnaireDto {
  @ApiProperty({ example: 'Trip Preferences' })
  @IsString()
  title: string;

  @ApiPropertyOptional({ example: 'Please tell us about your preferences for this trip' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({
    example: [
      {
        id: 'q1',
        type: 'budget',
        question: 'What is your budget for this trip?',
        required: true,
        metadata: { currency: 'USD' },
      },
    ],
  })
  @IsArray()
  questions: QuestionDefinition[];
}

export class SubmitResponseDto {
  @ApiProperty({ example: 'participant-uuid' })
  @IsString()
  participantId: string;

  @ApiProperty({
    example: [{ questionId: 'q1', value: 5000 }],
  })
  @IsArray()
  answers: { questionId: string; value: any }[];

  @ApiPropertyOptional({ example: 'I prefer morning activities' })
  @IsOptional()
  @IsString()
  additionalNotes?: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  isComplete: boolean;
}

export class UpdateResponseDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  answers?: { questionId: string; value: any }[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  additionalNotes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isComplete?: boolean;
}
