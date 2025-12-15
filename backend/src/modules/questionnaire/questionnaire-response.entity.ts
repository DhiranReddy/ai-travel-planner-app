import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Questionnaire } from './questionnaire.entity';
import { Participant } from '../participant/participant.entity';

@Entity('questionnaire_responses')
export class QuestionnaireResponse {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  questionnaireId: string;

  @ManyToOne(() => Questionnaire, (questionnaire) => questionnaire.responses, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'questionnaireId' })
  questionnaire: Questionnaire;

  @Column()
  participantId: string;

  @ManyToOne(() => Participant, (participant) => participant.questionnaireResponses, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'participantId' })
  participant: Participant;

  @Column({ type: 'jsonb' })
  answers: Answer[];

  @Column({ type: 'text', nullable: true })
  additionalNotes: string;

  @Column({ default: false })
  isComplete: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface Answer {
  questionId: string;
  value: any; // Can be string, number, array, etc.
}
