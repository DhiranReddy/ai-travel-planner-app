import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Questionnaire } from './questionnaire.entity';
import { QuestionnaireResponse } from './questionnaire-response.entity';
import { CreateQuestionnaireDto, SubmitResponseDto, UpdateResponseDto } from './questionnaire.dto';
import { TripService } from '../trip/trip.service';
import { ParticipantService } from '../participant/participant.service';

@Injectable()
export class QuestionnaireService {
  constructor(
    @InjectRepository(Questionnaire)
    private questionnaireRepository: Repository<Questionnaire>,
    @InjectRepository(QuestionnaireResponse)
    private responseRepository: Repository<QuestionnaireResponse>,
    private tripService: TripService,
    private participantService: ParticipantService,
  ) {}

  async create(tripId: string, createDto: CreateQuestionnaireDto): Promise<Questionnaire> {
    // Verify trip exists
    await this.tripService.findOne(tripId);

    const questionnaire = this.questionnaireRepository.create({
      tripId,
      ...createDto,
    });

    return this.questionnaireRepository.save(questionnaire);
  }

  async findByTrip(tripId: string): Promise<Questionnaire[]> {
    return this.questionnaireRepository.find({
      where: { tripId },
      relations: ['responses'],
    });
  }

  async findOne(id: string): Promise<Questionnaire> {
    const questionnaire = await this.questionnaireRepository.findOne({
      where: { id },
      relations: ['trip', 'responses'],
    });
    if (!questionnaire) {
      throw new NotFoundException(`Questionnaire with ID ${id} not found`);
    }
    return questionnaire;
  }

  async submitResponse(
    questionnaireId: string,
    submitDto: SubmitResponseDto,
  ): Promise<QuestionnaireResponse> {
    // Verify questionnaire exists
    await this.findOne(questionnaireId);

    // Verify participant exists
    await this.participantService.findOne(submitDto.participantId);

    // Check if response already exists
    const existing = await this.responseRepository.findOne({
      where: {
        questionnaireId,
        participantId: submitDto.participantId,
      },
    });

    if (existing) {
      throw new BadRequestException('Response already submitted. Use update endpoint instead.');
    }

    const response = this.responseRepository.create({
      questionnaireId,
      participantId: submitDto.participantId,
      answers: submitDto.answers,
      additionalNotes: submitDto.additionalNotes,
      isComplete: submitDto.isComplete,
    });

    return this.responseRepository.save(response);
  }

  async updateResponse(
    responseId: string,
    updateDto: UpdateResponseDto,
  ): Promise<QuestionnaireResponse> {
    const response = await this.responseRepository.findOne({
      where: { id: responseId },
    });

    if (!response) {
      throw new NotFoundException(`Response with ID ${responseId} not found`);
    }

    Object.assign(response, updateDto);
    return this.responseRepository.save(response);
  }

  async getResponsesByQuestionnaire(questionnaireId: string): Promise<QuestionnaireResponse[]> {
    return this.responseRepository.find({
      where: { questionnaireId },
      relations: ['participant'],
    });
  }

  async getResponsesByParticipant(participantId: string): Promise<QuestionnaireResponse[]> {
    return this.responseRepository.find({
      where: { participantId },
      relations: ['questionnaire'],
    });
  }

  async getAggregatedResponses(tripId: string): Promise<any> {
    const questionnaires = await this.findByTrip(tripId);
    
    const aggregated = [];
    for (const questionnaire of questionnaires) {
      const responses = await this.getResponsesByQuestionnaire(questionnaire.id);
      aggregated.push({
        questionnaire,
        responses,
        statistics: this.calculateStatistics(questionnaire, responses),
      });
    }

    return aggregated;
  }

  private calculateStatistics(
    questionnaire: Questionnaire,
    responses: QuestionnaireResponse[],
  ): any {
    // Basic statistics calculation
    const stats: any = {
      totalResponses: responses.length,
      completeResponses: responses.filter(r => r.isComplete).length,
      answerDistribution: {},
    };

    // Calculate answer distributions per question
    questionnaire.questions.forEach(question => {
      const answers = responses
        .flatMap(r => r.answers)
        .filter(a => a.questionId === question.id)
        .map(a => a.value);

      stats.answerDistribution[question.id] = {
        question: question.question,
        type: question.type,
        answers: answers,
        // Add more specific stats based on question type
      };
    });

    return stats;
  }

  async delete(id: string): Promise<void> {
    const result = await this.questionnaireRepository.delete(id);
    if (result.affected === 0) {
      throw new NotFoundException(`Questionnaire with ID ${id} not found`);
    }
  }
}
