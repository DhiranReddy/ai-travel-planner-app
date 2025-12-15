import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { ParticipantService } from './participant.service';
import {
  InviteParticipantDto,
  InviteMultipleParticipantsDto,
  AcceptInviteDto,
} from './participant.dto';
import { Participant } from './participant.entity';

@ApiTags('participants')
@Controller('participants')
export class ParticipantController {
  constructor(private readonly participantService: ParticipantService) {}

  @Post('trips/:tripId/invite')
  @ApiOperation({ summary: 'Invite a participant to a trip' })
  @ApiResponse({ status: 201, description: 'Participant invited successfully' })
  async inviteParticipant(
    @Param('tripId') tripId: string,
    @Body() inviteDto: InviteParticipantDto,
  ): Promise<Participant> {
    return this.participantService.inviteParticipant(tripId, inviteDto);
  }

  @Post('trips/:tripId/invite-multiple')
  @ApiOperation({ summary: 'Invite multiple participants to a trip' })
  @ApiResponse({ status: 201, description: 'Participants invited successfully' })
  async inviteMultiple(
    @Param('tripId') tripId: string,
    @Body() inviteDto: InviteMultipleParticipantsDto,
  ): Promise<Participant[]> {
    return this.participantService.inviteMultiple(tripId, inviteDto.participants);
  }

  @Post('accept-invite')
  @ApiOperation({ summary: 'Accept a trip invitation' })
  @ApiResponse({ status: 200, description: 'Invitation accepted successfully' })
  async acceptInvite(@Body() acceptDto: AcceptInviteDto): Promise<Participant> {
    return this.participantService.acceptInvite(acceptDto);
  }

  @Get('trips/:tripId')
  @ApiOperation({ summary: 'Get all participants for a trip' })
  @ApiResponse({ status: 200, description: 'Returns all participants' })
  async findByTrip(@Param('tripId') tripId: string): Promise<Participant[]> {
    return this.participantService.findByTrip(tripId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a participant by ID' })
  @ApiResponse({ status: 200, description: 'Returns the participant' })
  async findOne(@Param('id') id: string): Promise<Participant> {
    return this.participantService.findOne(id);
  }

  @Get('token/:token')
  @ApiOperation({ summary: 'Get participant by invite token' })
  @ApiResponse({ status: 200, description: 'Returns the participant and trip details' })
  async findByToken(@Param('token') token: string): Promise<Participant> {
    return this.participantService.findByToken(token);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a participant' })
  @ApiResponse({ status: 204, description: 'Participant removed successfully' })
  async remove(@Param('id') id: string): Promise<void> {
    return this.participantService.remove(id);
  }
}
