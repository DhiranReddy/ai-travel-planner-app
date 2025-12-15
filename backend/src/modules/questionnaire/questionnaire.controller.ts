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
import { QuestionnaireService } from './questionnaire.service';
import {
  CreateQuestionnaireDto,
  SubmitResponseDto,
  UpdateResponseDto,
} from './questionnaire.dto';
import { Questionnaire } from './questionnaire.entity';
import { QuestionnaireResponse } from './questionnaire-response.entity';

@ApiTags('questionnaires')
@Controller('questionnaires')
export class QuestionnaireController {
  constructor(private readonly questionnaireService: QuestionnaireService) {}

  @Post('trips/:tripId')
  @ApiOperation({ summary: 'Create a questionnaire for a trip' })
  @ApiResponse({ status: 201, description: 'Questionnaire created successfully' })
  async create(
    @Param('tripId') tripId: string,
    @Body() createDto: CreateQuestionnaireDto,
  ): Promise<Questionnaire> {
    return this.questionnaireService.create(tripId, createDto);
  }

  @Get('trips/:tripId')
  @ApiOperation({ summary: 'Get all questionnaires for a trip' })
  @ApiResponse({ status: 200, description: 'Returns all questionnaires' })
  async findByTrip(@Param('tripId') tripId: string): Promise<Questionnaire[]> {
    return this.questionnaireService.findByTrip(tripId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a questionnaire by ID' })
  @ApiResponse({ status: 200, description: 'Returns the questionnaire' })
  async findOne(@Param('id') id: string): Promise<Questionnaire> {
    return this.questionnaireService.findOne(id);
  }

  @Post(':id/responses')
  @ApiOperation({ summary: 'Submit a questionnaire response' })
  @ApiResponse({ status: 201, description: 'Response submitted successfully' })
  async submitResponse(
    @Param('id') questionnaireId: string,
    @Body() submitDto: SubmitResponseDto,
  ): Promise<QuestionnaireResponse> {
    return this.questionnaireService.submitResponse(questionnaireId, submitDto);
  }

  @Put('responses/:responseId')
  @ApiOperation({ summary: 'Update a questionnaire response' })
  @ApiResponse({ status: 200, description: 'Response updated successfully' })
  async updateResponse(
    @Param('responseId') responseId: string,
    @Body() updateDto: UpdateResponseDto,
  ): Promise<QuestionnaireResponse> {
    return this.questionnaireService.updateResponse(responseId, updateDto);
  }

  @Get(':id/responses')
  @ApiOperation({ summary: 'Get all responses for a questionnaire' })
  @ApiResponse({ status: 200, description: 'Returns all responses' })
  async getResponses(@Param('id') questionnaireId: string): Promise<QuestionnaireResponse[]> {
    return this.questionnaireService.getResponsesByQuestionnaire(questionnaireId);
  }

  @Get('trips/:tripId/aggregated')
  @ApiOperation({ summary: 'Get aggregated responses for all trip questionnaires' })
  @ApiResponse({ status: 200, description: 'Returns aggregated response data' })
  async getAggregatedResponses(@Param('tripId') tripId: string): Promise<any> {
    return this.questionnaireService.getAggregatedResponses(tripId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a questionnaire' })
  @ApiResponse({ status: 204, description: 'Questionnaire deleted successfully' })
  async delete(@Param('id') id: string): Promise<void> {
    return this.questionnaireService.delete(id);
  }
}
