'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { questionnaireService, type QuestionnaireCreate, type ResponseCreate } from '@/lib/questionnaire-service';
import { tripService } from '@/lib/trip-service';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import Link from 'next/link';
import { ArrowLeft, Plus, Trash2, ClipboardList, Users } from 'lucide-react';
import { format } from 'date-fns';

export default function TripQuestionnairesPage() {
  const params = useParams();
  const queryClient = useQueryClient();
  const tripId = params?.id as string;
  const [showCreateForm, setShowCreateForm] = useState(false);

  useEffect(() => {
    logger.componentMount('TripQuestionnairesPage', { tripId });
    return () => logger.componentUnmount('TripQuestionnairesPage');
  }, [tripId]);

  const { data: trip } = useQuery({
    queryKey: ['trip', tripId],
    queryFn: () => tripService.getTrip(tripId),
    enabled: !!tripId,
  });

  const { data: questionnaires, isLoading } = useQuery({
    queryKey: ['questionnaires', tripId],
    queryFn: () => questionnaireService.getTripQuestionnaires(tripId),
    enabled: !!tripId,
  });

  const deleteMutation = useMutation({
    mutationFn: (questionnaireId: string) => questionnaireService.deleteQuestionnaire(questionnaireId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['questionnaires', tripId] });
      toast.success('Questionnaire deleted successfully');
      logger.success('Questionnaire deleted', { component: 'TripQuestionnairesPage' });
    },
    onError: (error: any) => {
      const errorMessage = error.response?.data?.detail || error.message || 'Failed to delete questionnaire';
      toast.error(errorMessage);
      logger.error('Questionnaire deletion failed', { component: 'TripQuestionnairesPage' }, error);
    },
  });

  const handleDelete = (questionnaireId: string, title: string) => {
    if (confirm(`Delete questionnaire "${title}"? This cannot be undone.`)) {
      logger.userAction('Delete questionnaire', 'Delete button', { component: 'TripQuestionnairesPage', questionnaireId });
      deleteMutation.mutate(questionnaireId);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <Link
          href={`/trips/${tripId}`}
          className="inline-flex items-center text-gray-600 hover:text-gray-900 mb-4"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Trip
        </Link>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Questionnaires</h1>
            <p className="text-gray-600 mt-1">{trip?.name}</p>
          </div>
          <button
            onClick={() => setShowCreateForm(!showCreateForm)}
            className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-4 h-4 mr-2" />
            Create Questionnaire
          </button>
        </div>
      </div>

      {/* Create Form */}
      {showCreateForm && (
        <div className="bg-white rounded-lg shadow-md p-6 mb-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Create New Questionnaire</h2>
          <p className="text-gray-600 mb-4">
            Feature coming soon! You'll be able to create custom questionnaires to gather input from trip participants.
          </p>
          <button
            onClick={() => setShowCreateForm(false)}
            className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors"
          >
            Close
          </button>
        </div>
      )}

      {/* Questionnaires List */}
      <div className="bg-white rounded-lg shadow-md overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">
            {questionnaires?.length || 0} Questionnaire{questionnaires?.length !== 1 ? 's' : ''}
          </h2>
        </div>
        <div className="divide-y divide-gray-200">
          {questionnaires && questionnaires.length > 0 ? (
            questionnaires.map((questionnaire) => (
              <div
                key={questionnaire.id}
                className="px-6 py-4 hover:bg-gray-50"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <h3 className="text-lg font-semibold text-gray-900">{questionnaire.title}</h3>
                      {questionnaire.is_active ? (
                        <span className="px-2 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">
                          Active
                        </span>
                      ) : (
                        <span className="px-2 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                          Closed
                        </span>
                      )}
                    </div>
                    {questionnaire.description && (
                      <p className="text-gray-600 mb-3">{questionnaire.description}</p>
                    )}
                    <div className="flex items-center gap-4 text-sm text-gray-500">
                      <div className="flex items-center gap-1">
                        <ClipboardList className="w-4 h-4" />
                        {questionnaire.questions.length} question{questionnaire.questions.length !== 1 ? 's' : ''}
                      </div>
                      <div className="flex items-center gap-1">
                        <Users className="w-4 h-4" />
                        {questionnaire.responses.length} response{questionnaire.responses.length !== 1 ? 's' : ''}
                      </div>
                      <span>Created {format(new Date(questionnaire.created_at), 'MMM d, yyyy')}</span>
                    </div>
                    <div className="mt-3">
                      <Link
                        href={`/trips/${tripId}/questionnaires/${questionnaire.id}`}
                        className="text-sm text-blue-600 hover:text-blue-700 font-medium"
                      >
                        View Details →
                      </Link>
                    </div>
                  </div>
                  <button
                    onClick={() => handleDelete(questionnaire.id, questionnaire.title)}
                    disabled={deleteMutation.isPending}
                    className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                    title="Delete questionnaire"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="px-6 py-12 text-center">
              <ClipboardList className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">No questionnaires yet</h3>
              <p className="text-gray-600 mb-4">
                Create questionnaires to gather preferences and opinions from trip participants.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
