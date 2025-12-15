import { IsString, IsEmail, IsArray } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class InviteParticipantDto {
  @ApiProperty({ example: 'participant@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'John Doe' })
  @IsString()
  name: string;
}

export class InviteMultipleParticipantsDto {
  @ApiProperty({
    example: [
      { email: 'participant1@example.com', name: 'John Doe' },
      { email: 'participant2@example.com', name: 'Jane Smith' },
    ],
  })
  @IsArray()
  participants: InviteParticipantDto[];
}

export class AcceptInviteDto {
  @ApiProperty()
  @IsString()
  inviteToken: string;

  @ApiProperty()
  @IsString()
  name: string;
}
