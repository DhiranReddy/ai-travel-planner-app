import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { Participant } from '../participant/participant.entity';
import { Questionnaire } from '../questionnaire/questionnaire.entity';
import { Itinerary } from '../itinerary/itinerary.entity';

export enum TripStatus {
  DRAFT = 'draft',
  COLLECTING_RESPONSES = 'collecting_responses',
  GENERATING_ITINERARY = 'generating_itinerary',
  COMPLETED = 'completed',
}

@Entity('trips')
export class Trip {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ type: 'date' })
  startDate: Date;

  @Column({ type: 'date' })
  endDate: Date;

  @Column()
  origin: string;

  @Column('simple-array')
  destinations: string[];

  @Column({ type: 'jsonb', nullable: true })
  constraints: {
    maxBudget?: number;
    travelStyle?: string;
    pace?: string;
    accessibility?: string[];
    dietaryRestrictions?: string[];
    other?: string;
  };

  @Column()
  ownerId: string;

  @Column()
  ownerEmail: string;

  @Column({
    type: 'enum',
    enum: TripStatus,
    default: TripStatus.DRAFT,
  })
  status: TripStatus;

  @OneToMany(() => Participant, (participant) => participant.trip)
  participants: Participant[];

  @OneToMany(() => Questionnaire, (questionnaire) => questionnaire.trip)
  questionnaires: Questionnaire[];

  @OneToMany(() => Itinerary, (itinerary) => itinerary.trip)
  itineraries: Itinerary[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
