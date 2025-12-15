import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Trip } from '../trip/trip.entity';

export enum ItineraryStatus {
  DRAFT = 'draft',
  PROPOSED = 'proposed',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
}

@Entity('itineraries')
export class Itinerary {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  tripId: string;

  @ManyToOne(() => Trip, (trip) => trip.itineraries, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'tripId' })
  trip: Trip;

  @Column()
  version: number;

  @Column({
    type: 'enum',
    enum: ItineraryStatus,
    default: ItineraryStatus.DRAFT,
  })
  status: ItineraryStatus;

  @Column({ type: 'jsonb' })
  dailyPlan: DayPlan[];

  @Column({ type: 'jsonb', nullable: true })
  budgetBreakdown: BudgetBreakdown;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    generatedBy: string; // 'AI' or 'Manual'
    generatedAt: Date;
    prompt?: string;
    alternativeOptions?: any[];
  };

  @Column({ type: 'text', nullable: true })
  notes: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export interface DayPlan {
  day: number;
  date: string;
  activities: Activity[];
  totalDistance?: number; // in km
  totalDuration?: number; // in minutes
}

export interface Activity {
  id: string;
  time: string;
  type: 'travel' | 'activity' | 'meal' | 'accommodation' | 'free-time';
  title: string;
  location: string;
  description?: string;
  duration?: number; // in minutes
  cost?: number;
  distanceFromPrevious?: number; // in km
  travelMode?: string;
  bookingRequired?: boolean;
  bookingUrl?: string;
}

export interface BudgetBreakdown {
  accommodation: number;
  transportation: number;
  activities: number;
  meals: number;
  miscellaneous: number;
  total: number;
  currency: string;
}
