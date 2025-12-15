import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Trip } from '../trip/trip.entity';
import { QuestionnaireResponse } from '../questionnaire/questionnaire-response.entity';

export enum ParticipantStatus {
  INVITED = 'invited',
  ACTIVE = 'active',
  DECLINED = 'declined',
}

@Entity('participants')
export class Participant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  email: string;

  @Column({ nullable: true })
  name: string;

  @Column()
  tripId: string;

  @ManyToOne(() => Trip, (trip) => trip.participants, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tripId' })
  trip: Trip;

  @Column({
    type: 'enum',
    enum: ParticipantStatus,
    default: ParticipantStatus.INVITED,
  })
  status: ParticipantStatus;

  @Column({ unique: true })
  inviteToken: string;

  @Column({ type: 'timestamp', nullable: true })
  inviteAcceptedAt: Date;

  @OneToMany(
    () => QuestionnaireResponse,
    (response) => response.participant,
  )
  questionnaireResponses: QuestionnaireResponse[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
