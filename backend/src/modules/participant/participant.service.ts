import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Participant, ParticipantStatus } from './participant.entity';
import { InviteParticipantDto, AcceptInviteDto } from './participant.dto';
import { v4 as uuidv4 } from 'uuid';
import { TripService } from '../trip/trip.service';

@Injectable()
export class ParticipantService {
  constructor(
    @InjectRepository(Participant)
    private participantRepository: Repository<Participant>,
    private tripService: TripService,
  ) {}

  async inviteParticipant(
    tripId: string,
    inviteDto: InviteParticipantDto,
  ): Promise<Participant> {
    // Verify trip exists
    await this.tripService.findOne(tripId);

    // Check if participant already invited
    const existing = await this.participantRepository.findOne({
      where: { tripId, email: inviteDto.email },
    });
    if (existing) {
      throw new BadRequestException('Participant already invited to this trip');
    }

    const participant = this.participantRepository.create({
      tripId,
      email: inviteDto.email,
      name: inviteDto.name,
      inviteToken: uuidv4(),
      status: ParticipantStatus.INVITED,
    });

    const saved = await this.participantRepository.save(participant);

    // TODO: Send invitation email with token
    // await this.emailService.sendInvitation(saved);

    return saved;
  }

  async inviteMultiple(
    tripId: string,
    participants: InviteParticipantDto[],
  ): Promise<Participant[]> {
    const invited = [];
    for (const participant of participants) {
      try {
        const result = await this.inviteParticipant(tripId, participant);
        invited.push(result);
      } catch (error) {
        console.error(`Failed to invite ${participant.email}:`, error.message);
      }
    }
    return invited;
  }

  async acceptInvite(acceptDto: AcceptInviteDto): Promise<Participant> {
    const participant = await this.participantRepository.findOne({
      where: { inviteToken: acceptDto.inviteToken },
    });

    if (!participant) {
      throw new NotFoundException('Invalid invitation token');
    }

    if (participant.status === ParticipantStatus.ACTIVE) {
      throw new BadRequestException('Invitation already accepted');
    }

    participant.status = ParticipantStatus.ACTIVE;
    participant.inviteAcceptedAt = new Date();
    participant.name = acceptDto.name;

    return this.participantRepository.save(participant);
  }

  async findByTrip(tripId: string): Promise<Participant[]> {
    return this.participantRepository.find({
      where: { tripId },
      relations: ['questionnaireResponses'],
    });
  }

  async findOne(id: string): Promise<Participant> {
    const participant = await this.participantRepository.findOne({
      where: { id },
      relations: ['trip', 'questionnaireResponses'],
    });
    if (!participant) {
      throw new NotFoundException(`Participant with ID ${id} not found`);
    }
    return participant;
  }

  async findByToken(token: string): Promise<Participant> {
    const participant = await this.participantRepository.findOne({
      where: { inviteToken: token },
      relations: ['trip'],
    });
    if (!participant) {
      throw new NotFoundException('Invalid invitation token');
    }
    return participant;
  }

  async remove(id: string): Promise<void> {
    const result = await this.participantRepository.delete(id);
    if (result.affected === 0) {
      throw new NotFoundException(`Participant with ID ${id} not found`);
    }
  }
}
