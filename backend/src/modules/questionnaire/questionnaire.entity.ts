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
import { QuestionnaireResponse } from './questionnaire-response.entity';

@Entity('questionnaires')
export class Questionnaire {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  tripId: string;

  @ManyToOne(() => Trip, (trip) => trip.questionnaires, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tripId' })
  trip: Trip;

  @Column()
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb' })
  questions: QuestionDefinition[];

  @OneToMany(() => QuestionnaireResponse, (response) => response.questionnaire)
  responses: QuestionnaireResponse[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface QuestionDefinition {
  id: string;
  type: 'text' | 'multipleChoice' | 'rating' | 'budget' | 'dateTime' | 'multiSelect';
  question: string;
  required: boolean;
  options?: string[]; // For multipleChoice and multiSelect
  metadata?: {
    minRating?: number;
    maxRating?: number;
    currency?: string;
    placeholder?: string;
  };
}
